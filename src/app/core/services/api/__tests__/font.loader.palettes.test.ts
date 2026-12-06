import {
  fontFamilyForPage,
  injectPalettesForPage,
  setMonoPaletteColor,
} from "../font.loader";

// V4 fonts carry 16 palette slots. A word's ink can sit in 0–9 and 13–15
// (page 32's وَٱلنَّسْلَ draws its body with slot 13; waqf marks use 14, silent
// letters 15). Slots 10–12 are only the verse-end frame.
const INK_SLOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 14, 15];

/** The body of one `@font-palette-values` rule, by name. */
function rule(styleId: string, name: string): string {
  const css = document.getElementById(styleId)!.textContent!;
  const m = css.match(new RegExp(`@font-palette-values ${name} \\{([^}]*)\\}`));
  if (!m) throw new Error(`no rule ${name}`);
  return m[1];
}

/** Slot → colour map of a rule's `override-colors`. */
function overrides(body: string): Map<number, string> {
  const list = body.match(/override-colors: ([^;]*);/)![1];
  return new Map(
    list.split(",").map((pair) => {
      const [slot, color] = pair.trim().split(" ");
      return [Number(slot), color];
    }),
  );
}

beforeAll(() => injectPalettesForPage(32, fontFamilyForPage(32)));

describe("mono palette (tajweed off)", () => {
  it("paints every ink slot in the night text colour on the dark base palette", () => {
    setMonoPaletteColor("#ffffff", 1);

    const body = rule("qpc-v4-mono-palettes", "--tw-P032-mono");
    expect(body).toContain("base-palette: 1;");
    const map = overrides(body);
    for (const slot of INK_SLOTS) expect(map.get(slot)).toBe("#ffffff");
    // The verse-end frame keeps the theme's own colours so its digits stay
    // readable against the fill.
    for (const slot of [10, 11, 12]) expect(map.has(slot)).toBe(false);
  });

  it("uses the light base palette by day", () => {
    setMonoPaletteColor("#000000", 0);

    const body = rule("qpc-v4-mono-palettes", "--tw-P032-mono");
    expect(body).toContain("base-palette: 0;");
    expect(overrides(body).get(13)).toBe("#000000");
  });
});

describe("glow palettes", () => {
  it("turns every ink slot green, on the theme's base palette", () => {
    const light = rule("qpc-v4-palettes", "--tw-P032-glow-light");
    const dark = rule("qpc-v4-palettes", "--tw-P032-glow-dark");

    expect(light).toContain("base-palette: 0;");
    expect(dark).toContain("base-palette: 1;");
    for (const slot of INK_SLOTS) {
      expect(overrides(light).get(slot)).toBe("#00a33d");
      expect(overrides(dark).get(slot)).toBe("#4cff9a");
    }
  });
});
