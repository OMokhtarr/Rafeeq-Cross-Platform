jest.mock("@capacitor/local-notifications", () => ({
  LocalNotifications: {
    // Capacitor's plugin objects answer to any name, "then" included, so one
    // returned from an async function is waited on for ever.
    then: () => undefined,
    getPending: jest.fn(),
    cancel: jest.fn(),
    checkPermissions: jest.fn(),
    requestPermissions: jest.fn(),
    schedule: jest.fn(),
    addListener: jest.fn(),
  },
}));

import { LocalNotifications } from "@capacitor/local-notifications";
import {
  IOS_PENDING_LIMIT,
  onReminderTap,
  planReminders,
  requestReminderPermission,
  rescheduleReminders,
  type PlannedReminder,
} from "../ios-reminders";
import { timesFor } from "../prayer-engine";
import { setLocalCoords, setLocalReminderSettings, type LocalReminderSettings } from "../prayer-local";
import { PRAYERS_ONLY, type PrayerMethod, type PrayerMadhab } from "../prayer-times.types";

const plugin = LocalNotifications as unknown as Record<
  "getPending" | "cancel" | "checkPermissions" | "requestPermissions" | "schedule" | "addListener",
  jest.Mock
>;

const CAIRO = { lat: 30.0444, lng: 31.2357 };
/** Sunday 13 December 2026, 10:00: tomorrow is a Monday, an ordinary Sunnah fast. */
const NOW = new Date(2026, 11, 13, 10, 0);

const ALL_OFF: LocalReminderSettings = {
  prayers: false,
  prayerKeys: [...PRAYERS_ONLY],
  azkar: false,
  fasting: false,
  streak: false,
  streakMinute: 21 * 60,
  lang: "en",
};
const CALCULATION = {
  method: "egyptian" as PrayerMethod,
  madhab: "shafi" as PrayerMadhab,
  use24Hour: false,
};

function plan(
  settings: Partial<LocalReminderSettings>,
  options: { coords?: typeof CAIRO | null; now?: Date; use24Hour?: boolean } = {},
): PlannedReminder[] {
  return planReminders({
    now: options.now ?? NOW,
    settings: { ...ALL_OFF, ...settings },
    coords: options.coords === undefined ? CAIRO : options.coords,
    calculation: { ...CALCULATION, use24Hour: options.use24Hour ?? false },
  });
}

const cairoTimes = (y: number, m: number, d: number) =>
  timesFor(CAIRO.lat, CAIRO.lng, new Date(y, m - 1, d, 12), "egyptian", "shafi");
const minutesAfter = (at: Date, minutes: number) => new Date(at.getTime() + minutes * 60_000);

