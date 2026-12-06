/**
 * Hijri month arithmetic and the occasions the calendar sheet marks.
 *
 * Dates come from the Umm al-Qura calendar the platform's Intl already
 * carries — the same source as the Hijri line on the prayer page, so the two
 * never disagree. Every Gregorian day maps to exactly one Hijri day, which is
 * all the month arithmetic below relies on: a month starts `day - 1` days
 * before any day inside it, and the next one starts the day after it ends.
 *
 * Dates are built at local noon so a DST shift can never push a day across
 * midnight.
 */

export interface HijriDate {
  year: number;
  month: number;
  day: number;
}

export interface HijriMonth {
  year: number;
  month: number;
  /** The Gregorian day that is the 1st of this month, at local noon. */
  start: Date;
  length: number;
}

export type OccasionKey =
  | "newYear"
  | "tasua"
  | "ashura"
  | "ramadanStart"
  | "lastTen"
  | "eidFitr"
  | "dhulHijjahTen"
  | "arafah"
  | "eidAdha"
  | "tashreeq"
  | "whiteDays";

export interface MonthOccasion {
  key: OccasionKey;
  fromDay: number;
  toDay: number;
  start: Date;
  end: Date;
}

export interface NextOccasion {
  key: OccasionKey;
  start: Date;
  end: Date;
  /** 0 when it is today or already under way. */
  daysAway: number;
}

const hijriFormat = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", {
  day: "numeric",
  month: "numeric",
  year: "numeric",
});

const noon = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);

export const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

export function toHijri(d: Date): HijriDate {
  const parts = hijriFormat.formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

export function hijriMonthOf(d: Date): HijriMonth {
  const h = toHijri(d);
  const start = addDays(noon(d), 1 - h.day);
  const length = toHijri(addDays(start, 29)).day === 30 ? 30 : 29;
  return { year: h.year, month: h.month, start, length };
}

export function shiftHijriMonth(m: HijriMonth, by: 1 | -1): HijriMonth {
  return hijriMonthOf(by === 1 ? addDays(m.start, m.length) : addDays(m.start, -1));
}

export function monthDays(m: HijriMonth): Date[] {
  return Array.from({ length: m.length }, (_, i) => addDays(m.start, i));
}

/** `to: "end"` runs to the month's last day, whether that is the 29th or 30th. */
interface OccasionRule {
  key: OccasionKey;
  month: number;
  from: number;
  to?: number | "end";
}

const RULES: OccasionRule[] = [
  { key: "newYear", month: 1, from: 1 },
  { key: "tasua", month: 1, from: 9 },
  { key: "ashura", month: 1, from: 10 },
  { key: "ramadanStart", month: 9, from: 1 },
  { key: "lastTen", month: 9, from: 21, to: "end" },
  { key: "eidFitr", month: 10, from: 1 },
  { key: "dhulHijjahTen", month: 12, from: 1, to: 10 },
  { key: "arafah", month: 12, from: 9 },
  { key: "eidAdha", month: 12, from: 10 },
  { key: "tashreeq", month: 12, from: 11, to: 13 },
];

/**
 * The White Days (13th–15th) fall in every month but two: Ramadan is fasted
 * whole, and the 13th of Dhul Hijjah is a day of Tashreeq, when fasting is
 * not allowed — the same rule the Worship Tracker's fasting reminder uses.
 */
function whiteDays(month: number): OccasionRule | null {
  if (month === 9) return null;
  return { key: "whiteDays", month, from: month === 12 ? 14 : 13, to: 15 };
}

export function monthOccasions(m: HijriMonth): MonthOccasion[] {
  const white = whiteDays(m.month);
  const rules = RULES.filter((r) => r.month === m.month).concat(white ? [white] : []);
  return rules
    .map((r) => {
      const toDay = r.to === "end" ? m.length : r.to ?? r.from;
      return {
        key: r.key,
        fromDay: r.from,
        toDay,
        start: addDays(m.start, r.from - 1),
        end: addDays(m.start, toDay - 1),
      };
    })
    .sort((a, b) => a.fromDay - b.fromDay || b.toDay - a.toDay);
}

/** Hijri day numbers in this month that any occasion covers. */
export function occasionDays(m: HijriMonth): Set<number> {
  const days = new Set<number>();
  for (const o of monthOccasions(m)) {
    for (let d = o.fromDay; d <= o.toDay; d++) days.add(d);
  }
  return days;
}

const DAY_MS = 86_400_000;
export const daysBetween = (a: Date, b: Date) => Math.round((noon(b).getTime() - noon(a).getTime()) / DAY_MS);

/**
 * The next occasion worth counting down to. The White Days are left out:
 * they come every month, so they would almost always be "next" and hide the
 * occasions people actually plan around. One already under way counts as
 * today. Looks up to a year and a month ahead, which always reaches one.
 */
export function nextOccasion(from: Date): NextOccasion | null {
  let month = hijriMonthOf(from);
  for (let i = 0; i < 14; i++) {
    const hit = monthOccasions(month).find(
      (o) => o.key !== "whiteDays" && daysBetween(from, o.end) >= 0,
    );
    if (hit) {
      return {
        key: hit.key,
        start: hit.start,
        end: hit.end,
        daysAway: Math.max(0, daysBetween(from, hit.start)),
      };
    }
    month = shiftHijriMonth(month, 1);
  }
  return null;
}
