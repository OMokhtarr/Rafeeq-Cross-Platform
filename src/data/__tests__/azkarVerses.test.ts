/**
 * Qur'an passages in the azkar come from AZKAR_PASSAGES, which
 * scripts/generate-azkar-verses.mjs copies out of Tanzil for exactly the refs
 * azkarData.ts uses. These pin the two together, so a new ref fails here until
 * the script is re-run, and check the text against the Feelings page's copy of
 * the same Tanzil text.
 */
import { readFileSync } from "fs";
import { resolve } from "path";
import azkarData from "../azkarData";
import { AZKAR_PASSAGES } from "../azkarVerses.generated";
import { FEELING_VERSES } from "../feelingsVerses.generated";

const allAzkar = azkarData.flatMap((c) => c.azkar);
const textOf = (id: string) => allAzkar.filter((z) => z.id === id).map((z) => z.text);

describe("azkar Qur'an passages", () => {
  it("has a passage generated for exactly the refs azkarData uses (re-run scripts/generate-azkar-verses.mjs)", () => {
    const source = readFileSync(resolve(__dirname, "../azkarData.ts"), "utf8");
    const used = new Set([...source.matchAll(/AZKAR_PASSAGES\["([^"]+)"\]/g)].map((m) => m[1]));
    expect(Object.keys(AZKAR_PASSAGES).sort()).toEqual([...used].sort());
  });

  it("keeps Tanzil's copyright notice in the generated file, as its licence requires", () => {
    const generated = readFileSync(resolve(__dirname, "../azkarVerses.generated.ts"), "utf8");
    expect(generated).toContain("PLEASE DO NOT REMOVE OR CHANGE THIS COPYRIGHT BLOCK");
    expect(generated).toContain("Tanzil Quran Text (Uthmani");
  });

  it("copies the same Tanzil text the Feelings page ships", () => {
    expect(AZKAR_PASSAGES["2:285-286"]).toContain(`${FEELING_VERSES["2:286"].text} (٢٨٦)`);
  });

  it("recites Ayat al-Kursi, the last two ayahs of al-Baqarah, the end of Aal Imran and the short surahs in full", () => {
    const kursi = ["me-12", "sl-11", "ap-8"].flatMap(textOf);
    expect(kursi).toHaveLength(4);
    kursi.forEach((text) => expect(text).toBe(AZKAR_PASSAGES["2:255"]));

    // Al-Ikhlas, Al-Falaq and An-Nas each get a card of their own.
    ["me-13", "sl-12", "ap-13"].forEach((id) => {
      const count = id === "me-13" ? 2 : 1; // me-13 is in both morning and evening
      expect(textOf(id)).toEqual(Array(count).fill(AZKAR_PASSAGES["112"]));
      expect(textOf(`${id}-falaq`)).toEqual(Array(count).fill(AZKAR_PASSAGES["113"]));
      expect(textOf(`${id}-nas`)).toEqual(Array(count).fill(AZKAR_PASSAGES["114"]));
    });

    ["eo-3", "sl-13"].flatMap(textOf).forEach((text) => expect(text).toBe(AZKAR_PASSAGES["2:285-286"]));
    expect(textOf("sl-18")).toEqual([AZKAR_PASSAGES["109"]]);
    expect(textOf("nw-5")).toEqual([AZKAR_PASSAGES["3:190-200"]]);
  });

  it("puts the basmala on its own line before a whole surah", () => {
    const surahs = ["109", "112", "113", "114"].map((ref) => AZKAR_PASSAGES[ref].split("\n"));
    const basmala = surahs[0][0];
    surahs.forEach(([first, ayat, ...rest]) => {
      expect(first).toBe(basmala);
      expect(rest).toEqual([]);
      expect(ayat.startsWith(basmala)).toBe(false);
      expect(ayat).toMatch(/^[^()]+ \(١\) /);
    });
    expect(basmala).not.toMatch(/[()]/);
  });

  it("leaves no zikr cut short with an ellipsis", () => {
    allAzkar.forEach((z) => expect(z.text).not.toMatch(/\.\.\.|…/));
  });
});
