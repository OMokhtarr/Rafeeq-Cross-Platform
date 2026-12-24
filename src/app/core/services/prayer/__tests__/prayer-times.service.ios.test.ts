/**
 * The iOS path, in its own file because the services pick their backend once
 * at module load. iOS has no RafeeqPrayer plugin: times, settings and the
 * qibla come from prayer-engine.ts and prayer-local.ts, and the plugin must
 * never be called (it would throw "not implemented on ios").
 */

jest.mock("@capacitor/core", () => {
  const plugin = new Proxy(
    {},
    {
      // Any plugin method the service reaches for is a recorded jest.fn, so
      // a single assertion can prove none was called.
      get: (target: Record<string, jest.Mock>, name: string) =>
        (target[name] ??= jest.fn().mockRejectedValue(new Error("not implemented on ios"))),
    },
  );
  return {
    registerPlugin: () => plugin,
    Capacitor: { isNativePlatform: () => true, getPlatform: () => "ios" },
  };
});

jest.mock("@capacitor/geolocation", () => ({
  Geolocation: {
    getCurrentPosition: jest.fn(),
    checkPermissions: jest.fn(),
    requestPermissions: jest.fn(),
  },
}));

jest.mock("@capgo/nativegeocoder", () => ({
  NativeGeocoder: { reverseGeocode: jest.fn() },
}));

jest.mock("@capacitor/local-notifications", () => ({
  LocalNotifications: {
    // As Capacitor's plugin objects do: see ios-reminders.test.ts.
    then: () => undefined,
    getPending: jest.fn(),
    cancel: jest.fn(),
    checkPermissions: jest.fn(),
    requestPermissions: jest.fn(),
    schedule: jest.fn(),
    addListener: jest.fn(),
  },
}));

import { registerPlugin } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import { NativeGeocoder } from "@capgo/nativegeocoder";
import { LocalNotifications } from "@capacitor/local-notifications";
import * as service from "../prayer-times.service";
import { loadQibla } from "../qibla.service";
import { setReminderLanguage } from "../ios-reminders";
import { PRAYERS_ONLY } from "../prayer-times.types";

const plugin = registerPlugin("RafeeqPrayer") as unknown as Record<string, jest.Mock>;
const geo = Geolocation as unknown as Record<
  "getCurrentPosition" | "checkPermissions" | "requestPermissions",
  jest.Mock
>;

const reverseGeocode = NativeGeocoder.reverseGeocode as jest.Mock;
const notifications = LocalNotifications as unknown as Record<
  "getPending" | "cancel" | "checkPermissions" | "requestPermissions" | "schedule",
  jest.Mock
>;
/** The titles of the last booking, in order. */
const bookedTitles = (): string[] => {
  const calls = notifications.schedule.mock.calls;
  if (calls.length === 0) return [];
  return calls[calls.length - 1][0].notifications.map((n: { title: string }) => n.title);
};

const CAIRO = { latitude: 30.0444, longitude: 31.2357 };
/** Apple's answer for Cairo, in the language asked for. */
const cairoAddress = (locale: string) => ({
  addresses: [
    {
      locality: locale === "ar" ? "القاهرة" : "Cairo",
      administrativeArea: locale === "ar" ? "محافظة القاهرة" : "Cairo Governorate",
      countryName: locale === "ar" ? "مصر" : "Egypt",
    },
  ],
});
const flushLookups = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const granted = { location: "granted", coarseLocation: "granted" };
const servicesOff = Object.assign(new Error("Location services are not enabled."), {
  code: "OS-PLUG-GLOC-0007",
});

const expectPluginUntouched = () =>
  Object.values(plugin).forEach((fn) => expect(fn).not.toHaveBeenCalled());

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  geo.checkPermissions.mockResolvedValue(granted);
  geo.requestPermissions.mockResolvedValue(granted);
  geo.getCurrentPosition.mockResolvedValue({ coords: CAIRO });
  reverseGeocode.mockImplementation(async ({ defaultLocale }: { defaultLocale: string }) =>
    cairoAddress(defaultLocale),
  );
  notifications.getPending.mockResolvedValue({ notifications: [] });
  notifications.cancel.mockResolvedValue(undefined);
  notifications.checkPermissions.mockResolvedValue({ display: "granted" });
  notifications.requestPermissions.mockResolvedValue({ display: "granted" });
  notifications.schedule.mockResolvedValue({ notifications: [] });
});

