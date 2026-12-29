import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import type { ReviewItem } from "../../../../core/hooks/recite/shared/reciteReview";
import { closeTopOverlay, hasOpenOverlay } from "../../../../core/utils/overlay-registry";
import type { ReviewSession } from "../reviewSession";
import { useReviewMushaf } from "../useReviewMushaf";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const slip: ReviewItem = { key: "3:24:1", sura: 3, aya: 24, wordIndex: 1, kind: "wrong" };
const session: ReviewSession = {
  id: "a", saved: false, recordedAt: "x", durationMs: 1, sound: "ready",
  from: { sura: 3, aya: 23 }, to: { sura: 3, aya: 25 }, slips: [slip], spans: [],
};
const word = (position: number) => ({
  position, charType: "end" as const, text_uthmani: "", codeV2: "", lineNumber: 1, pageNumber: 53,
});
const verses = [
  { sura: 3, aya: 24, text: "", page: 53, suraNameAr: "", words: [word(1), word(2)] },
];
const goTo = jest.fn();

type Given = Omit<Parameters<typeof useReviewMushaf>[0], "goTo" | "verses">;
let view: ReturnType<typeof useReviewMushaf>;
const Harness: React.FC<Given> = (given) => {
  view = useReviewMushaf({ ...given, verses, goTo });
  return null;
};
let root: Root;
const render = (over: Partial<Given> = {}) =>
  act(async () =>
    root.render(<Harness session={session} open onScreen ayah={null} {...over} />),
  );
beforeEach(async () => {
  goTo.mockClear();
  root = createRoot(document.createElement("div"));
  await render();
});
afterEach(() => act(() => root.unmount()));

it("opens at the start of the session, or at the ayah being heard", async () => {
  expect(view.shown).toBe(false);
  act(() => view.show());
  expect([view.shown, view.picked]).toEqual([true, null]);
  expect(goTo).toHaveBeenLastCalledWith({ sura: 3, aya: 23 });
  act(() => view.back());
  await render({ ayah: "3:25" });
  act(() => view.show());
  expect(goTo).toHaveBeenLastCalledWith({ sura: 3, aya: 25 });
});

it("opens at a slip and outlines its word", () => {
  act(() => view.show(slip));
  expect(goTo).toHaveBeenCalledTimes(1);
  expect(goTo).toHaveBeenCalledWith(slip);
  expect([view.picked, view.outlined]).toEqual([slip, "3:24:2"]);
});

it("tapping the word again, or an empty place, lets go of it", () => {
  act(() => view.show());
  act(() => view.tap("3:24:2"));
  expect(view.picked).toBe(slip);
  act(() => view.tap("3:24:2"));
  expect([view.picked, view.outlined]).toEqual([null, undefined]);
  act(() => view.tap("3:24:2"));
  act(() => view.letGo());
  expect([view.shown, view.picked]).toEqual([true, null]);
});

it("turns the page with the sound, only while it is shown", async () => {
  await render({ ayah: "3:24" });
  expect(goTo).not.toHaveBeenCalled();
  act(() => view.show());
  goTo.mockClear();
  await render({ ayah: "3:30" });
  expect(goTo.mock.calls).toEqual([[{ sura: 3, aya: 30 }]]);
});

it("Back leads to the list, and a closed review opens with its list", async () => {
  act(() => view.show(slip));
  act(() => void closeTopOverlay());
  expect([view.shown, hasOpenOverlay()]).toEqual([false, false]);
  act(() => view.show(slip));
  await render({ open: false });
  await render();
  expect(view.shown).toBe(false);
});
