import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { useHearAyah } from "../useHearAyah";

let mockGetUrl: () => Promise<string>;
jest.mock("../../../core/services/audio/audio-cache.service", () => ({
  getCachedOrDownload: () => mockGetUrl(),
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const calls: string[] = [];
const pause = () => void calls.push("pause");
const resume = () => void calls.push("resume");
const error = () => void calls.push("error");

let hook: ReturnType<typeof useHearAyah>;
const Harness: React.FC<{ recording: boolean; reviewing?: boolean }> = ({
  recording,
  reviewing,
}) => {
  hook = useHearAyah({
    recording,
    reviewing,
    reciter: "7",
    pauseListening: pause,
    resumeListening: resume,
    onError: error,
  });
  return null;
};

let audio: HTMLMediaElement | null;
let root: Root;
beforeEach(() => {
  calls.length = 0;
  audio = null;
  mockGetUrl = () => Promise.resolve("https://audio.test/a.mp3");
  jest.spyOn(window.HTMLMediaElement.prototype, "play").mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    audio = this;
    calls.push("play");
    return Promise.resolve();
  });
  jest.spyOn(window.HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness recording />));
});
afterEach(() => {
  act(() => root.unmount());
  jest.restoreAllMocks();
});

it("plays with the microphone off and turns it back on when the ayah ends", async () => {
  await act(async () => hook.hear(2, 3));
  expect(calls).toEqual(["pause", "play"]);
  expect(hook.active).toBe(true);
  await act(async () => void audio!.dispatchEvent(new Event("ended")));
  expect(calls).toEqual(["pause", "play", "resume"]);
  expect(hook.active).toBe(false);
});

it("turns the microphone back on once when stopped early", async () => {
  await act(async () => hook.hear(2, 3));
  await act(async () => hook.stop());
  expect(calls).toEqual(["pause", "play", "resume"]);
});

it("does not play an ayah that arrives after stop", async () => {
  let arrive: (url: string) => void = () => {};
  mockGetUrl = () => new Promise((r) => (arrive = r));
  await act(async () => void hook.hear(2, 3));
  expect(hook.loading).toBe(true);
  await act(async () => hook.stop());
  await act(async () => arrive("https://audio.test/a.mp3"));
  expect(calls).toEqual(["pause", "resume"]);
});

it("reports a failed download and listens again", async () => {
  mockGetUrl = () => Promise.reject(new Error("offline"));
  await act(async () => hook.hear(2, 3));
  expect(calls).toEqual(["pause", "error", "resume"]);
  expect(hook.active).toBe(false);
});

it("goes quiet without touching the microphone when the session ends", async () => {
  await act(async () => hook.hear(2, 3));
  await act(async () => root.render(<Harness recording={false} />));
  expect(calls).toEqual(["pause", "play"]);
  expect(hook.active).toBe(false);
});

it("goes quiet when the session ends straight into its review", async () => {
  // Leaving the app does both at once.
  await act(async () => hook.hear(2, 3));
  await act(async () => root.render(<Harness recording={false} reviewing />));
  expect(hook.active).toBe(false);
  expect(calls).toEqual(["pause", "play"]);
});

describe("from the review, after recording", () => {
  const review = (reviewing: boolean) =>
    act(async () => root.render(<Harness recording={false} reviewing={reviewing} />));

  it("hearing from the review leaves the mic off", async () => {
    await review(true);
    await act(async () => hook.hear(2, 3));
    expect(hook.active).toBe(true);
    await act(async () => void audio!.dispatchEvent(new Event("ended")));
    await act(async () => hook.hear(2, 3));
    await act(async () => hook.stop());
    expect(calls).toEqual(["play", "play"]);
    expect(hook.active).toBe(false);
  });

  it("hearing another ayah switches to it", async () => {
    await review(true);
    await act(async () => hook.hear(2, 3));
    let arrive: (url: string) => void = () => {};
    mockGetUrl = () => new Promise((r) => (arrive = r));
    await act(async () => void hook.hear(2, 4));
    expect(hook.loading).toBe(true);
    await act(async () => arrive("https://audio.test/b.mp3"));
    expect(calls).toEqual(["play", "play"]);
    expect(audio!.src).toBe("https://audio.test/b.mp3");
    expect(hook.active).toBe(true);
  });

  it("closing the review silences it", async () => {
    await review(true);
    await act(async () => hook.hear(2, 3));
    await review(false);
    expect(hook.active).toBe(false);
    expect(calls).toEqual(["play"]);
  });
});
