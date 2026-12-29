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
import type { ReviewItem } from "./reciteReview";

/** `sura:aya:wordIndex` → reason. The same keys as Marks. */
export type TajweedNotes = ReadonlyMap<string, TajweedReason>;

/** Everything a word can be shown for. */
export type SlipKind = MarkKind | TajweedReason;

/** How a word was said, a harakah included; not whether it was said. */
export const isTajweed = (kind: SlipKind): kind is TajweedReason =>
  kind !== "missed" && kind !== "wrong";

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

/** The notes to show: none on a word that is already red, and none at all with
 *  `tajweedOn` false. */
export function visibleNotes(
  notes: TajweedNotes,
  marks: Marks,
  tajweedOn: boolean,
): TajweedNotes {
  if (!tajweedOn) return new Map();
  return new Map(
    [...notes].filter(([key, reason]) => SHOWN_REASONS.has(reason) && !marks.has(key)),
  );
}

/** Calls `each` for every recitable word of `verses`, with its key by index, as in
 *  Marks and TajweedNotes, and its key by position, as in MushafPage. */
function eachWord(verses: Verse[], each: (indexKey: string, positionKey: string) => void): void {
  for (const { sura, aya, words = [] } of verses) {
    // "end" is a recitable word in the app's inverted charType model.
    words
      .filter((w) => w.charType === "end")
      .forEach((w, i) => each(`${sura}:${aya}:${i}`, `${sura}:${aya}:${w.position}`));
  }
}

/** Keys `sura:aya:position` for MushafPage, for the words of `verses`. */
export function notePositionKeys(notes: TajweedNotes, verses: Verse[]): Set<string> {
  const keys = new Set<string>();
  if (notes.size === 0) return keys;
  eachWord(verses, (indexKey, positionKey) => {
    if (notes.has(indexKey)) keys.add(positionKey);
  });
  return keys;
}

/** The slips of a review on the words of `verses`, and the way back from a word. */
export function slipPositionKeys(
  items: ReviewItem[],
  verses: Verse[],
): { mistakes: Set<string>; tajweed: Set<string>; itemAt: Map<string, ReviewItem> } {
  const mistakes = new Set<string>();
  const tajweed = new Set<string>();
  const itemAt = new Map<string, ReviewItem>();
  if (items.length === 0) return { mistakes, tajweed, itemAt };
  const byKey = new Map(items.map((item) => [item.key, item]));
  eachWord(verses, (indexKey, positionKey) => {
    const item = byKey.get(indexKey);
    if (!item) return;
    (isTajweed(item.kind) ? tajweed : mistakes).add(positionKey);
    itemAt.set(positionKey, item);
  });
  return { mistakes, tajweed, itemAt };
}