describe("planReminders", () => {
  it("plans nothing while every reminder is off", () => {
    expect(plan({})).toEqual([]);
  });

  describe("prayer reminders", () => {
    it("names each coming prayer at its own time, from now on", () => {
      const today = cairoTimes(2026, 12, 13);
      const tomorrow = cairoTimes(2026, 12, 14);
      const planned = plan({ prayers: true });

      expect(planned.slice(0, 5).map((r) => r.title)).toEqual(["Dhuhr", "Asr", "Maghrib", "Isha", "Fajr"]);
      expect(planned[0].at).toEqual(today.dhuhr);
      expect(planned[4].at).toEqual(tomorrow.fajr);
      expect(planned[0].url).toBeUndefined();
    });

    it("words the time on the clock the user chose", () => {
      const maghrib = cairoTimes(2026, 12, 13).maghrib!;
      const twentyFour = plan({ prayers: true }, { use24Hour: true }).find((r) => r.title === "Maghrib")!;
      const twelve = plan({ prayers: true }).find((r) => r.title === "Maghrib")!;

      expect(twentyFour.body).toBe(`${maghrib.getHours()}:${String(maghrib.getMinutes()).padStart(2, "0")}`);
      expect(twelve.body).toMatch(/^\d{1,2}:\d{2}\sPM$/);
    });

    it("words the time in the phone's region, not the app's language", () => {
      const maghrib = cairoTimes(2026, 12, 13).maghrib!;
      const clock = (locale: string) =>
        maghrib.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit", hour12: true });
      const bodyOn = (region: string, lang: "ar" | "en") => {
        const spy = jest.spyOn(navigator, "language", "get").mockReturnValue(region);
        try {
          return plan({ prayers: true, lang }).find((r) => r.at.getTime() === maghrib.getTime())!.body;
        } finally {
          spy.mockRestore();
        }
      };

      expect(bodyOn("en-GB", "ar")).toBe(clock("en-GB"));
      expect(bodyOn("en-GB", "ar")).not.toBe(clock("ar"));
      expect(bodyOn("ar-EG", "en")).toBe(clock("ar-EG"));
      expect(bodyOn("ar-EG", "en")).not.toBe(clock("en"));
    });

    it("speaks the app's language", () => {
      expect(plan({ prayers: true, lang: "ar" })[0].title).toBe("الظهر");
    });

    it("covers only the prayers chosen", () => {
      const titles = new Set(plan({ prayers: true, prayerKeys: ["fajr"] }).map((r) => r.title));
      expect([...titles]).toEqual(["Fajr"]);
    });

    it("needs a location: there is no prayer time to remind at without one", () => {
      expect(plan({ prayers: true }, { coords: null })).toEqual([]);
    });
  });

  describe("azkar reminders", () => {
    it("come 30 minutes after Asr and after Fajr", () => {
      const [evening, morning] = plan({ azkar: true });

      expect(evening).toMatchObject({ title: "Evening azkar", url: "rafeeq://azkar/evening" });
      expect(evening.at).toEqual(minutesAfter(cairoTimes(2026, 12, 13).asr!, 30));
      expect(morning).toMatchObject({ title: "Morning azkar", url: "rafeeq://azkar/morning" });
      expect(morning.at).toEqual(minutesAfter(cairoTimes(2026, 12, 14).fajr!, 30));
    });

    it("fall back to 17:00 and 07:00 without a location", () => {
      const [evening, morning] = plan({ azkar: true }, { coords: null });
      expect(evening.at).toEqual(new Date(2026, 11, 13, 17, 0));
      expect(morning.at).toEqual(new Date(2026, 11, 14, 7, 0));
    });
  });

  describe("Sunnah fasting reminders", () => {
    it("come the evening before, 30 minutes after Isha, and open the tracker", () => {
      const [monday, thursday] = plan({ fasting: true });

      expect(monday).toMatchObject({
        title: "Tomorrow is Monday",
        body: "A Sunnah fast. Plan your suhoor and make your intention tonight.",
        url: "rafeeq://tracker",
      });
      expect(monday.at).toEqual(minutesAfter(cairoTimes(2026, 12, 13).isha!, 30));
      expect(thursday.title).toBe("Tomorrow is Thursday");
      expect(thursday.at).toEqual(minutesAfter(cairoTimes(2026, 12, 16).isha!, 30));
    });

    it("fall back to 21:00 on the eve without a location", () => {
      expect(plan({ fasting: true }, { coords: null })[0].at).toEqual(new Date(2026, 11, 13, 21, 0));
    });

    it("stay quiet through Ramadan, which is obligatory", () => {
      // 7 Feb 2027 is the eve of 1 Ramadan 1448; the whole horizon is Ramadan.
      expect(plan({ fasting: true }, { now: new Date(2027, 1, 7, 10, 0) })).toEqual([]);
    });
  });

  describe("hifz streak reminder", () => {
    it("comes daily at the time picked and opens the Hifz page", () => {
      const planned = plan({ streak: true });

      expect(planned[0]).toMatchObject({ title: "Your hifz streak", url: "rafeeq://hifz" });
      expect(planned[0].at).toEqual(new Date(2026, 11, 13, 21, 0));
      expect(planned[1].at).toEqual(new Date(2026, 11, 14, 21, 0));
    });

    it("starts tomorrow when today's time has passed", () => {
      expect(plan({ streak: true, streakMinute: 5 * 60 + 30 })[0].at).toEqual(new Date(2026, 11, 14, 5, 30));
    });
  });

  it("keeps the earliest ones, in order, within what iOS holds pending", () => {
    const planned = plan({ prayers: true, azkar: true, fasting: true, streak: true });

    expect(planned).toHaveLength(IOS_PENDING_LIMIT);
    planned.forEach((reminder, i) => {
      expect(reminder.at.getTime()).toBeGreaterThan(NOW.getTime());
      if (i > 0) expect(reminder.at.getTime()).toBeGreaterThanOrEqual(planned[i - 1].at.getTime());
    });
  });
});

