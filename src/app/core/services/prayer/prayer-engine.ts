/**
 * PRAYER ENGINE (JavaScript)
 * Prayer times and the qibla for platforms without the native plugin (iOS).
 *
 * A port of PrayerTimesEngine.kt and QiblaEngine.kt onto `adhan`, the
 * JavaScript sibling of the adhan-java library Android uses, so both
 * platforms share one set of astronomical rules and conventions: the same
 * methods, the middle-of-the-night high-latitude rule, Duha 24 minutes after
 * sunrise, and the night divided by SunnahTimes.
 *
 * Pure functions over their arguments: no storage and no platform calls.
 * The day is the device's local calendar day, as on Android.
 */

import {
  CalculationMethod,
  type CalculationParameters,
  Coordinates,
  HighLatitudeRule,
  Madhab,
  PrayerTimes,
  Qibla,
  SunnahTimes,
} from "adhan";
import { magvar } from "magvar";
import type { PrayerKey, PrayerMadhab, PrayerMethod } from "./prayer-times.types";
import { PRAYERS_ONLY } from "./prayer-times.types";

/** Minutes after sunrise at which Duha is reported (PrayerTimesEngine.kt). */
export const DUHA_AFTER_SUNRISE_MINUTES = 24;

const METHODS: Record<PrayerMethod, () => CalculationParameters> = {
  egyptian: CalculationMethod.Egyptian,
  umm_al_qura: CalculationMethod.UmmAlQura,
  muslim_world_league: CalculationMethod.MuslimWorldLeague,
  karachi: CalculationMethod.Karachi,
  north_america: CalculationMethod.NorthAmerica,
  dubai: CalculationMethod.Dubai,
  qatar: CalculationMethod.Qatar,
  kuwait: CalculationMethod.Kuwait,
  singapore: CalculationMethod.Singapore,
  moon_sighting_committee: CalculationMethod.MoonsightingCommittee,
};

/** Unknown or corrupt values fall back to Egyptian and Shafi, as on Android. */
export function parametersFor(method: string, madhab: string): CalculationParameters {
  const params = (METHODS[method as PrayerMethod] ?? CalculationMethod.Egyptian)();
  params.madhab = madhab === "hanafi" ? Madhab.Hanafi : Madhab.Shafi;
  params.highLatitudeRule = HighLatitudeRule.MiddleOfTheNight;
  return params;
}

/**
 * `adhan` reports a time it cannot compute (inside the midnight-sun window at
 * high latitude) as an Invalid Date rather than null. Absent is the honest
 * answer there, so those are dropped instead of passed on.
 */
const isValid = (date: Date): boolean => !Number.isNaN(date.getTime());

export type DayTimes = Partial<Record<PrayerKey, Date>>;

/**
 * Every time for the local calendar day that contains `date`. A key is
 * present only when it has a real time.
 */
export function timesFor(
  lat: number,
  lng: number,
  date: Date,
  method: string,
  madhab: string,
): DayTimes {
  const p = new PrayerTimes(new Coordinates(lat, lng), date, parametersFor(method, madhab));
  const times: DayTimes = {};
  const add = (key: PrayerKey, at: Date) => {
    if (isValid(at)) times[key] = at;
  };

  add("fajr", p.fajr);
  add("sunrise", p.sunrise);
  add("dhuhr", p.dhuhr);
  add("asr", p.asr);
  add("maghrib", p.maghrib);
  add("isha", p.isha);
  if (times.sunrise) {
    add("duha", new Date(times.sunrise.getTime() + DUHA_AFTER_SUNRISE_MINUTES * 60_000));
  }

  // SunnahTimes divides the night from sunset to the next dawn, so it means
  // something only when the day produced both ends of that night.
  if (times.maghrib && times.fajr) {
    const sunnah = new SunnahTimes(p);
    add("midnight", sunnah.middleOfTheNight);
    add("last_third", sunnah.lastThirdOfTheNight);
  }
  return times;
}

/**
 * The next of the five prayers strictly after `now`, rolling to tomorrow's
 * Fajr once Isha has passed. Null when none can be computed (midnight sun):
 * for a prayer time, unavailable is the right answer, not an invented one.
 */
export function nextAfter(
  now: Date,
  lat: number,
  lng: number,
  method: string,
  madhab: string,
): { name: PrayerKey; at: Date } | null {
  const today = timesFor(lat, lng, now, method, madhab);
  for (const name of PRAYERS_ONLY) {
    const at = today[name];
    if (at && at.getTime() > now.getTime()) return { name, at };
  }

  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const fajr = timesFor(lat, lng, tomorrow, method, madhab).fajr;
  return fajr ? { name: "fajr", at: fajr } : null;
}

const normalise = (degrees: number): number => ((degrees % 360) + 360) % 360;

/**
 * The bearing to the Kaaba from true north, the local magnetic declination
 * (positive where magnetic north lies east of true north) and the bearing a
 * magnetic compass needle should show, which is the first less the second.
 *
 * The declination comes from the World Magnetic Model (`magvar`, WMM2025),
 * offline, as Android's GeomagneticField does.
 */
export function qiblaFor(
  lat: number,
  lng: number,
  when: Date = new Date(),
): { bearing: number; magneticBearing: number; declination: number } {
  const bearing = normalise(Qibla(new Coordinates(lat, lng)));
  const declination = magvar(lat, lng, 0, when);
  return {
    bearing,
    magneticBearing: normalise(bearing - declination),
    declination,
  };
}
