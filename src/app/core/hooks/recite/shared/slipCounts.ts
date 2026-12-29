/**
 * SLIP COUNTS — how many words were said wrong, and how many without their
 * harakah or tajweed. The same slips the review lists, one per word.
 */

import type { Marks } from "../../../services/quran/recite-aligner.service";
import { isTajweed, type SlipKind, type TajweedNotes } from "./tajweedNotes";
import { buildReview } from "./reciteReview";

export interface SlipCounts {
  mistakes: number;
  tajweed: number;
}

export function countKinds(slips: { kind: SlipKind }[]): SlipCounts {
  const tajweed = slips.filter(({ kind }) => isTajweed(kind)).length;
  return { mistakes: slips.length - tajweed, tajweed };
}

export const countSlips = (marks: Marks, notes: TajweedNotes): SlipCounts =>
  countKinds(buildReview(marks, notes));
