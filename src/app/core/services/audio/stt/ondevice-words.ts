/**
 * Maps the word positions an on-device engine reports onto the words of the
 * bundled Tanzil corpus (`public/data/quran-text.json`, split on whitespace).
 *
 * Tilawa numbers words from 1. Tasmee numbers them from 0 and joins two corpus
 * words into one in four ayahs (see TASMEE_JOINS). TajweedFormer's words are
 * numbered by our own tracker, from 0 like the corpus.
 */

/** Sent to the aligner for a graded-wrong word. It matches no verse word. */
export const MISMATCH_WORD = "ظظظظظ";

type OnDeviceEngine = "tasmee" | "tilawa" | "tajweedformer";

const BASMALA_WORDS = 4;

/** Corpus 0-based index of the first of the two words Tasmee joins, by ayah. */
const TASMEE_JOINS: Record<string, number> = {
  "2:181": 2,
  "8:6": 3,
  "13:37": 7,
  "37:130": 2,
};

/** Compared by letters: 95:1 and 97:1 spell it with a shadda. */
const isBism = (word: string) =>
  word.replace(/[^\u0621-\u064a]/g, "") === "بسم";

/** The corpus prefixes the basmala to ayah 1 of every surah except 1 and 9. */
export function stripCorpusBasmala(
  sura: number,
  aya: number,
  words: string[],
): string[] {
  if (aya !== 1 || sura === 1 || sura === 9) return words;
  if (words.length <= BASMALA_WORDS) return words;
  if (!isBism(words[0])) return words;
  return words.slice(BASMALA_WORDS);
}

const joinAt = (
  engine: OnDeviceEngine,
  surah: number,
  ayah: number,
): number | undefined =>
  engine === "tasmee" ? TASMEE_JOINS[`${surah}:${ayah}`] : undefined;

/** The corpus words for an engine word: one, two for a Tasmee join, or none. */
export function corpusWordsFor(
  engine: OnDeviceEngine,
  ref: { surah: number; ayah: number; word: number },
  ayahWords: string[],
): string[] {
  const e = engine === "tilawa" ? ref.word - 1 : ref.word;
  if (!Number.isInteger(e) || e < 0) return [];
  const join = joinAt(engine, ref.surah, ref.ayah);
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
  const join = joinAt(engine, ref.surah, ref.ayah);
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
  const join = joinAt(engine, surah, ayah);
  return join !== undefined && corpusIndex0 > join
    ? corpusIndex0 - 1
    : corpusIndex0;
}
