import type { Verse, VerseWord } from "../../../../../shared/models/verse.model";
import type { TajweedReason } from "../../../../services/audio/speech-to-text-stream.service";
import type { Marks } from "../../../../services/quran/recite-aligner.service";
import type { ReviewItem } from "../reciteReview";
import {
  applyChanges,
  isTajweed,
  notePositionKeys,
  slipPositionKeys,
  visibleNotes,
} from "../tajweedNotes";

const change = (word: number, reason: TajweedReason | null) => ({ surah: 2, ayah: 3, word, reason });

it("adds, replaces and clears notes", () => {
  const one = applyChanges(new Map(), [change(1, "madd"), change(2, null)]);
  expect([...one]).toEqual([["2:3:1", "madd"]]);
  expect([...applyChanges(one, [change(1, "vowel")])]).toEqual([["2:3:1", "vowel"]]);
  expect(applyChanges(one, [change(1, null)]).size).toBe(0);
  expect(applyChanges(one, [change(2, null)])).toBe(one);
});

it("a marked word hides its note", () => {
  const notes = applyChanges(new Map(), [change(1, "ghunnah"), change(2, "madd")]);
  const marks: Marks = new Map([["2:3:1", { kind: "missed", position: 2 }]]);
  expect([...visibleNotes(notes, marks, true).keys()]).toEqual(["2:3:2"]);
});

it("shows no notes, not even harakat, when tajweed notes are off", () => {
  const notes = applyChanges(new Map(), [change(1, "vowel"), change(2, "madd")]);
  expect([...visibleNotes(notes, new Map(), false)]).toEqual([]);
});

it("a wrong harakah is tajweed; a missed or wrong word is not", () => {
  expect((["vowel", "madd", "ghunnah", "qalqalah"] as const).every(isTajweed)).toBe(true);
  expect((["missed", "wrong"] as const).some(isTajweed)).toBe(false);
});

it("gives page keys by word position", () => {
  const word = (position: number, charType: VerseWord["charType"]): VerseWord => ({
    position, charType, text_uthmani: "", codeV2: "", lineNumber: 0, pageNumber: 2,
  });
  const verse: Verse = {
    sura: 2, aya: 3, text: "", page: 2, suraNameAr: "",
    // The ayah's number is a "word" in the app's inverted charType model.
    words: [word(1, "end"), word(2, "end"), word(3, "end"), word(4, "word")],
  };
  const notes = applyChanges(new Map(), [
    change(0, "vowel"),
    change(2, "madd"),
    change(3, "qalqalah"),
    { surah: 2, ayah: 4, word: 0, reason: "madd" },
  ]);
  expect(notePositionKeys(notes, [verse])).toEqual(new Set(["2:3:1", "2:3:3"]));
});

it("finds the words of a review on the page, and the way back", () => {
  // 2:181 as the page has it: 13 words with a pause sign counted among the
  // positions, so a word's index is not its position less one.
  const positions = [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
  const words: VerseWord[] = [
    ...positions.map((position) => ({ position, charType: "end" as const })),
    { position: 4, charType: "word" as const },
    { position: 15, charType: "word" as const },
  ]
    .sort((a, b) => a.position - b.position)
    .map((w) => ({ ...w, text_uthmani: "", codeV2: "", lineNumber: 1, pageNumber: 28 }));
  const verse: Verse = { sura: 2, aya: 181, text: "", page: 28, suraNameAr: "", words };
  const item = (aya: number, wordIndex: number, kind: ReviewItem["kind"]): ReviewItem => ({
    key: `2:${aya}:${wordIndex}`, sura: 2, aya, wordIndex, kind,
  });
  const slip = item(181, 4, "missed");
  const note = item(181, 0, "madd");
  const { mistakes, tajweed, itemAt } = slipPositionKeys([note, slip, item(300, 0, "wrong")], [verse]);
  expect([...mistakes]).toEqual(["2:181:6"]);
  expect([...tajweed]).toEqual(["2:181:1"]);
  expect([...itemAt]).toEqual([["2:181:1", note], ["2:181:6", slip]]);
});
