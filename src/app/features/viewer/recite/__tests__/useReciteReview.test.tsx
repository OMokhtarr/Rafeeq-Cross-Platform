import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import type { ReviewItem } from "../../../../core/hooks/recite/shared/reciteReview";
import type { ReviewSession } from "../reviewSession";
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
const savedClosed = jest.fn();
const NONE: ReviewItem[] = [];

let review: ReturnType<typeof useReciteReview>;
interface Given {
  finished: FinishedRecitation | null;
  saved?: ReviewSession | null;
  onScreen?: boolean;
}
const Harness: React.FC<Given> = ({ finished, saved = null, onScreen = true }) => {
  review = useReciteReview({
    finished, saved, onScreen, items: NONE, reciter, dismiss, onSavedClosed: savedClosed,
  });
  return null;
};
let root: Root;
const render = (f: FinishedRecitation | null, more: Omit<Given, "finished"> = {}) =>
  act(async () => root.render(<Harness finished={f} {...more} />));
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
  act(() => review.player.play({ ayah: "3:23", from: 0, to: 10 }));
  expect(reciter.stop).toHaveBeenCalledTimes(1);
  expect(mockPlayer.play).toHaveBeenCalledWith({ ayah: "3:23", from: 0, to: 10 });
  mockPlayer.stop.mockClear();
  act(() => review.hearReciter(3, 23));
  expect(mockPlayer.stop).toHaveBeenCalledTimes(1);
  expect(reciter.hear).toHaveBeenCalledWith(3, 23);
});

it("asks about saving only when there is a new sound to save", async () => {
  await render(finished({ sound: "preparing" }));
  expect(review.asks).toBe(false);
  await render(finished());
  expect(review.asks).toBe(true);
  await render(finished({ sound: null }));
  expect(review.asks).toBe(false);
});

it("once answered, closing puts the session away", async () => {
  for (const answer of ["saved", "declined"] as const) {
    dismiss.mockClear();
    await render(null);
    await render(finished());
    act(() => review.setAnswer(answer));
    expect([review.open, review.answer]).toEqual([true, answer]);
    expect(dismiss).not.toHaveBeenCalled();
    act(() => review.close());
    expect(dismiss).toHaveBeenCalledTimes(1);
    // Back can come before the session is gone.
    expect(review.waiting).toBe(false);
    await act(async () => new Promise((resolve) => setTimeout(resolve, 2)));
  }
});

it("a saved session opens over the one that waits, and goes back to the list", async () => {
  const fresh = finished();
  await render(fresh);
  act(() => review.close());
  const saved = { ...review.session!, id: "old", saved: true };
  await render(fresh, { saved });
  expect([review.open, review.session?.id, review.asks, review.waiting]).toEqual([
    true, "old", false, false,
  ]);
  act(() => void closeTopOverlay());
  expect(savedClosed).toHaveBeenCalledTimes(1);
  expect(dismiss).not.toHaveBeenCalled();
  await render(fresh);
  expect([review.open, review.session?.id, review.waiting]).toEqual([false, "a", true]);
});

it("a save that ends after the review was closed still puts the session away", async () => {
  await render(finished());
  const { setAnswer } = review;
  act(() => review.close());
  expect(dismiss).not.toHaveBeenCalled();
  act(() => setAnswer("saved"));
  expect(dismiss).toHaveBeenCalledTimes(1);
  expect(review.waiting).toBe(false);
});

it("under another page it is silent, and Back is that page's", async () => {
  const fresh = finished();
  await render(fresh);
  mockPlayer.stop.mockClear();
  await render(fresh, { onScreen: false });
  expect(mockPlayer.stop).toHaveBeenCalled();
  expect(hasOpenOverlay()).toBe(false);
  await render(fresh);
  expect([review.open, hasOpenOverlay()]).toEqual([true, true]);
});
