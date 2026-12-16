import React from "react";
import { createRoot, Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { PlaybackProvider, usePlayback } from "../PlaybackContext";
import { DrivingMode, type CarActionEvent } from "../../services/native/driving-mode.plugin";
import { getNativeAudioUri } from "../../services/audio/audio-cache.service";

// On iPhone the native player decides by itself whenever the app is off screen, so a brain that
// already has a queue must hand over on the way out and take the session back on return. The real
// provider and queue hook run here; only the bridge and the file/network layer are faked.
jest.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => "ios" },
  registerPlugin: () => ({}),
}));
jest.mock("@capacitor/app", () => ({
  App: { addListener: () => Promise.resolve({ remove: () => {} }) },
}));
jest.mock("../../services/native/driving-mode.plugin", () => ({
  DrivingMode: {
    addListener: jest.fn(),
    jsReady: jest.fn(),
    handOver: jest.fn(),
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
  getNativeAudioUri: jest.fn(),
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
const nativeUri = getNativeAudioUri as jest.MockedFunction<typeof getNativeAudioUri>;

const RANGE = [142, 143, 144, 145].map((aya) => ({ sura: 2, aya }));
const fileOf = (reciter: string, sura: number, aya: number) => `file:///${reciter}/${sura}-${aya}.mp3`;

let playback: ReturnType<typeof usePlayback>;
const Capture = () => {
  playback = usePlayback();
  return null;
};

let root: Root;
let visibility: DocumentVisibilityState;
let listeners: Array<(event: CarActionEvent) => void>;
let webSessionHandler: jest.Mock;

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

const fireCarAction = async (event: CarActionEvent) => {
  act(() => listeners.forEach((listener) => listener(event)));
  await settle();
};

const appBecomes = async (state: DocumentVisibilityState) => {
  visibility = state;
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await settle();
};

/** What native reports after playing on while the app was off screen. */
const takeBack = (overrides: Partial<CarActionEvent> = {}) =>
  fireCarAction({
    action: "adoptNative",
    replace: true,
    verses: "2:142,2:143,2:144,2:145",
    aya: 2,
    positionMs: 5000,
    playing: true,
    rangeRemainingPasses: -1,
    ...overrides,
  });

const verseEnded = () => fireCarAction({ action: "nativeTrackEnded", sentAtMs: Date.now() });

beforeEach(async () => {
  // CRA's resetMocks wipes jest.fn implementations before every test.
  listeners = [];
  bridge.addListener.mockImplementation(async (_event, handler) => {
    listeners.push(handler);
    return {
      remove: () => {
        listeners = listeners.filter((listener) => listener !== handler);
      },
    };
  });
  bridge.ackTrackEnded.mockResolvedValue({ stale: false });
  for (const method of [
    "jsReady", "handOver", "setContentTree", "updatePlaybackState", "loadNativeTrack",
    "setNativeQueue", "setVerseDurations", "nativePlay", "nativePause", "nativeStop",
    "nativeSeek", "nativeSetSpeed", "playNativeIntro",
  ] as const) {
    (bridge[method] as jest.Mock).mockResolvedValue(undefined);
  }
  nativeUri.mockImplementation(async (reciter, sura, aya) => fileOf(String(reciter), sura, aya));

  visibility = "visible";
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });
  webSessionHandler = jest.fn();
  Object.defineProperty(navigator, "mediaSession", {
    configurable: true,
    value: { setActionHandler: webSessionHandler, setPositionState: () => {}, playbackState: "none", metadata: null },
  });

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
  delete (navigator as unknown as Record<string, unknown>).mediaSession;
});

describe("playing on the iPhone", () => {
  it("plays through the native player", async () => {
    await act(() => playback.start(RANGE));
    expect(bridge.loadNativeTrack).toHaveBeenCalledWith(
      expect.objectContaining({ url: fileOf("minshawi-murattal", 2, 142), index: 0 }),
    );
  });

  it("leaves the lock screen to the native player", async () => {
    await act(() => playback.start(RANGE));
    await settle();
    expect(webSessionHandler).not.toHaveBeenCalled();
    expect(navigator.mediaSession.metadata).toBeNull();
    expect(navigator.mediaSession.playbackState).toBe("none");
  });
});

describe("leaving the app", () => {
  it("tells native the repeats it should play on by", async () => {
    await act(() => playback.start(RANGE));
    act(() => playback.setRepeatVerse(3));
    bridge.updatePlaybackState.mockClear();
    await appBecomes("hidden");
    expect(bridge.updatePlaybackState).toHaveBeenCalledWith(
      expect.objectContaining({ verseKey: "2:142", repeatVerse: 3 }),
    );
  });

  it("names an endless verse repeat as -1", async () => {
    await act(() => playback.start(RANGE));
    act(() => playback.setRepeatVerse("loop"));
    await appBecomes("hidden");
    expect(bridge.updatePlaybackState).toHaveBeenLastCalledWith(
      expect.objectContaining({ repeatVerse: -1 }),
    );
  });

  it("says nothing when nothing was played, as native may still hold a session", async () => {
    await appBecomes("hidden");
    expect(bridge.updatePlaybackState).not.toHaveBeenCalled();
  });
});

describe("coming back to the app", () => {
  it("asks native for the session, even when this brain has none", async () => {
    await appBecomes("visible");
    expect(bridge.handOver).toHaveBeenCalled();
    expect(bridge.getNativeState).not.toHaveBeenCalled();
  });

  it("moves to the verse native reached, without reloading its sound", async () => {
    await act(() => playback.start(RANGE));
    bridge.loadNativeTrack.mockClear();
    await takeBack();
    expect(playback.state.currentVerse).toBe("2:144");
    expect(playback.state.isPlaying).toBe(true);
    expect(bridge.loadNativeTrack).not.toHaveBeenCalled();
  });

  it("takes a surah the car started in place of its own queue", async () => {
    await act(() => playback.start(RANGE));
    await takeBack({ verses: "112:1,112:2,112:3,112:4", aya: 1, reciter: "alafasy" });
    expect(playback.state.currentVerse).toBe("112:2");
    await verseEnded();
    expect(bridge.loadNativeTrack).toHaveBeenLastCalledWith(
      expect.objectContaining({ url: fileOf("7", 112, 3), index: 2 }),
    );
  });

  it("goes on counting the plays of a repeated verse", async () => {
    await takeBack({ repeatVerse: 3, versePlay: 2 });
    await verseEnded();
    expect(playback.state.currentVerse).toBe("2:144");
    await verseEnded();
    expect(playback.state.currentVerse).toBe("2:145");
  });

  it("drops a page repeat that was switched off from the car", async () => {
    await takeBack({ repeatPageActive: true });
    expect(playback.state.repeatPageActive).toBe(true);
    await takeBack({ repeatPageActive: false });
    expect(playback.state.repeatPageActive).toBe(false);
  });

  it("clears the verse when native finished the range", async () => {
    await act(() => playback.start(RANGE));
    await fireCarAction({ action: "stop" });
    expect(playback.state.currentVerse).toBeNull();
  });
});

describe("a verse still downloading", () => {
  let finishDownload: (uri: string) => void;
  beforeEach(async () => {
    nativeUri.mockImplementationOnce(() => new Promise((resolve) => { finishDownload = resolve; }));
    void playback.start(RANGE);
    await settle();
  });
  const downloaded = async () => {
    finishDownload(fileOf("minshawi-murattal", 2, 142));
    await settle();
  };

  it("does not play after a stop", async () => {
    act(() => playback.stop());
    await downloaded();
    expect(bridge.loadNativeTrack).not.toHaveBeenCalled();
    expect(playback.state.currentVerse).toBeNull();
  });

  it("does not replace a verse chosen after it", async () => {
    act(() => playback.jumpToIndex(2));
    await settle();
    await downloaded();
    expect(bridge.loadNativeTrack).toHaveBeenCalledTimes(1);
    expect(bridge.loadNativeTrack).toHaveBeenCalledWith(expect.objectContaining({ index: 2 }));
    expect(playback.state.currentVerse).toBe("2:144");
  });

  it("does not replace the session native came back with", async () => {
    await takeBack({ aya: 3 });
    await downloaded();
    expect(bridge.loadNativeTrack).not.toHaveBeenCalled();
    expect(playback.state.currentVerse).toBe("2:145");
  });
});
