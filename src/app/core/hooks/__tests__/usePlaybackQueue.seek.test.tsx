import React from "react";
import { createRoot, Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { usePlaybackQueue } from "../usePlaybackQueue";
import * as nativeOut from "../../services/audio/native-audio-output";

// Seeking on the range bar (the phone media card, the car): the verse that holds the position plays
// from that exact point, not from its start.
let mockDurations = { perVerseSec: [4, 10, 6], totalSec: 20 };
jest.mock("../../services/audio/native-audio-output", () => ({
  isNativeOutput: () => true,
  nativePlayVerse: jest.fn(() => Promise.resolve()),
  nativeBismillahIntro: jest.fn(),
  nativePause: jest.fn(),
  nativeStop: jest.fn(),
  nativeResume: jest.fn(),
  nativeSeek: jest.fn(),
  nativeSetSpeed: jest.fn(),
  nativeSetVerseGap: jest.fn(),
  nativeGetState: jest.fn(),
  pushNativeQueue: jest.fn(() => Promise.resolve()),
  pushVerseDurations: jest.fn(),
}));
jest.mock("../../services/audio/audio-cache.service", () => ({
  getCachedOrDownload: () => Promise.resolve(""),
  downloadAndCache: () => Promise.resolve(),
  hasCached: () => Promise.resolve(true),
}));
jest.mock("../../services/audio/audio-duration.service", () => ({
  getRangeDurations: () => Promise.resolve(mockDurations),
}));
jest.mock("../../services/data/metadata.service", () => ({ getSurahNameArabic: () => "", getSurahNameIn: () => "" }));
jest.mock("../../services/storage/recitation-history.service", () => ({
  recordRecitationSession: () => {},
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mocked = nativeOut as jest.Mocked<typeof nativeOut>;
const RANGE = [3, 4, 5].map((aya) => ({ sura: 2, aya }));

type Queue = ReturnType<typeof usePlaybackQueue>;
let queue: Queue;
let root: Root;

beforeEach(() => {
  mockDurations = { perVerseSec: [4, 10, 6], totalSec: 20 };
  // CRA resets mock implementations before every test.
  mocked.pushNativeQueue.mockResolvedValue(undefined);
  mocked.nativePlayVerse.mockResolvedValue(undefined);
  const Harness = () => {
    queue = usePlaybackQueue({ reciter: "9" });
    return null;
  };
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness />));
});
afterEach(() => act(() => root.unmount()));

const played = () => mocked.nativePlayVerse.mock.calls.map((c) => c[3]);

it("starts another verse at the sought point, and the bar with it", async () => {
  await act(() => queue.start(RANGE));
  let moved: boolean | undefined;
  await act(async () => {
    moved = queue.seekToMs(9_000);
  });
  expect(moved).toBe(true);
  expect(played()).toEqual([0, 1]);
  expect(mocked.nativeSeek.mock.calls).toEqual([[5_000]]);
  expect(queue.state.positionMs).toBe(9_000);
});

it("moves within the verse that is playing without loading it again", async () => {
  await act(() => queue.start(RANGE));
  await act(async () => void queue.seekToMs(3_000));
  expect(played()).toEqual([0]);
  expect(mocked.nativeSeek).toHaveBeenLastCalledWith(3_000);
});

it("drops the offset of a seek that a later one overtook while its verse downloaded", async () => {
  await act(() => queue.start(RANGE));
  let finishFirst: (r: "superseded") => void = () => {};
  mocked.nativePlayVerse.mockReturnValueOnce(
    new Promise<"superseded">((r) => (finishFirst = r)) as ReturnType<typeof nativeOut.nativePlayVerse>,
  );
  await act(async () => void queue.seekToMs(13_000));
  await act(async () => void queue.seekToMs(16_000));
  await act(async () => finishFirst("superseded"));
  expect(played()).toEqual([0, 1, 2]);
  expect(mocked.nativeSeek.mock.calls).toEqual([[2_000]]);
});

it("does not jump to the last verse when the lengths are unknown", async () => {
  mockDurations = { perVerseSec: [0, 0, 0], totalSec: 0 };
  await act(() => queue.start(RANGE));
  let moved: boolean | undefined;
  await act(async () => {
    moved = queue.seekToMs(9_000);
  });
  expect(moved).toBe(false);
  expect(played()).toEqual([0]);
});
