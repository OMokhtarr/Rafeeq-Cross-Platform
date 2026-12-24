/**
 * Decides which verse a voice search landed on, from the places the engine
 * reports.
 *
 * Reciters usually open with the isti'adhah or the basmala, and both are also
 * verse text: the end of 16:98, and 1:1. A place inside one of them is held
 * until the recitation shows whether it was only an opening.
 */

import type { SttPlace } from "../../../core/services/audio/stt/types";

export interface VersePlace {
  surah: number;
  ayah: number;
}

interface Opening extends VersePlace {
  /** 0-based word of the verse the opening phrase starts at. */
  fromWord: number;
  /** Whether the verse is the answer when nothing else was recited. */
  answersAlone: boolean;
}

const OPENINGS: readonly Opening[] = [
  { surah: 1, ayah: 1, fromWord: 0, answersAlone: true },
  { surah: 16, ayah: 98, fromWord: 3, answersAlone: false },
];

/** Correct words of the next verse that confirm a held one. Two are not
 *  enough: "الحمد لله" follows the basmala in five surahs, not only in 1:2. */
const CONFIRM_WORDS = 3;

export interface PlaceFinder {
  /** Takes the places of one engine event. Returns the verse once it is known. */
  hear(places: readonly SttPlace[]): VersePlace | null;
  /** The answer when listening ends without a known verse. */
  finish(): VersePlace | null;
}

export function createPlaceFinder(): PlaceFinder {
  let held: Opening | null = null;
  const nextVerseWords = new Set<number>();

  const hear = (places: readonly SttPlace[]): VersePlace | null => {
    for (const p of places) {
      if (!p.ok) continue;
      if (held && p.surah === held.surah && p.ayah === held.ayah) continue;
      if (held && p.surah === held.surah && p.ayah === held.ayah + 1) {
        nextVerseWords.add(p.word);
        if (nextVerseWords.size >= CONFIRM_WORDS) {
          return { surah: held.surah, ayah: held.ayah };
        }
        continue;
      }
      const opening = OPENINGS.find(
        (o) => o.surah === p.surah && o.ayah === p.ayah && p.word >= o.fromWord,
      );
      if (!opening) return { surah: p.surah, ayah: p.ayah };
      held = opening;
      nextVerseWords.clear();
    }
    return null;
  };

  const finish = (): VersePlace | null =>
    held?.answersAlone ? { surah: held.surah, ayah: held.ayah } : null;

  return { hear, finish };
}
