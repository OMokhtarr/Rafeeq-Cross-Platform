import React from "react";
import { createRoot, Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { usePlaybackQueue } from "../usePlaybackQueue";
import * as nativeOut from "../../services/audio/native-audio-output";

// A seek from the car while the phone is locked is resolved natively (the WebView is frozen), so
// native needs the same verse durations the brain draws its bar from, as soon as they resolve.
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
  getRangeDurations: () => Promise.resolve({ perVerseSec: [4, 10, 6], totalSec: 20 }),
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

it("hands native the durations of a started range", async () => {
  await act(() => queue.start(RANGE));
  expect(mocked.pushVerseDurations).toHaveBeenCalledWith("9", RANGE, [4, 10, 6]);
});

it("hands native the durations of a range adopted mid-way", async () => {
  await act(() => queue.startAt(RANGE, 1));
  await act(async () => {});
  expect(mocked.pushVerseDurations).toHaveBeenCalledWith("9", RANGE, [4, 10, 6]);
});