describe("before a location is set", () => {
  it("reports no location, so the page shows its prompt", async () => {
    await expect(service.loadPrayerDay()).resolves.toEqual({
      hasLocation: false,
      times: null,
      next: null,
    });
    await expect(loadQibla()).resolves.toMatchObject({ hasLocation: false, bearing: null });
    expect((await service.getPrayerConfig()).hasLocation).toBe(false);
    expectPluginUntouched();
  });
});

describe("requestLocation", () => {
  it("stores the fix, after which the page has times, a next prayer and a qibla", async () => {
    await expect(service.requestLocation()).resolves.toBe("granted");

    const day = await service.loadPrayerDay();
    expect(day.hasLocation).toBe(true);
    ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"].forEach((key) =>
      expect(day.times?.[key as "fajr"]).toBeInstanceOf(Date),
    );
    expect(day.next?.at.getTime()).toBeGreaterThan(Date.now());

    const qibla = await loadQibla();
    expect(qibla.hasLocation).toBe(true);
    expect(Math.abs(qibla.bearing! - 136.14)).toBeLessThan(1);

    expect((await service.getPrayerConfig()).hasLocation).toBe(true);
    expectPluginUntouched();
  });

  it("asks for the permission when it has not been decided yet", async () => {
    geo.checkPermissions.mockResolvedValue({ location: "prompt", coarseLocation: "prompt" });

    await expect(service.requestLocation()).resolves.toBe("granted");
    expect(geo.requestPermissions).toHaveBeenCalled();
  });

  it("reports denied and stores nothing when the permission is refused", async () => {
    const denied = { location: "denied", coarseLocation: "denied" };
    geo.checkPermissions.mockResolvedValue(denied);
    geo.requestPermissions.mockResolvedValue(denied);

    await expect(service.requestLocation()).resolves.toBe("denied");
    expect((await service.loadPrayerDay()).hasLocation).toBe(false);
  });

  it("reports services-off when iOS refuses because location is switched off", async () => {
    geo.checkPermissions.mockRejectedValue(servicesOff);

    await expect(service.requestLocation()).resolves.toBe("services-off");
    expectPluginUntouched();
  });

  it("reports failed when the fix does not arrive but location is on", async () => {
    geo.getCurrentPosition.mockRejectedValue(new Error("timeout"));

    await expect(service.requestLocation()).resolves.toBe("failed");
  });
});

describe("locationServicesEnabled", () => {
  it("reads location as on unless iOS refuses with the services-off code", async () => {
    await expect(service.locationServicesEnabled()).resolves.toBe(true);

    geo.checkPermissions.mockRejectedValueOnce(servicesOff);
    await expect(service.locationServicesEnabled()).resolves.toBe(false);
  });
});

describe("settings", () => {
  it("keeps the calculation method and madhab, and recomputes with them", async () => {
    await service.requestLocation();
    const shafiAsr = (await service.loadPrayerDay()).times!.asr!;

    await service.setPrayerConfig({ method: "umm_al_qura", madhab: "hanafi" });

    expect(await service.getPrayerConfig()).toMatchObject({
      method: "umm_al_qura",
      madhab: "hanafi",
    });
    const hanafiAsr = (await service.loadPrayerDay()).times!.asr!;
    expect(hanafiAsr.getTime()).toBeGreaterThan(shafiAsr.getTime());
  });

  it("starts from the Android defaults", async () => {
    expect(await service.getPrayerConfig()).toEqual({
      method: "egyptian",
      madhab: "shafi",
      use24Hour: false,
      hasLocation: false,
    });
    expect(await service.getVisibleTimes()).toEqual([
      "fajr",
      "sunrise",
      "dhuhr",
      "asr",
      "maghrib",
      "isha",
    ]);
  });

  it("keeps the chosen times, never hiding the five prayers", async () => {
    await service.setVisibleTimes(["duha", "last_third"]);

    expect(await service.getVisibleTimes()).toEqual([
      "fajr",
      "dhuhr",
      "asr",
      "maghrib",
      "isha",
      "duha",
      "last_third",
    ]);
  });

  it("shows the requested day's times", async () => {
    await service.requestLocation();

    const day = await service.loadPrayerDay("2026-09-19");
    // 05:14 in Cairo (UTC+3) on that date.
    expect(day.times!.fajr!.toISOString().slice(0, 10)).toBe("2026-09-19");
  });
});

