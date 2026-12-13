/**
 * The JavaScript engine against the same references as the Kotlin one
 * (PrayerTimesEngineTest.kt, QiblaEngineTest.kt), so iOS and Android agree.
 *
 * Results are formatted in the place's own time zone, so these pass whatever
 * zone the machine running them is in. Days are given as local noon, which
 * has the same calendar date everywhere the engine reads it.
 */

import {
  DUHA_AFTER_SUNRISE_MINUTES,
  nextAfter,
  parametersFor,
  qiblaFor,
  timesFor,
} from "../prayer-engine";

const CAIRO = { lat: 30.0444, lng: 31.2357, tz: "Africa/Cairo" };
const TROMSO = { lat: 69.6496, lng: 18.956 };

const hhmm = (date: Date, timeZone: string): string =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);

const minutesOf = (value: string): number => {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
};

const expectWithinAMinute = (expected: string, actual: Date | undefined) => {
  expect(actual).toBeInstanceOf(Date);
  const diff = Math.abs(minutesOf(expected) - minutesOf(hhmm(actual!, CAIRO.tz)));
  expect(diff).toBeLessThanOrEqual(1);
};

const cairoDay = () => timesFor(CAIRO.lat, CAIRO.lng, new Date(2026, 8, 19, 12), "egyptian", "shafi");

describe("timesFor", () => {
  it("matches the published Cairo table for the Egyptian method", () => {
    const t = cairoDay();

    expectWithinAMinute("05:15", t.fajr);
    expectWithinAMinute("06:41", t.sunrise);
    expectWithinAMinute("12:50", t.dhuhr);
    expectWithinAMinute("16:18", t.asr);
    expectWithinAMinute("18:57", t.maghrib);
    expectWithinAMinute("20:14", t.isha);
  });

  it("puts Hanafi Asr later than Shafi Asr", () => {
    const day = new Date(2026, 8, 19, 12);
    const shafi = timesFor(CAIRO.lat, CAIRO.lng, day, "egyptian", "shafi").asr!;
    const hanafi = timesFor(CAIRO.lat, CAIRO.lng, day, "egyptian", "hanafi").asr!;

    expect(hanafi.getTime()).toBeGreaterThan(shafi.getTime());
  });

  it("reports Duha a fixed offset after sunrise", () => {
    const t = cairoDay();

    expect((t.duha!.getTime() - t.sunrise!.getTime()) / 60_000).toBe(DUHA_AFTER_SUNRISE_MINUTES);
  });

  it("places midnight and the last third between Maghrib and the next dawn", () => {
    const t = cairoDay();

    expect(t.midnight!.getTime()).toBeGreaterThan(t.maghrib!.getTime());
    expect(t.last_third!.getTime()).toBeGreaterThan(t.midnight!.getTime());
  });

  it("leaves out what the midnight sun makes impossible, without throwing", () => {
    const t = timesFor(TROMSO.lat, TROMSO.lng, new Date(2026, 5, 21, 12), "muslim_world_league", "shafi");

    // No sunrise or sunset, so no dawn, dusk or night to divide. Present keys
    // are real Dates only: never an Invalid Date passed on to the page.
    ["fajr", "sunrise", "duha", "maghrib", "isha", "midnight", "last_third"].forEach((key) => {
      expect(t).not.toHaveProperty(key);
    });
    Object.values(t).forEach((at) => expect(Number.isNaN(at!.getTime())).toBe(false));
  });

  it("computes every time at the same place on an ordinary date", () => {
    const t = timesFor(TROMSO.lat, TROMSO.lng, new Date(2026, 2, 15, 12), "muslim_world_league", "shafi");

    ["fajr", "sunrise", "duha", "dhuhr", "asr", "maghrib", "isha", "midnight", "last_third"].forEach(
      (key) => expect(t).toHaveProperty(key),
    );
  });
});

describe("nextAfter", () => {
  // 03:00 in Cairo (UTC+3 in September 2026).
  const beforeFajr = new Date("2026-09-19T00:00:00Z");

  it("is that morning's Fajr before dawn", () => {
    const next = nextAfter(beforeFajr, CAIRO.lat, CAIRO.lng, "egyptian", "shafi");

    expect(next?.name).toBe("fajr");
    expectWithinAMinute("05:15", next?.at);
  });

  it("never reports sunrise, which is not a prayer", () => {
    // 06:00 in Cairo, between Fajr and sunrise.
    const next = nextAfter(new Date("2026-09-19T03:00:00Z"), CAIRO.lat, CAIRO.lng, "egyptian", "shafi");

    expect(next?.name).toBe("dhuhr");
  });

  it("rolls to the following Fajr once Isha has passed", () => {
    // 22:00 in Cairo.
    const now = new Date("2026-09-19T19:00:00Z");
    const next = nextAfter(now, CAIRO.lat, CAIRO.lng, "egyptian", "shafi");

    expect(next?.name).toBe("fajr");
    expect(next!.at.getTime()).toBeGreaterThan(now.getTime());
  });

  it("does not invent a dawn or dusk under the midnight sun", () => {
    // 22:00 in Tromsø on 21 June: after Asr, and no Maghrib, Isha or Fajr exist.
    const next = nextAfter(new Date("2026-06-21T20:00:00Z"), TROMSO.lat, TROMSO.lng, "muslim_world_league", "shafi");

    expect(["fajr", "maghrib", "isha"]).not.toContain(next?.name);
  });
});

describe("parametersFor", () => {
  it("falls back to Egyptian and Shafi for unknown values, as on Android", () => {
    const fallback = parametersFor("not-a-method", "not-a-madhab");
    const egyptian = parametersFor("egyptian", "shafi");

    expect(fallback.fajrAngle).toBe(egyptian.fajrAngle);
    expect(fallback.ishaAngle).toBe(egyptian.ishaAngle);
    expect(fallback.madhab).toBe("shafi");
  });

  it("maps every method the app offers onto its own parameters", () => {
    expect(parametersFor("umm_al_qura", "shafi").ishaInterval).toBe(90);
    expect(parametersFor("muslim_world_league", "shafi").fajrAngle).toBe(18);
    expect(parametersFor("karachi", "hanafi").madhab).toBe("hanafi");
  });
});

describe("qiblaFor", () => {
  const close = (actual: number, expected: number) =>
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);

  it("matches the Kotlin engine's bearings from true north", () => {
    close(qiblaFor(30.0444, 31.2357).bearing, 136.14); // Cairo
    close(qiblaFor(-6.2088, 106.8456).bearing, 295.15); // Jakarta
    close(qiblaFor(51.5074, -0.1278).bearing, 118.99); // London
    close(qiblaFor(40.0, 39.8262).bearing, 180.0); // due north of Mecca
  });

  it("corrects for the local declination, so a magnetic needle points true", () => {
    const q = qiblaFor(30.0444, 31.2357, new Date("2026-12-01T00:00:00Z"));

    // Cairo's declination is about 5° east under WMM2025.
    expect(q.declination).toBeGreaterThan(3);
    expect(q.declination).toBeLessThan(7);
    close(q.magneticBearing, q.bearing - q.declination);
  });

  it("keeps both bearings in the 0–360 range", () => {
    [
      [64.1466, -21.9426], // Reykjavik: large declination
      [-33.8688, 151.2093],
      [21.0, 39.0],
    ].forEach(([lat, lng]) => {
      const q = qiblaFor(lat, lng);
      [q.bearing, q.magneticBearing].forEach((b) => {
        expect(b).toBeGreaterThanOrEqual(0);
        expect(b).toBeLessThan(360);
      });
    });
  });
});
