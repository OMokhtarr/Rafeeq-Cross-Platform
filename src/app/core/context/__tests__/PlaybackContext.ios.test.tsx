import React from "react";
import { createRoot, Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { PlaybackProvider } from "../PlaybackContext";
import { DrivingMode } from "../../services/native/driving-mode.plugin";

// iOS plays through <audio>: the native player, its media card and Android
// Auto are Android's, and their plugin does not exist on iOS.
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
    setContentTree: jest.fn(),
    updatePlaybackState: jest.fn(),
  },
}));
jest.mock("../../services/audio/audio-cache.service", () => ({
  getCachedOrDownload: () => Promise.resolve(""),
  downloadAndCache: () => Promise.resolve(),
  hasCached: () => Promise.resolve(true),
  getNativeAudioUri: () => Promise.resolve(""),
}));
jest.mock("../../services/audio/audio-file-cache.service", () => ({
  getColdStartUri: jest.fn(),
}));
jest.mock("../../services/storage/recitation-history.service", () => ({
  recordRecitationSession: () => {},
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const bridge = DrivingMode as jest.Mocked<typeof DrivingMode>;
let root: Root;

afterEach(() => act(() => root.unmount()));

it("leaves the Android Auto plugin alone on iOS", async () => {
  root = createRoot(document.createElement("div"));
  act(() => root.render(<PlaybackProvider>{null}</PlaybackProvider>));
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  expect(bridge.setContentTree).not.toHaveBeenCalled();
  expect(bridge.addListener).not.toHaveBeenCalled();
  expect(bridge.updatePlaybackState).not.toHaveBeenCalled();
});
