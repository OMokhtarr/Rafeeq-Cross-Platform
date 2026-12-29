import { createAyahTimeline, playRange } from "../ayahTimeline";

const p = (ayah: number, word: number) => ({ surah: 3, ayah, word, ok: true });
const span = (aya: number, startMs: number, endMs: number) => ({ sura: 3, aya, startMs, endMs });

it("starts an ayah where the one before ended", () => {
  const t = createAyahTimeline();
  t.add([p(23, 0), p(23, 1)], 2000, false);
  t.add([p(23, 0), p(23, 1), p(23, 2)], 3000, true);
  t.add([p(24, 0)], 5000, false);
  expect(t.spans(9000)).toEqual([span(23, 0, 3000), span(24, 3000, 9000)]);
});

it("an ayah said over several phrases is one span", () => {
  const t = createAyahTimeline();
  t.add([p(23, 0)], 1000, true);
  t.add([p(23, 1)], 4000, true);
  t.add([p(24, 0)], 6000, true);
  expect(t.spans(7000)[0]).toEqual(span(23, 0, 4000));
});

it("a word an interim drops and sends again changes nothing", () => {
  const t = createAyahTimeline();
  t.add([p(23, 0), p(23, 1)], 2000, false);
  t.add([p(23, 1)], 2500, false);
  t.add([p(23, 0), p(23, 1)], 3000, true);
  t.add([p(24, 0)], 4000, true);
  expect(t.spans(5000)).toEqual([span(23, 0, 2000), span(24, 2000, 5000)]);
});

it("a place the engine takes back leaves nothing behind", () => {
  const t = createAyahTimeline();
  t.add([p(23, 0)], 1000, false);
  t.add([p(23, 0), p(90, 5)], 1500, false);
  t.add([p(23, 0), p(23, 1)], 2000, true);
  expect(t.spans(3000)).toEqual([span(23, 0, 3000)]);
});

it("an ayah read again keeps its newest reading", () => {
  const t = createAyahTimeline();
  t.add([p(23, 0)], 3000, true);
  t.add([p(24, 0)], 8000, true);
  t.add([p(23, 0)], 12000, true);
  t.add([p(23, 1)], 13000, true);
  expect(t.spans(15000)).toEqual([span(23, 8000, 15000), span(24, 3000, 8000)]);
});

it("starting the same ayah over keeps the newest reading", () => {
  const t = createAyahTimeline();
  t.add([p(23, 0), p(23, 1)], 3000, true);
  t.add([p(23, 0), p(23, 1)], 7000, true);
  expect(t.spans(8000)).toEqual([span(23, 3000, 8000)]);
});

it("a jump leaves the skipped ayah without a span", () => {
  const t = createAyahTimeline();
  t.add([p(23, 0)], 3000, true);
  t.add([p(25, 0)], 8000, true);
  const spans = t.spans(9000);
  expect(playRange(spans, 3, 24, 9000)).toBeNull();
  // It starts no earlier than the last word before the jump, but for the margin.
  expect(playRange(spans, 3, 25, 9000)).toEqual({ ayah: "3:25", from: 2500, to: 9000 });
});

it("an ayah of which nothing was heard has no span", () => {
  const silent = (ayah: number, word: number) => ({ ...p(ayah, word), ok: false, silent: true });
  const t = createAyahTimeline();
  t.add([p(23, 0)], 3000, true);
  t.add([silent(24, 0), silent(24, 1), p(25, 0)], 6000, true);
  t.add([silent(26, 0), p(26, 1)], 9000, true);
  expect(t.spans(9500).map((s) => s.aya)).toEqual([23, 25, 26]);
  expect(t.spans(9500)[1]).toEqual(span(25, 3000, 6000));
});

it("has nothing to play past the end of the sound", () => {
  // A full disk: the phone counts on, and the file does not grow.
  expect(playRange([span(23, 9000, 12000)], 3, 23, 8000)).toBeNull();
});

it("adds the margins inside the recording", () => {
  expect(playRange([span(23, 0, 3000)], 3, 23, 3500)).toEqual({ ayah: "3:23", from: 0, to: 3500 });
  expect(playRange([span(23, 2000, 3000)], 3, 23, 9000)).toEqual({ ayah: "3:23", from: 1500, to: 4000 });
});

it("is empty before anything is placed", () => {
  const t = createAyahTimeline();
  t.add([], 1000, true);
  expect(t.spans(2000)).toEqual([]);
});