describe("place name", () => {
  it("looks the fix up after it is stored and tells the page when the name lands", async () => {
    const onChange = jest.fn();
    const stop = service.onPlaceChanged(onChange);

    await service.requestLocation();
    await flushLookups();

    expect(onChange).toHaveBeenCalledTimes(1);
    await expect(service.getPlace()).resolves.toBe("Cairo");
    expect(reverseGeocode).toHaveBeenCalledWith(
      // Rounded: the App Store answers declare approximate location only.
      expect.objectContaining({ latitude: 30.04, longitude: 31.24 }),
    );
    stop();
  });

  it("speaks the device's language, as on Android", async () => {
    const language = jest.spyOn(navigator, "language", "get").mockReturnValue("ar-EG");
    await service.requestLocation();
    await flushLookups();

    await expect(service.getPlace()).resolves.toBe("القاهرة");
    language.mockRestore();
  });

  it("falls back to the region when there is no town", async () => {
    reverseGeocode.mockResolvedValue({
      addresses: [{ locality: " ", subAdministrativeArea: "", administrativeArea: "Sinai" }],
    });
    await service.requestLocation();
    await flushLookups();

    await expect(service.getPlace()).resolves.toBe("Sinai");
  });

  it("leaves the page title in place when the lookup fails offline", async () => {
    reverseGeocode.mockRejectedValue(new Error("CLGeocoder:reverseGeocodeLocation Error"));
    const onChange = jest.fn();
    const stop = service.onPlaceChanged(onChange);

    await expect(service.requestLocation()).resolves.toBe("granted");
    await flushLookups();

    await expect(service.getPlace()).resolves.toBeNull();
    expect(onChange).not.toHaveBeenCalled();
    stop();
  });

  it("drops the old city after a real move, but keeps it for a re-fix nearby", async () => {
    await service.requestLocation();
    await flushLookups();
    reverseGeocode.mockRejectedValue(new Error("offline"));

    // About 1 km away: still Cairo while the new lookup fails.
    geo.getCurrentPosition.mockResolvedValue({ coords: { latitude: 30.05, longitude: 31.24 } });
    await service.requestLocation();
    await flushLookups();
    await expect(service.getPlace()).resolves.toBe("Cairo");

    // Alexandria, about 180 km away: Cairo would now be wrong.
    geo.getCurrentPosition.mockResolvedValue({ coords: { latitude: 31.2, longitude: 29.92 } });
    await service.requestLocation();
    await flushLookups();
    await expect(service.getPlace()).resolves.toBeNull();
  });
});

