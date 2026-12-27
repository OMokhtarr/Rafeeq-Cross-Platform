import type { Marks } from "../../../../services/quran/recite-aligner.service";
import { getCorpusAyahWords } from "../../../../services/data/quran.service";
import { buildReview, reviewWord, type ReviewItem } from "../reciteReview";

jest.mock("../../../../services/data/quran.service", () => ({ getCorpusAyahWords: jest.fn() }));
const corpus = getCorpusAyahWords as jest.Mock;

const missed = { kind: "missed", position: 1 } as const;
const item = (sura: number, aya: number, wordIndex: number): ReviewItem => ({
  key: `${sura}:${aya}:${wordIndex}`, sura, aya, wordIndex, kind: "madd",
});

it("sorts by surah, ayah and word as numbers", () => {
  const marks: Marks = new Map([["2:10:1", missed], ["10:1:0", missed]]);
  const review = buildReview(marks, new Map([["2:9:11", "madd"], ["2:9:3", "vowel"]]));
  expect(review.map((i) => i.key)).toEqual(["2:9:3", "2:9:11", "2:10:1", "10:1:0"]);
  expect(review[0]).toEqual({ key: "2:9:3", sura: 2, aya: 9, wordIndex: 3, kind: "vowel" });
});

it("lists a word once, as its mark", () => {
  const review = buildReview(new Map([["2:9:3", missed]]), new Map([["2:9:3", "ghunnah"]]));
  expect(review.map((i) => i.kind)).toEqual(["missed"]);
});

it("names a word after a joined pair", async () => {
  corpus.mockResolvedValue(Array.from({ length: 14 }, (_, i) => `w${i}`));
  expect(await reviewWord(item(2, 181, 5))).toBe("w6");
  expect(await reviewWord(item(2, 181, 2))).toBe("w2 w3");
  expect(await reviewWord(item(2, 9, 5))).toBe("w5");
});

it("gives nothing when the text cannot be read", async () => {
  corpus.mockRejectedValue(new Error("no"));
  expect(await reviewWord(item(2, 9, 5))).toBe("");
});
