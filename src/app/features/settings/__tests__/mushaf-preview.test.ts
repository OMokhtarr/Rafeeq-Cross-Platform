import fs from "fs";
import path from "path";
import { mushafPreviewSrc } from "../mushaf-preview";
import type { MushafKind } from "../../../core/services/api/mushaf.config";

describe("mushafPreviewSrc", () => {
  it("names the file by layout, theme and tajweed", () => {
    expect(mushafPreviewSrc("madani_1405_tajweed", true, true)).toBe(
      "/images/mushaf-preview/1405-night-tajweed.webp",
    );
    expect(mushafPreviewSrc("qpc_v4_tajweed", false, false)).toBe(
      "/images/mushaf-preview/1421-day-plain.webp",
    );
  });

  it("every combination is a file the app ships", () => {
    const kinds: MushafKind[] = ["madani_1405_tajweed", "qpc_v4_tajweed"];
    for (const kind of kinds)
      for (const night of [true, false])
        for (const tajweed of [true, false]) {
          const src = mushafPreviewSrc(kind, night, tajweed);
          expect(fs.existsSync(path.join(process.cwd(), "public", src))).toBe(true);
        }
  });
});
