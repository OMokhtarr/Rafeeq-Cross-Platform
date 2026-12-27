/**
 * TAJWEED NOTES — the words of a recite session that Tasmee heard with a wrong
 * harakah, or without their madd, ghunnah or qalqalah.
 *
 * They are kept apart from the aligner's red words (Marks): the aligner knows
 * whether a word was said, this knows how. Hints, not a verdict — the model
 * does not check every rule and misses some slips.
 */

import type { Verse } from "../../../../shared/models/verse.model";
import type {
  TajweedChange,
  TajweedReason,
} from "../../../services/audio/speech-to-text-stream.service";
import type { MarkKind, Marks } from "../../../services/quran/recite-aligner.service";

/** `sura:aya:wordIndex` → reason. The same keys as Marks. */
export type TajweedNotes = ReadonlyMap<string, TajweedReason>;

/** Everything a word can be shown for. */
export type SlipKind = MarkKind | TajweedReason;

/** Reasons people see. Take one out if the device test shows it is unreliable. */
export const SHOWN_REASONS: ReadonlySet<TajweedReason> = new Set<TajweedReason>([
  "vowel",
  "madd",
  "ghunnah",
  "qalqalah",
]);

/** The notes after `changes`; the same map when nothing changed. */
export function applyChanges(notes: TajweedNotes, changes: TajweedChange[]): TajweedNotes {
  const next = new Map(notes);
  let changed = false;
  for (const { surah, ayah, word, reason } of changes) {
    const key = `${surah}:${ayah}:${word}`;
    if ((next.get(key) ?? null) === reason) continue;
    changed = true;
    if (reason) next.set(key, reason);
    else next.delete(key);
  }
  return changed ? next : notes;
}

/** The notes to show: none on a word that is already red, and with `tajweedOn`
 *  false only wrong harakat, which are mistakes and not tajweed. */
export function visibleNotes(
  notes: TajweedNotes,
  marks: Marks,
  tajweedOn: boolean,
): TajweedNotes {
  return new Map(
    [...notes].filter(
      ([key, reason]) =>
        SHOWN_REASONS.has(reason) && !marks.has(key) && (tajweedOn || reason === "vowel"),
    ),
  );
}

/** Keys `sura:aya:position` for MushafPage, for the words of `verses`. */
export function notePositionKeys(
  notes: TajweedNotes,
  verses: Verse[],
): { mistakes: Set<string>; tajweed: Set<string> } {
  const mistakes = new Set<string>();
  const tajweed = new Set<string>();
  if (notes.size === 0) return { mistakes, tajweed };
  for (const { sura, aya, words = [] } of verses) {
    // "end" is a recitable word in the app's inverted charType model.
    words
      .filter((w) => w.charType === "end")
      .forEach((w, i) => {
        const reason = notes.get(`${sura}:${aya}:${i}`);
        if (!reason) return;
        (reason === "vowel" ? mistakes : tajweed).add(`${sura}:${aya}:${w.position}`);
      });
  }
  return { mistakes, tajweed };
}
