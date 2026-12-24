import type { SttPlace } from "../../../../core/services/audio/stt/types";
import { createPlaceFinder } from "../voice-search-place";

const words = (surah: number, ayah: number, from: number, count: number, ok = true): SttPlace[] =>
  Array.from({ length: count }, (_, i) => ({ surah, ayah, word: from + i, ok }));

describe("createPlaceFinder", () => {
  it("answers with the verse of the first correct word", () => {
    const f = createPlaceFinder();
    expect(f.hear([...words(2, 255, 4, 1, false), ...words(2, 255, 5, 1)])).toEqual({ surah: 2, ayah: 255 });
  });

  it("does not answer on wrong words or an empty event", () => {
    const f = createPlaceFinder();
    expect(f.hear([])).toBeNull();
    expect(f.hear(words(2, 255, 0, 2, false))).toBeNull();
    expect(f.finish()).toBeNull();
  });

  it("holds the basmala and answers with the verse recited after it", () => {
    const f = createPlaceFinder();
    expect(f.hear(words(1, 1, 0, 4))).toBeNull();
    expect(f.hear(words(67, 1, 0, 1))).toEqual({ surah: 67, ayah: 1 });
  });

  it("answers 1:1 for a basmala alone when listening ends", () => {
    const f = createPlaceFinder();
    f.hear(words(1, 1, 0, 4));
    expect(f.finish()).toEqual({ surah: 1, ayah: 1 });
  });

  it("does not take 'alhamdu lillah' after the basmala for Al-Fatiha", () => {
    const f = createPlaceFinder();
    f.hear(words(1, 1, 0, 4));
    // Interims repeat the same words: they must not add up.
    expect(f.hear(words(1, 2, 0, 2))).toBeNull();
    expect(f.hear(words(1, 2, 0, 2))).toBeNull();
    expect(f.hear(words(18, 1, 2, 1))).toEqual({ surah: 18, ayah: 1 });
  });

  it("confirms Al-Fatiha on the third word of its second verse", () => {
    const f = createPlaceFinder();
    f.hear(words(1, 1, 0, 4));
    expect(f.hear(words(1, 2, 0, 3))).toEqual({ surah: 1, ayah: 1 });
  });

  it("never answers 16:98 for the isti'adhah alone", () => {
    const f = createPlaceFinder();
    expect(f.hear(words(16, 98, 4, 4))).toBeNull();
    expect(f.finish()).toBeNull();
  });

  it("goes from the isti'adhah to the basmala to the verse", () => {
    const f = createPlaceFinder();
    f.hear(words(16, 98, 4, 4));
    expect(f.hear(words(1, 1, 0, 4))).toBeNull();
    expect(f.hear(words(36, 2, 0, 2))).toEqual({ surah: 36, ayah: 2 });
  });

  it("answers 16:98 when it is recited from its start", () => {
    expect(createPlaceFinder().hear(words(16, 98, 0, 1))).toEqual({ surah: 16, ayah: 98 });
  });
});
