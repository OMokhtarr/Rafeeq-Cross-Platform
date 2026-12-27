/**
 * RECITE REVIEW — the slips of a finished recording, as a list.
 */

import { corpusWordsFor } from "../../../services/audio/stt/ondevice-words";
import { getCorpusAyahWords } from "../../../services/data/quran.service";
import type { Marks } from "../../../services/quran/recite-aligner.service";
import type { SlipKind, TajweedNotes } from "./tajweedNotes";

export interface ReviewItem {
  /** `sura:aya:wordIndex`, the marks' and notes' own key. */
  key: string;
  sura: number;
  aya: number;
  wordIndex: number;
  kind: SlipKind;
}

/** Every slip of the session in mushaf order, one per word. */
export function buildReview(marks: Marks, notes: TajweedNotes): ReviewItem[] {
  const kinds = new Map<string, SlipKind>(notes);
  marks.forEach((mark, key) => kinds.set(key, mark.kind));
  return [...kinds]
    .map(([key, kind]) => {
      const [sura, aya, wordIndex] = key.split(":").map(Number);
      return { key, sura, aya, wordIndex, kind };
    })
    .sort((a, b) => a.sura - b.sura || a.aya - b.aya || a.wordIndex - b.wordIndex);
}

/** The word as the bundled text writes it; "" when it cannot be read. */
export async function reviewWord({ sura, aya, wordIndex }: ReviewItem): Promise<string> {
  try {
    const words = await getCorpusAyahWords(sura, aya);
    // The page counts words as Tasmee does: four ayahs join two of the text's.
    return corpusWordsFor("tasmee", { surah: sura, ayah: aya, word: wordIndex }, words).join(" ");
  } catch {
    return "";
  }
}
