/**
 * Maps the word positions an on-device engine reports onto the words of the
 * bundled Tanzil corpus (`public/data/quran-text.json`, split on whitespace).
 *
 * Tilawa numbers words from 1; Tasmee from 0 and joins two corpus words into
 * one in four ayahs (see TASMEE_JOINS).
 */

/** Sent to the aligner for a graded-wrong word. It matches no verse word. */
export const MISMATCH_WORD = "ظظظظظ";

type OnDeviceEngine = "tasmee" | "tilawa";

const BASMALA_WORDS = 4;
const BASMALA_FIRST_WORDS = ["بِسْمِ", "بِّسْمِ"];

/** Corpus 0-based index of the first of the two words Tasmee joins, by ayah. */
const TASMEE_JOINS: Record<string, number> = {
  "2:181": 2,
  "8:6": 3,
  "13:37": 7,
  "37:130": 2,
};

/** The corpus prefixes the basmala to ayah 1 of every surah except 1 and 9. */
export function stripCorpusBasmala(
  sura: number,
  aya: number,
  words: string[],
): string[] {
  if (aya !== 1 || sura === 1 || sura === 9) return words;
  if (words.length <= BASMALA_WORDS) return words;
  if (!BASMALA_FIRST_WORDS.includes(words[0])) return words;
  return words.slice(BASMALA_WORDS);
}

const joinAt = (surah: number, ayah: number): number | undefined =>
  TASMEE_JOINS[`${surah}:${ayah}`];

/** The corpus words for an engine word: one, two for a Tasmee join, or none. */
export function corpusWordsFor(
  engine: OnDeviceEngine,
  ref: { surah: number; ayah: number; word: number },
  ayahWords: string[],
): string[] {
  const e = engine === "tilawa" ? ref.word - 1 : ref.word;
  if (!Number.isInteger(e) || e < 0) return [];
  if (engine === "tilawa") {
    return e < ayahWords.length ? [ayahWords[e]] : [];
  }
  const join = joinAt(ref.surah, ref.ayah);
  if (join === undefined || e < join) {
    return e < ayahWords.length ? [ayahWords[e]] : [];
  }
  if (e === join) {
    return join + 1 < ayahWords.length
      ? [ayahWords[join], ayahWords[join + 1]]
      : [];
  }
  return e + 1 < ayahWords.length ? [ayahWords[e + 1]] : [];
}

/** The corpus 0-based index of the first corpus word an engine word covers. */
export function corpusStartIndex(
  engine: OnDeviceEngine,
  ref: { surah: number; ayah: number; word: number },
): number {
  if (engine === "tilawa") return ref.word - 1;
  const join = joinAt(ref.surah, ref.ayah);
  return join !== undefined && ref.word > join ? ref.word + 1 : ref.word;
}

/** The engine's word number for a corpus 0-based index (used for the hint). */
export function corpusIndexToEngine(
  engine: OnDeviceEngine,
  surah: number,
  ayah: number,
  corpusIndex0: number,
): number {
  if (engine === "tilawa") return corpusIndex0 + 1;
  const join = joinAt(surah, ayah);
  return join !== undefined && corpusIndex0 > join
    ? corpusIndex0 - 1
    : corpusIndex0;
}
