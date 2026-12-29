import type { Marks } from "../../../../services/quran/recite-aligner.service";
import { countSlips } from "../slipCounts";
import type { TajweedNotes } from "../tajweedNotes";

it("counts each word once, a word with both as a mistake", () => {
  const marks: Marks = new Map([
    ["2:3:1", { kind: "missed", position: 2 }],
    ["2:3:2", { kind: "wrong", position: 3 }],
  ]);
  const notes: TajweedNotes = new Map([
    ["2:3:2", "madd"],
    ["2:3:4", "vowel"],
  ]);
  expect(countSlips(marks, notes)).toEqual({ mistakes: 2, tajweed: 1 });
});

it("is zero for a clean recitation", () => {
  expect(countSlips(new Map(), new Map())).toEqual({ mistakes: 0, tajweed: 0 });
});
