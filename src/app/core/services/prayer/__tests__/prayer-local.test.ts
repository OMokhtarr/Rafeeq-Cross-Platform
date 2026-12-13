let mockPlatform = "ios";
jest.mock("@capacitor/core", () => ({
  Capacitor: { getPlatform: () => mockPlatform },
}));

import {
  DEFAULT_STREAK_REMINDER_MINUTE,
  localConfig,
  localCoords,
  localReminderSettings,
  localVisibleTimes,
  prayerBackend,
  sanitiseVisibleTimes,
  setLocalConfig,
  setLocalCoords,
  setLocalPlaceNames,
  setLocalReminderSettings,
} from "../prayer-local";

const KEY = "rafiq_prayer_v1";

beforeEach(() => {
  localStorage.clear();
});

describe("prayerBackend", () => {
  it.each([
    ["android", "native"],
    ["ios", "local"],
    ["web", "none"],
  ])("uses the %s backend it can run", (platform, backend) => {
    mockPlatform = platform;
    expect(prayerBackend()).toBe(backend);
  });
});

describe("stored coordinates", () => {
  it("round-trips a fix", () => {
    setLocalCoords(30.0444, 31.2357);
    expect(localCoords()).toEqual({ lat: 30.0444, lng: 31.2357 });
  });

  it("treats damaged or impossible values as no location, not as a place", () => {
    localStorage.setItem(KEY, "{not json");
    expect(localCoords()).toBeNull();

    localStorage.setItem(KEY, JSON.stringify({ lat: 95, lng: 10 }));
    expect(localCoords()).toBeNull();

    localStorage.setItem(KEY, JSON.stringify({ lat: "30", lng: 31 }));
    expect(localCoords()).toBeNull();
  });
});

describe("calculation settings", () => {
  it("keeps a change to one setting without touching the others or the fix", () => {
    setLocalCoords(21.4225, 39.8262);
    setLocalConfig({ method: "umm_al_qura" });
    setLocalConfig({ madhab: "hanafi" });

    expect(localConfig()).toEqual({
      method: "umm_al_qura",
      madhab: "hanafi",
      use24Hour: false,
      hasLocation: true,
    });
  });

  it("falls back to the defaults for values it does not know", () => {
    localStorage.setItem(KEY, JSON.stringify({ method: "tehran", madhab: "maliki" }));

    expect(localConfig()).toMatchObject({ method: "egyptian", madhab: "shafi" });
  });
});

describe("visible times", () => {
  it("always includes the five prayers, drops unknown keys and keeps display order", () => {
    expect(sanitiseVisibleTimes(["last_third", "bogus", "sunrise"])).toEqual([
      "fajr",
      "sunrise",
      "dhuhr",
      "asr",
      "maghrib",
      "isha",
      "last_third",
    ]);
  });

  it("repairs a stored list that lost a prayer", () => {
    localStorage.setItem(KEY, JSON.stringify({ visibleTimes: ["dhuhr"] }));

    expect(localVisibleTimes()).toEqual(["fajr", "dhuhr", "asr", "maghrib", "isha"]);
  });
});

describe("place names", () => {
  it("refuses names looked up for a fix that has since been replaced", () => {
    setLocalCoords(30.0444, 31.2357);
    setLocalCoords(31.2, 29.92);

    expect(setLocalPlaceNames(30.0444, 31.2357, { en: "Cairo", ar: "القاهرة" })).toBe(false);
  });

  it("keeps a name already stored when one language fails", () => {
    setLocalCoords(30.0444, 31.2357);
    setLocalPlaceNames(30.0444, 31.2357, { en: "Cairo", ar: "القاهرة" });
    setLocalPlaceNames(30.0444, 31.2357, { en: null, ar: "القاهرة الجديدة" });

    expect(JSON.parse(localStorage.getItem(KEY)!)).toMatchObject({
      placeEn: "Cairo",
      placeAr: "القاهرة الجديدة",
    });
  });
});

describe("reminder settings", () => {
  it("start with every reminder off, all five prayers, 21:00 and Arabic", () => {
    expect(localReminderSettings()).toEqual({
      prayers: false,
      prayerKeys: ["fajr", "dhuhr", "asr", "maghrib", "isha"],
      azkar: false,
      fasting: false,
      streak: false,
      streakMinute: DEFAULT_STREAK_REMINDER_MINUTE,
      lang: "ar",
    });
  });

  it("change only the fields given, leaving the prayer settings alone", () => {
    setLocalConfig({ method: "karachi" });
    setLocalReminderSettings({ azkar: true, lang: "en" });
    setLocalReminderSettings({ streak: true, prayers: undefined });

    expect(localReminderSettings()).toMatchObject({ azkar: true, streak: true, prayers: false, lang: "en" });
    expect(localConfig().method).toBe("karachi");
  });

  it("ignore stored values that are not real prayers or times of day", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({ reminderPrayers: ["isha", "sunrise", "fajr"], streakMinute: 24 * 60, appLang: "fr" }),
    );

    expect(localReminderSettings()).toMatchObject({
      prayerKeys: ["fajr", "isha"],
      streakMinute: DEFAULT_STREAK_REMINDER_MINUTE,
      lang: "ar",
    });
  });
});
