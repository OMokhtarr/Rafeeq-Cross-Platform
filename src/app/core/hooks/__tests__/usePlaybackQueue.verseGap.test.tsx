import React from "react";
import { createRoot, Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { usePlaybackQueue, verseGapMs, type UsePlaybackQueueOptions } from "../usePlaybackQueue";
import * as nativeOut from "../../services/audio/native-audio-output";

jest.mock("../../services/audio/native-audio-output", () => ({
  isNativeOutput: jest.fn(() => false),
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
// The url a verse plays from names the verse, so the test can read what is playing.
jest.mock("../../services/audio/audio-cache.service", () => ({
  getCachedOrDownload: (_r: string, sura: number, aya: number) => Promise.resolve(`${sura}:${aya}`),
  downloadAndCache: () => Promise.resolve(),
  hasCached: () => Promise.resolve(true),
}));
jest.mock("../../services/audio/audio-duration.service", () => ({
  getRangeDurations: () => Promise.resolve({ perVerseSec: [], totalSec: 0 }),
}));
jest.mock("../../services/data/metadata.service", () => ({ getSurahNameArabic: () => "", getSurahNameIn: () => "" }));
jest.mock("../../services/storage/recitation-history.service", () => ({
  recordRecitationSession: () => {},
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** A stand-in <audio>: ready at once, and every verse lasts VERSE_SEC. */
const VERSE_SEC = 4;
let el: FakeAudio;
class FakeAudio extends EventTarget {
  src = "";
  preload = "";
  playbackRate = 1;
  readyState = 4;
  duration = VERSE_SEC;
  currentTime = 0;
  played: string[] = [];
  constructor() {
    super();
    el = this;
  }
  play() {
    this.played.push(this.src);
    this.dispatchEvent(new Event("play"));
    return Promise.resolve();
  }
  pause() {}
  load() {}
  removeAttribute() {}
  /** The verse plays to its end, as the browser reports it. */
  finish() {
    this.dispatchEvent(new Event("pause"));
    this.dispatchEvent(new Event("ended"));
  }
}

const mocked = nativeOut as jest.Mocked<typeof nativeOut>;
const RANGE = [3, 4, 5].map((aya) => ({ sura: 2, aya }));

type Queue = ReturnType<typeof usePlaybackQueue>;
let queue: Queue;
let root: Root;
const mount = (opts: Partial<UsePlaybackQueueOptions>) => {
  const Harness = () => {
    queue = usePlaybackQueue({ reciter: "9", repeatRange: 1, ...opts });
    return null;
  };
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness />));
};
const flush = () => act(async () => {});
const wait = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });
const finishVerse = async () => {
  await act(async () => el.finish());
  await flush();
};

beforeEach(() => {
  mocked.isNativeOutput.mockReturnValue(false);
  (globalThis as unknown as { Audio: unknown }).Audio = FakeAudio;
  jest.useFakeTimers();
});
afterEach(() => {
  act(() => root.unmount());
  jest.useRealTimers();
});

const startRange = async () => {
  await act(async () => {
    const started = queue.start(RANGE);
    jest.advanceTimersByTime(0);
    await started;
  });
  await flush();
};

describe("in the browser player", () => {
  it("waits the chosen seconds after a verse before the next one", async () => {
    mount({ verseGap: 5 });
    await startRange();
    expect(el.played).toEqual(["2:3"]);
    await finishVerse();
    await wait(4999);
    expect(el.played).toEqual(["2:3"]);
    expect(queue.state.isPlaying).toBe(true);
    await wait(1);
    await flush();
    expect(el.played).toEqual(["2:3", "2:4"]);
  });

  it("goes straight on when there is no gap", async () => {
    mount({});
    await startRange();
    await finishVerse();
    expect(el.played).toEqual(["2:3", "2:4"]);
  });

  it("pauses after every repeat of a verse, not only the last", async () => {
    mount({ verseGap: 2, repeatVerse: 2 });
    await startRange();
    await finishVerse();
    await wait(2000);
    await flush();
    expect(el.played).toEqual(["2:3", "2:3"]);
    await finishVerse();
    await wait(1999);
    expect(el.played).toEqual(["2:3", "2:3"]);
    await wait(1);
    await flush();
    expect(el.played).toEqual(["2:3", "2:3", "2:4"]);
  });

  it("lasts as long as the verse took at the chosen speed for a verse-length gap", async () => {
    mount({ verseGap: "ayah", playbackRate: 2 });
    await startRange();
    await finishVerse();
    await wait((VERSE_SEC * 1000) / 2 - 1);
    expect(el.played).toEqual(["2:3"]);
    await wait(1);
    await flush();
    expect(el.played).toEqual(["2:3", "2:4"]);
  });

  it("holds the gap while paused, and resuming moves on to the next verse", async () => {
    mount({ verseGap: 5 });
    await startRange();
    await finishVerse();
    act(() => queue.pause());
    expect(queue.state.isPlaying).toBe(false);
    await wait(60_000);
    expect(el.played).toEqual(["2:3"]);
    await act(() => queue.resume());
    await flush();
    expect(el.played).toEqual(["2:3", "2:4"]);
  });

  it("drops the gap when the user skips ahead", async () => {
    mount({ verseGap: 5 });
    await startRange();
    await finishVerse();
    await act(async () => queue.next());
    await flush();
    expect(el.played).toEqual(["2:3", "2:4"]);
    await wait(5000);
    await flush();
    expect(el.played).toEqual(["2:3", "2:4"]);
  });

  it("starts nothing after a stop during the gap", async () => {
    mount({ verseGap: 5 });
    await startRange();
    await finishVerse();
    act(() => queue.stop());
    await wait(5000);
    await flush();
    expect(el.played).toEqual(["2:3"]);
  });
});

describe("on Android", () => {
  beforeEach(() => mocked.isNativeOutput.mockReturnValue(true));

  it("hands the gap to the native player, which holds it even with the screen locked", () => {
    mount({});
    act(() => queue.setVerseGap(5));
    act(() => queue.setVerseGap("ayah"));
    expect(mocked.nativeSetVerseGap.mock.calls).toEqual([[5], ["ayah"]]);
  });
});

describe("verseGapMs", () => {
  it("ignores the speed for a fixed gap", () => {
    expect(verseGapMs(5, 3, 2)).toBe(5000);
  });
  it("matches the verse's own playing time for a verse-length gap", () => {
    expect(verseGapMs("ayah", 6, 1.5)).toBe(4000);
  });
  it("is nothing when off, or when the verse length is unknown", () => {
    expect(verseGapMs(0, 6, 1)).toBe(0);
    expect(verseGapMs("ayah", NaN, 1)).toBe(0);
  });
});