describe("booking", () => {
  beforeEach(() => {
    localStorage.clear();
    plugin.getPending.mockResolvedValue({ notifications: [{ id: 1 }, { id: 2 }] });
    plugin.cancel.mockResolvedValue(undefined);
    plugin.checkPermissions.mockResolvedValue({ display: "granted" });
    plugin.schedule.mockResolvedValue({ notifications: [] });
  });

  it("replaces what is pending with the plan, each with the link a tap opens", async () => {
    setLocalCoords(CAIRO.lat, CAIRO.lng);
    setLocalReminderSettings({ azkar: true });

    await rescheduleReminders();

    expect(plugin.cancel).toHaveBeenCalledWith({ notifications: [{ id: 1 }, { id: 2 }] });
    const [{ notifications }] = plugin.schedule.mock.calls[0];
    expect(notifications.length).toBeGreaterThan(0);
    expect(notifications.map((n: { id: number }) => n.id)).toEqual(notifications.map((_: unknown, i: number) => i + 1));
    expect(notifications[0]).toMatchObject({
      title: expect.stringMatching(/أذكار/),
      schedule: { at: expect.any(Date) },
      extra: { url: expect.stringMatching(/^rafeeq:\/\/azkar\/(morning|evening)$/) },
    });
  });

  it("leaves the native prayer alarms alone and books only what they leave", async () => {
    setLocalCoords(CAIRO.lat, CAIRO.lng);
    setLocalReminderSettings({ prayers: true, azkar: true, fasting: true, streak: true });
    const alarms = Array.from({ length: 20 }, () => ({ id: -1 }));
    plugin.getPending.mockResolvedValue({ notifications: [{ id: 7 }, ...alarms] });

    await rescheduleReminders();

    expect(plugin.cancel).toHaveBeenCalledWith({ notifications: [{ id: 7 }] });
    expect(plugin.schedule.mock.calls[0][0].notifications).toHaveLength(IOS_PENDING_LIMIT - 20);
  });

  it("clears what is pending and books nothing when everything is off", async () => {
    await rescheduleReminders();

    expect(plugin.cancel).toHaveBeenCalled();
    expect(plugin.schedule).not.toHaveBeenCalled();
  });

  it("books nothing while notifications are not allowed", async () => {
    setLocalReminderSettings({ streak: true });
    plugin.checkPermissions.mockResolvedValue({ display: "denied" });

    await rescheduleReminders();

    expect(plugin.cancel).toHaveBeenCalled();
    expect(plugin.schedule).not.toHaveBeenCalled();
  });

  it("runs one booking after another, so quick changes never interleave", async () => {
    setLocalReminderSettings({ streak: true });

    await Promise.all([rescheduleReminders(), rescheduleReminders()]);

    const [firstSchedule] = plugin.schedule.mock.invocationCallOrder;
    const secondPending = plugin.getPending.mock.invocationCallOrder[1];
    expect(firstSchedule).toBeLessThan(secondPending);
  });

  it("keeps booking after a failed one", async () => {
    setLocalReminderSettings({ streak: true });
    plugin.getPending.mockRejectedValueOnce(new Error("bridge"));

    await expect(rescheduleReminders()).rejects.toThrow("bridge");
    await rescheduleReminders();

    expect(plugin.schedule).toHaveBeenCalledTimes(1);
  });
});

describe("permission", () => {
  it("is granted only when iOS says so", async () => {
    plugin.requestPermissions.mockResolvedValueOnce({ display: "granted" });
    await expect(requestReminderPermission()).resolves.toBe(true);
    plugin.requestPermissions.mockResolvedValueOnce({ display: "denied" });
    await expect(requestReminderPermission()).resolves.toBe(false);
  });
});

describe("onReminderTap", () => {
  it("opens the tapped reminder's link, and ignores one without", async () => {
    const remove = jest.fn().mockResolvedValue(undefined);
    plugin.addListener.mockResolvedValue({ remove });
    const open = jest.fn();

    const stop = onReminderTap(open);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const [, onTap] = plugin.addListener.mock.calls[0];
    onTap({ notification: { extra: { url: "rafeeq://hifz" } } });
    onTap({ notification: {} });

    expect(plugin.addListener).toHaveBeenCalledWith("localNotificationActionPerformed", expect.any(Function));
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith("rafeeq://hifz");

    stop();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(remove).toHaveBeenCalled();
  });
});