describe("reminders", () => {
  it("start off, at the Android defaults", async () => {
    expect(service.remindersSupported()).toBe(true);
    await expect(service.getReminders()).resolves.toEqual({ enabled: false, prayers: [...PRAYERS_ONLY] });
    await expect(service.getAzkarReminders()).resolves.toBe(false);
    await expect(service.getFastingReminders()).resolves.toBe(false);
    await expect(service.getStreakReminder()).resolves.toEqual({
      enabled: false,
      minuteOfDay: service.DEFAULT_STREAK_REMINDER_MINUTE,
    });
  });

  it("turn on once notifications are allowed, and are booked", async () => {
    await expect(service.enableAzkarReminders()).resolves.toBe(true);

    await expect(service.getAzkarReminders()).resolves.toBe(true);
    expect(bookedTitles()).toContain("أذكار الصباح");
    expectPluginUntouched();
  });

  it("stay off when notifications are refused", async () => {
    notifications.requestPermissions.mockResolvedValue({ display: "denied" });

    await expect(service.enableFastingReminders()).resolves.toBe(false);
    await expect(service.enableStreakReminder()).resolves.toBe(false);

    await expect(service.getFastingReminders()).resolves.toBe(false);
    await expect(service.getStreakReminder()).resolves.toMatchObject({ enabled: false });
    expect(notifications.schedule).not.toHaveBeenCalled();
  });

  it("take a location first for prayer reminders, then book the prayers", async () => {
    await expect(service.enableReminders()).resolves.toBe(true);

    expect(geo.getCurrentPosition).toHaveBeenCalled();
    await expect(service.getReminders()).resolves.toMatchObject({ enabled: true });
    expect(bookedTitles()).toEqual(expect.arrayContaining(["الفجر", "الظهر", "العصر", "المغرب", "العشاء"]));
  });

  it("stay off for prayers when the location is refused, without asking about notifications", async () => {
    geo.checkPermissions.mockResolvedValue({ location: "prompt", coarseLocation: "prompt" });
    geo.requestPermissions.mockResolvedValue({ location: "denied", coarseLocation: "denied" });

    await expect(service.enableReminders()).resolves.toBe(false);

    await expect(service.getReminders()).resolves.toMatchObject({ enabled: false });
    expect(notifications.requestPermissions).not.toHaveBeenCalled();
  });

  it("change the streak time alone, keeping it on", async () => {
    await service.enableStreakReminder();
    await service.setStreakReminder({ minuteOfDay: 6 * 60 });

    await expect(service.getStreakReminder()).resolves.toEqual({ enabled: true, minuteOfDay: 6 * 60 });
  });

  it("are booked again in the app's language when it changes", async () => {
    await service.enableAzkarReminders();
    setReminderLanguage("en");
    await flushLookups();

    expect(bookedTitles()).toContain("Morning azkar");
  });

  it("are turned off and cleared", async () => {
    await service.enableAzkarReminders();
    notifications.getPending.mockResolvedValue({ notifications: [{ id: 1 }, { id: 2 }] });
    notifications.schedule.mockClear();

    await service.setAzkarReminders(false);

    await expect(service.getAzkarReminders()).resolves.toBe(false);
    expect(notifications.cancel).toHaveBeenCalledWith({ notifications: [{ id: 1 }, { id: 2 }] });
    expect(notifications.schedule).not.toHaveBeenCalled();
  });
});

describe("when notifications are off in iPhone Settings", () => {
  it("reports it in the reminder health", async () => {
    await expect(service.getReminderHealth()).resolves.toMatchObject({ notifications: true });

    notifications.checkPermissions.mockResolvedValue({ display: "denied" });

    await expect(service.getReminderHealth()).resolves.toMatchObject({
      notifications: false,
      exactAlarms: true,
      batteryUnrestricted: true,
    });
    expectPluginUntouched();
  });

  it("opens Rafeeq's page in the Settings app", async () => {
    const open = jest.spyOn(window, "open").mockReturnValue(null);

    await expect(service.openAppSettings()).resolves.toBe(true);

    expect(open).toHaveBeenCalledWith("app-settings:", "_blank");
    expectPluginUntouched();
    open.mockRestore();
  });
});

describe("what iOS does not have yet", () => {
  it("answers as off or unsupported instead of calling the absent plugin", async () => {
    await expect(service.getWidgetInfo()).resolves.toEqual({ supported: false, placed: 0 });
    await expect(service.getReminderHealth()).resolves.toMatchObject({ exactAlarms: true });
    await expect(service.syncAppTheme(true)).resolves.toBeUndefined();
    expect(service.onPlaceChanged(() => {})).toEqual(expect.any(Function));
    expectPluginUntouched();
  });
});
