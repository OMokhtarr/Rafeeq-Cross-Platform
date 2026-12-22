import { readFileSync } from "fs";
import type { Verse, VerseWord } from "../../../../shared/models/verse.model";
import {
  createReciteTracker,
  spokenWordsFrom,
} from "../../quran/recite-aligner.service";
import {
  MISMATCH_WORD,
  corpusIndexToEngine,
  corpusWordsFor,
  stripCorpusBasmala,
} from "../stt/ondevice-words";

const BASMALA = ["بِسْمِ", "ٱللَّهِ", "ٱلرَّحْمَٰنِ", "ٱلرَّحِيمِ"];
const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`);

describe("stripCorpusBasmala", () => {
  it("strips the basmala prefix", () => {
    expect(stripCorpusBasmala(2, 1, [...BASMALA, "الٓمٓ"])).toEqual(["الٓمٓ"]);
  });

  it("strips the shadda spelling in 97:1", () => {
    const w = ["بِّسْمِ", ...BASMALA.slice(1), ...words(5)];
    expect(stripCorpusBasmala(97, 1, w)).toEqual(words(5));
  });

  it("strips it from every surah of the bundled text", () => {
    // The first word of 95:1 and 97:1 orders its marks another way.
    const { verses } = JSON.parse(
      readFileSync("public/data/quran-text.json", "utf8"),
    ) as { verses: { sura: number; aya: number; text: string }[] };
    const stripped = verses.filter((v) => {
      const w = v.text.split(/\s+/).filter(Boolean);
      return stripCorpusBasmala(v.sura, v.aya, w).length === w.length - 4;
    });
    expect(stripped).toHaveLength(112);
  });

  it("leaves surah 1 and 9 alone", () => {
    const w = [...BASMALA, ...words(3)];
    expect(stripCorpusBasmala(1, 1, w)).toEqual(w);
    expect(stripCorpusBasmala(9, 1, w)).toEqual(w);
  });

  it("leaves later ayahs alone", () => {
    const w = [...BASMALA, ...words(3)];
    expect(stripCorpusBasmala(2, 2, w)).toEqual(w);
  });
});

describe("corpusWordsFor", () => {
  const fatiha2 = ["ٱلْحَمْدُ", "لِلَّهِ", "رَبِّ", "ٱلْعَٰلَمِينَ"];

  it("maps Tilawa 1-based refs", () => {
    expect(
      corpusWordsFor("tilawa", { surah: 1, ayah: 2, word: 1 }, fatiha2),
    ).toEqual(["ٱلْحَمْدُ"]);
  });

  it("maps Tasmee 0-based refs", () => {
    expect(
      corpusWordsFor("tasmee", { surah: 1, ayah: 2, word: 0 }, fatiha2),
    ).toEqual(["ٱلْحَمْدُ"]);
  });

  it("expands Tasmee's joined words", () => {
    const a181 = words(14);
    expect(
      corpusWordsFor("tasmee", { surah: 2, ayah: 181, word: 2 }, a181),
    ).toEqual(["w2", "w3"]);
    expect(
      corpusWordsFor("tasmee", { surah: 2, ayah: 181, word: 3 }, a181),
    ).toEqual(["w4"]);
    expect(
      corpusWordsFor("tasmee", { surah: 37, ayah: 130, word: 2 }, words(5)),
    ).toEqual(["w2", "w3"]);
  });

  it("does not expand Tilawa's words", () => {
    expect(
      corpusWordsFor("tilawa", { surah: 2, ayah: 181, word: 3 }, words(14)),
    ).toEqual(["w2"]);
  });

  it("returns nothing out of range", () => {
    expect(
      corpusWordsFor("tilawa", { surah: 1, ayah: 2, word: 5 }, fatiha2),
    ).toEqual([]);
    expect(
      corpusWordsFor("tilawa", { surah: 1, ayah: 2, word: 0 }, fatiha2),
    ).toEqual([]);
    expect(
      corpusWordsFor("tasmee", { surah: 1, ayah: 2, word: -1 }, fatiha2),
    ).toEqual([]);
    expect(
      corpusWordsFor("tasmee", { surah: 1, ayah: 2, word: 4 }, fatiha2),
    ).toEqual([]);
  });
});

describe("corpusIndexToEngine", () => {
  it("round-trips", () => {
    expect(corpusIndexToEngine("tasmee", 2, 181, 4)).toBe(3);
    expect(corpusIndexToEngine("tasmee", 2, 181, 1)).toBe(1);
    expect(corpusIndexToEngine("tilawa", 2, 181, 0)).toBe(1);
    expect(corpusIndexToEngine("tilawa", 2, 181, 4)).toBe(5);
  });
});

describe("MISMATCH_WORD", () => {
  it("never matches a verse word", () => {
    const texts = ["ٱلْحَمْدُ", "لِلَّهِ", "رَبِّ", "ٱلْعَـٰلَمِينَ"];
    const vWords: VerseWord[] = texts.map((text, i) => ({
      position: i + 1,
      charType: "end",
      text_uthmani: text,
      codeV2: "",
      lineNumber: 0,
      pageNumber: 0,
    }));
    vWords.push({
      position: 5,
      charType: "word",
      text_uthmani: "",
      codeV2: "",
      lineNumber: 0,
      pageNumber: 0,
    });
    const verse: Verse = {
      sura: 1,
      aya: 2,
      text: "",
      page: 0,
      suraNameAr: "",
      words: vWords,
    };
    const tracker = createReciteTracker({
      cursor: { sura: 1, aya: 2, wordIndex: 0 },
      marks: new Map(),
    });
    const spoken = ["ٱلْحَمْدُ", MISMATCH_WORD, "رَبِّ", "ٱلْعَـٰلَمِينَ"];
    tracker.onFinal(spokenWordsFrom(spoken.join(" ")), [verse]);
    const marks = tracker.committed().marks;
    expect(marks.get("1:2:1")?.kind).toBe("wrong");
    expect(marks.has("1:2:0")).toBe(false);
  });
});
