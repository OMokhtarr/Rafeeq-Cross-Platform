import type { ReviewItem } from "../../../../core/hooks/recite/shared/reciteReview";
import type { FinishedRecitation } from "../../../../core/hooks/useReciteMode";
import { fromFinished, fromSaved, toSaved } from "../reviewSession";

const slip = (key: string, kind: ReviewItem["kind"]): ReviewItem => {
  const [sura, aya, wordIndex] = key.split(":").map(Number);
  return { key, sura, aya, wordIndex, kind };
};
const finished = (over: Partial<FinishedRecitation> = {}): FinishedRecitation => ({
  slipsOnly: false,
  sound: { id: "a", durationMs: 9000 },
  spans: [
    { sura: 3, aya: 23, startMs: 0, endMs: 4000 },
    { sura: 3, aya: 24, startMs: 4000, endMs: 9000 },
  ],
  quiet: false,
  ...over,
});
const AT = "2026-12-29T10:00:00.000Z";

it("a saved session opens as it was", () => {
  const session = fromFinished(finished(), [slip("3:23:4", "wrong"), slip("3:24:2", "madd")], AT)!;
  expect(session).toMatchObject({
    id: "a",
    saved: false,
    sound: "ready",
    durationMs: 9000,
    from: { sura: 3, aya: 23 },
    to: { sura: 3, aya: 24 },
  });
  const again = fromSaved(JSON.parse(JSON.stringify(toSaved(session))));
  expect(again).toEqual({ ...session, saved: true });
});

it("runs from the first ayah to the last, across surahs and with slips outside the sound", () => {
  const session = fromFinished(
    finished({
      spans: [
        { sura: 112, aya: 4, startMs: 0, endMs: 1 },
        { sura: 113, aya: 1, startMs: 1, endMs: 2 },
      ],
    }),
    [slip("112:3:0", "missed"), slip("113:2:1", "missed")],
    AT,
  )!;
  expect([session.from, session.to]).toEqual([
    { sura: 112, aya: 3 },
    { sura: 113, aya: 2 },
  ]);
});

it("knows the state of the sound", () => {
  const sound = (s: FinishedRecitation["sound"]) => fromFinished(finished({ sound: s }), [], AT)!;
  expect(sound("preparing")).toMatchObject({ sound: "preparing", id: null, durationMs: 0 });
  expect(sound(null)).toMatchObject({ sound: "none", id: null });
  expect(
    fromFinished(finished({ sound: null, slipsOnly: true }), [slip("3:23:4", "wrong")], AT),
  ).toMatchObject({ sound: "unsupported", id: null });
});

it("is nothing without an ayah or a slip", () => {
  expect(fromFinished(finished({ spans: [] }), [], AT)).toBeNull();
  expect(fromFinished(finished({ spans: [] }), [slip("3:23:4", "wrong")], AT)).not.toBeNull();
});

it("a session without a recording cannot be saved", () => {
  expect(() => toSaved(fromFinished(finished({ sound: null }), [], AT)!)).toThrow();
});
