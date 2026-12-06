import { paletteNameForPage } from "../font.loader";

describe("glow palettes", () => {
  it("names the glow variants", () => {
    expect(paletteNameForPage(3, "glow-day")).toBe("--tw-P003-glow-light");
    expect(paletteNameForPage(3, "glow-night")).toBe("--tw-P003-glow-dark");
  });
});
