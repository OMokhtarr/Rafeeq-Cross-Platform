import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import type { ReviewItem } from "../../../../core/hooks/recite/shared/reciteReview";
import type { FinishedRecitation } from "../../../../core/hooks/useReciteMode";
import { closeTopOverlay, hasOpenOverlay } from "../../../../core/utils/overlay-registry";
import { useReciteReview } from "../useReciteReview";

const mockPlayer = {
  playing: false, timeMs: 0, ayah: null, missing: false,
  play: jest.fn(), seek: jest.fn(), stop: jest.fn(),
};
jest.mock("../useRecitationPlayer", () => ({ useRecitationPlayer: () => mockPlayer }));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const finished = (over: Partial<FinishedRecitation> = {}): FinishedRecitation => ({
  slipsOnly: false,
  sound: { id: "a", durationMs: 9000 },
  spans: [{ sura: 3, aya: 23, startMs: 0, endMs: 9000 }],
  quiet: false,
  ...over,
});
const reciter = { hear: jest.fn(), stop: jest.fn() };
const dismiss = jest.fn();
const NONE: ReviewItem[] = [];

let review: ReturnType<typeof useReciteReview>;
const Harness: React.FC<{ finished: FinishedRecitation | null }> = ({ finished }) => {
  review = useReciteReview({ finished, items: NONE, reciter, dismiss });
  return null;
};
let root: Root;
const render = (f: FinishedRecitation | null) =>
  act(async () => root.render(<Harness finished={f} />));
beforeEach(() => {
  jest.clearAllMocks();
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

it("opens by itself when a session ends, and stays open as its sound arrives", async () => {
  await render(null);
  expect([review.open, review.waiting]).toEqual([false, false]);
  await render(finished({ sound: "preparing" }));
  expect(review.open).toBe(true);
  const { recordedAt } = review.session!;
  await render(finished());
  expect(review.open).toBe(true);
  expect(review.session).toMatchObject({ id: "a", recordedAt });
});

it("a quiet end waits on the page, and opens when asked", async () => {
  await render(finished({ quiet: true }));
  expect([review.open, review.waiting]).toEqual([false, true]);
  act(() => review.reopen());
  expect([review.open, review.waiting]).toEqual([true, false]);
});

it("going back leaves it waiting, with its sound stopped", async () => {
  await render(finished());
  act(() => review.close());
  expect([review.open, review.waiting]).toEqual([false, true]);
  expect(mockPlayer.stop).toHaveBeenCalled();
  expect(reciter.stop).toHaveBeenCalled();
  expect(dismiss).not.toHaveBeenCalled();
});

it("the phone's Back closes the review, not the page", async () => {
  await render(finished());
  expect(hasOpenOverlay()).toBe(true);
  act(() => void closeTopOverlay());
  expect(review.open).toBe(false);
  expect(hasOpenOverlay()).toBe(false);
});

it("a new recording closes it", async () => {
  await render(finished());
  await render(null);
  expect([review.open, review.session]).toEqual([false, null]);
  expect(mockPlayer.stop).toHaveBeenCalled();
});

it("only one sound plays", async () => {
  await render(finished());
  act(() => review.player.play({ from: 0, to: 10 }));
  expect(reciter.stop).toHaveBeenCalledTimes(1);
  expect(mockPlayer.play).toHaveBeenCalledWith({ from: 0, to: 10 });
  mockPlayer.stop.mockClear();
  act(() => review.hearReciter(3, 23));
  expect(mockPlayer.stop).toHaveBeenCalledTimes(1);
  expect(reciter.hear).toHaveBeenCalledWith(3, 23);
});
