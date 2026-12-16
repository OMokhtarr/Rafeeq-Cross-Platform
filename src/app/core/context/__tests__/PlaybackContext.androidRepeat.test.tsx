import React from "react";
import { createRoot, Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { PlaybackProvider, usePlayback } from "../PlaybackContext";
import { DrivingMode, type CarActionEvent } from "../../services/native/driving-mode.plugin";

// "Repeat each verse" on Android with the phone locked: ExoPlayer's service goes on without the
// frozen brain, so each side must know how often the current verse has played when the other stops.
// The real provider and queue hook run here; only the bridge and the file/network layer are faked.
jest.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" },
  registerPlugin: () => ({}),
}));
jest.mock("@capacitor/app", () => ({
  App: { addListener: () => Promise.resolve({ remove: () => {} }) },
}));
jest.mock("../../services/native/driving-mode.plugin", () => ({
  DrivingMode: {
    addListener: jest.fn(),
    jsReady: jest.fn(),
    ackTrackEnded: jest.fn(),
    setContentTree: jest.fn(),
    updatePlaybackState: jest.fn(),
    loadNativeTrack: jest.fn(),
    setNativeQueue: jest.fn(),
    setVerseDurations: jest.fn(),
    nativePlay: jest.fn(),
    nativePause: jest.fn(),
    nativeStop: jest.fn(),
    nativeSeek: jest.fn(),
    nativeSetSpeed: jest.fn(),
    getNativeState: jest.fn(),
    playNativeIntro: jest.fn(),
  },
}));
jest.mock("../../services/audio/audio-cache.service", () => ({
  getCachedOrDownload: () => Promise.resolve(""),
  downloadAndCache: () => Promise.resolve(),
  hasCached: () => Promise.resolve(true),
  getNativeAudioUri: (reciter: string, sura: number, aya: number) =>
    Promise.resolve(`file:///${reciter}/${sura}-${aya}.mp3`),
}));
jest.mock("../../services/audio/audio-file-cache.service", () => ({
  getColdStartUri: () => Promise.resolve("https://cdn/verse.mp3"),
}));
jest.mock("../../services/audio/audio-duration.service", () => ({
  getRangeDurations: () => Promise.resolve({ perVerseSec: [10, 10, 10, 10], totalSec: 40 }),
}));
jest.mock("../../services/storage/recitation-history.service", () => ({
  recordRecitationSession: () => {},
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const bridge = DrivingMode as jest.Mocked<typeof DrivingMode>;
const RANGE = [142, 143, 144, 145].map((aya) => ({ sura: 2, aya }));

let playback: ReturnType<typeof usePlayback>;
const Capture = () => {
  playback = usePlayback();
  return null;
};

let root: Root;
let visibility: DocumentVisibilityState;
let listeners: Array<(event: CarActionEvent) => void>;

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

const fireCarAction = async (event: CarActionEvent) => {
  act(() => listeners.forEach((listener) => listener(event)));
  await settle();
};

const verseEnded = () => fireCarAction({ action: "nativeTrackEnded", sentAtMs: Date.now() });

const appBecomes = async (state: DocumentVisibilityState) => {
  visibility = state;
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await settle();
};

const playRange = async (repeatVerse: number | "loop") => {
  act(() => playback.setRepeatVerse(repeatVerse));
  await act(() => playback.start(RANGE));
  await settle();
};

/** [index, versePlay] of every verse handed to ExoPlayer. */
const loaded = () => bridge.loadNativeTrack.mock.calls.map(([track]) => [track.index, track.versePlay]);

beforeEach(async () => {
  // CRA's resetMocks wipes jest.fn implementations before every test.
  listeners = [];
  bridge.addListener.mockImplementation(async (_event, handler) => {
    listeners.push(handler);
    return { remove: () => {} };
  });
  bridge.ackTrackEnded.mockResolvedValue({ stale: false });
  for (const method of [
    "jsReady", "setContentTree", "updatePlaybackState", "loadNativeTrack", "setNativeQueue",
    "setVerseDurations", "nativePlay", "nativePause", "nativeStop", "nativeSeek",
    "nativeSetSpeed", "playNativeIntro",
  ] as const) {
    (bridge[method] as jest.Mock).mockResolvedValue(undefined);
  }
  bridge.getNativeState.mockResolvedValue({
    nativeDriving: false, coldIndex: -1, positionMs: 0, playing: true, resumable: true,
  });

  visibility = "visible";
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });

  root = createRoot(document.createElement("div"));
  act(() =>
    root.render(
      <PlaybackProvider>
        <Capture />
      </PlaybackProvider>,
    ),
  );
  await settle();
});

afterEach(() => {
  act(() => root.unmount());
  delete (document as unknown as Record<string, unknown>).visibilityState;
});

describe("while the app is awake", () => {
  it("tells native which play of the verse each load is", async () => {
    await playRange(2);
    await verseEnded();
    await verseEnded();
    expect(loaded()).toEqual([[0, 1], [0, 2], [1, 1]]);
  });

  it("starts counting again when the listener moves to another verse", async () => {
    await playRange(3);
    await verseEnded();
    await act(async () => playback.next());
    expect(loaded()).toEqual([[0, 1], [0, 2], [1, 1]]);
  });
});

describe("leaving the app", () => {
  it("tells native a repeat changed since it last heard", async () => {
    await playRange(1);
    act(() => playback.setRepeatVerse(3));
    bridge.updatePlaybackState.mockClear();
    await appBecomes("hidden");
    expect(bridge.updatePlaybackState).toHaveBeenCalledTimes(1);
    expect(bridge.updatePlaybackState).toHaveBeenCalledWith(
      expect.objectContaining({ verseKey: "2:142", repeatVerse: 3 }),
    );
  });

  it("names an endless repeat as -1", async () => {
    await playRange(1);
    act(() => playback.setRepeatVerse("loop"));
    await appBecomes("hidden");
    expect(bridge.updatePlaybackState).toHaveBeenLastCalledWith(
      expect.objectContaining({ repeatVerse: -1 }),
    );
  });

  it("stays quiet when no repeat changed, as native may have moved on from this brain's verse", async () => {
    await playRange(3);
    bridge.updatePlaybackState.mockClear();
    await appBecomes("hidden");
    expect(bridge.updatePlaybackState).not.toHaveBeenCalled();
  });
});

describe("coming back to the app", () => {
  it("goes on from the play native reached", async () => {
    await playRange(3);
    bridge.loadNativeTrack.mockClear();
    bridge.getNativeState.mockResolvedValue({
      nativeDriving: true, coldIndex: 2, versePlay: 2, positionMs: 4000, playing: true, resumable: true,
    });
    await appBecomes("visible");
    await verseEnded();
    await verseEnded();
    expect(loaded()).toEqual([[2, 2], [2, 3], [3, 1]]);
  });

  it("counts the play once when the unlock is announced twice", async () => {
    await playRange(3);
    bridge.loadNativeTrack.mockClear();
    bridge.getNativeState.mockResolvedValue({
      nativeDriving: true, coldIndex: 2, versePlay: 2, positionMs: 4000, playing: true, resumable: true,
    });
    // The WebView turning visible and Capacitor's resume both re-sync.
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await settle();
    await verseEnded();
    expect(loaded().slice(-1)).toEqual([[2, 3]]);
  });

  it("goes on counting in a reopened app", async () => {
    await fireCarAction({
      action: "adoptNative", verses: "2:142,2:143,2:144,2:145", aya: 1, positionMs: 0, playing: true,
      rangeRemainingPasses: 1, repeatVerse: 3, versePlay: 2,
    });
    await verseEnded();
    await verseEnded();
    expect(loaded()).toEqual([[1, 3], [2, 1]]);
  });

  it("keeps the repeat of a queue whose first verse never started", async () => {
    await fireCarAction({
      action: "adoptNative", verses: "2:142,2:143", aya: 0, started: false,
      rangeRemainingPasses: 1, repeatVerse: 2, versePlay: 1,
    });
    await verseEnded();
    expect(loaded()).toEqual([[0, 1], [0, 2]]);
  });
});
