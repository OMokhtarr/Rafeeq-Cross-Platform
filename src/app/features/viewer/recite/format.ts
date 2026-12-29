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

/** "0:47", in the digits of the recording bar. */
export function clock(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
