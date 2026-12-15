/**
 * The verse-of-the-day widget reads android/…/assets/daily_verses.json, which
 * scripts/generate-daily-verses.mjs builds from DAILY_VERSE_REFS. These pin
 * the two together, so an edit to the list fails here until the script is
 * re-run, and check the asset's text against the Feelings page's copy of the
 * same Tanzil text.
 */
import { readFileSync } from "fs";
import { resolve } from "path";
import { DAILY_VERSE_REFS } from "../dailyVerses";
import { FEELING_VERSES } from "../feelingsVerses.generated";
import { arabicIndic, expandVerseRef, parseVerseRef } from "../../app/features/feelings/feelingsContent";

interface AssetVerse {
  surah: number;
  from: number;
  to: number;
  text: string;
}

const asset: { notice: string[]; verses: AssetVerse[] } = JSON.parse(
  readFileSync(resolve(__dirname, "../../../android/app/src/main/assets/daily_verses.json"), "utf8"),
);

const refOf = (v: AssetVerse) => (v.to > v.from ? `${v.surah}:${v.from}-${v.to}` : `${v.surah}:${v.from}`);

describe("daily verses", () => {
  it("lists each ref once, and every ref parses", () => {
    expect(new Set(DAILY_VERSE_REFS).size).toBe(DAILY_VERSE_REFS.length);
    DAILY_VERSE_REFS.forEach((ref) => expect(() => parseVerseRef(ref)).not.toThrow());
  });

  it("never starts at ayah 1, which carries the basmala in Tanzil's text", () => {
    DAILY_VERSE_REFS.forEach((ref) => {
      const { surah, from } = parseVerseRef(ref);
      if (surah !== 1) expect(from).toBeGreaterThan(1);
    });
  });

  it("has an asset generated from exactly this list (re-run scripts/generate-daily-verses.mjs)", () => {
    expect(asset.verses.map(refOf).sort()).toEqual([...DAILY_VERSE_REFS].sort());
  });

  it("keeps Tanzil's notice with the text, as its licence requires", () => {
    expect(asset.notice.join("\n")).toContain("Tanzil Quran Text (Uthmani");
  });

  it("numbers each ayah of a range in Arabic-Indic digits", () => {
    asset.verses.forEach((v) => {
      for (let a = v.from; a <= v.to; a++) expect(v.text).toContain(`(${arabicIndic(a)})`);
    });
  });

  it("has the same text as the Feelings page for the verses both show", () => {
    let compared = 0;
    asset.verses.forEach((v) => {
      const keys = expandVerseRef(refOf(v));
      if (!keys.every((k) => FEELING_VERSES[k])) return;
      const expected = keys
        .map((k, i) => `${FEELING_VERSES[k].text} (${arabicIndic(v.from + i)})`)
        .join(" ");
      expect(v.text).toBe(expected);
      compared++;
    });
    expect(compared).toBeGreaterThan(30);
  });
});
