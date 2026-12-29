/** How a session is named and timed, in the review and in the saved list. */

import type { AyahRef } from "../../../core/services/audio/recitations.service";
import { getSurahNameIn } from "../../../core/services/data/metadata.service";
import { toHindiNumbers } from "../../../core/utils/arabic.util";

type Lang = "ar" | "en";

const num = (n: number, lang: Lang) => (lang === "ar" ? toHindiNumbers(n) : String(n));

/** "آل عمران ٢٣". */
export const ayahLabel = ({ sura, aya }: AyahRef, lang: Lang): string =>
  `${getSurahNameIn(sura, lang)} ${num(aya, lang)}`;

/** "آل عمران ٢٣–٢٥", or both ends in full across surahs. */
export function rangeLabel(from: AyahRef, to: AyahRef, lang: Lang): string {
  if (from.sura !== to.sura) return `${ayahLabel(from, lang)} – ${ayahLabel(to, lang)}`;
  const start = ayahLabel(from, lang);
  return from.aya === to.aya ? start : `${start}–${num(to.aya, lang)}`;
}

const DAY_MS = 86_400_000;
const midnight = (at: Date) => new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();

/** "اليوم", "أمس", the day's name within a week, and the date before that. */
export function dayLabel(iso: string, lang: Lang, now = new Date()): string {
  const at = new Date(iso);
  // Rounded, as a day of a clock change is not 24 hours.
  const days = Math.round((midnight(now) - midnight(at)) / DAY_MS);
  if (days === 0) return lang === "ar" ? "اليوم" : "Today";
  if (days === 1) return lang === "ar" ? "أمس" : "Yesterday";
  const format: Intl.DateTimeFormatOptions =
    days > 1 && days < 7
      ? { weekday: "long" }
      : {
          day: "numeric",
          month: "long",
          ...(at.getFullYear() !== now.getFullYear() && { year: "numeric" }),
        };
  // The Gregorian calendar, whatever the phone's own is.
  return at.toLocaleDateString(lang === "ar" ? "ar-EG-u-ca-gregory" : "en-GB", format);
}

/** "0:47", in the digits of the recording bar. */
export function clock(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
