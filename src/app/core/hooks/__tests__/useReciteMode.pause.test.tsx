import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import type { Verse, VerseWord } from "../../../shared/models/verse.model";
import type { SttStreamEvent } from "../../services/audio/speech-to-text-stream.service";
import { SILENCE_TIMEOUT_MS } from "../recite/shared/reciteCore";
import { MISTAKE_SETTLE_MS } from "../recite/shared/useLatestMistake";
import { useReciteMode } from "../useReciteMode";

interface MockStream {
  onEvent: (e: SttStreamEvent) => void;
  onError: (message: string) => void;
  onHeard?: () => void;
  record?: string;
  stopped: boolean;
}
const mockStreams: MockStream[] = [];
jest.mock("../../services/audio/speech-to-text-stream.service", () => ({
  openSttStream: (
    onEvent: MockStream["onEvent"],
    onError: MockStream["onError"],
    options?: { onHeard?: () => void; record?: string },
  ) => {
    const stream: MockStream = { onEvent, onError, onHeard: options?.onHeard, record: options?.record, stopped: false };
    mockStreams.push(stream);
    return Promise.resolve({
      stop: () => {
        stream.stopped = true;
      },
    });
  },
}));
jest.mock("../../services/audio/stt/ondevice.adapter", () => ({
  cancelPendingOnDeviceStart: () => {},
}));
let mockPage: Verse[] = [];
jest.mock("../../services/data/quran.service", () => ({
  getPage: () => Promise.resolve(mockPage),
  findVerseByStartingPhrase: () => Promise.resolve({ status: "none" }),
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const verse = (aya: number, text: string): Verse => ({
  sura: 2,
  aya,
  text,
  page: 2,
  suraNameAr: "",
  words: text.split(" ").map(
    // "end" is a recitable word in the app's inverted charType model.
    (w, i): VerseWord => ({
      position: i + 1,
      charType: "end",
      text_uthmani: w,
      codeV2: "",
      lineNumber: 0,
      pageNumber: 2,
    }),
  ),
});
const A3 = "الذين يؤمنون بالغيب ويقيمون الصلاة ومما رزقناهم ينفقون";
const A5 = "أولئك على هدى من ربهم وأولئك هم المفلحون";

let recite: ReturnType<typeof useReciteMode>;
const Harness = () => {
  recite = useReciteMode(() => {}, () => {});
  return null;
};
const last = () => mockStreams[mockStreams.length - 1];
const say = async (text: string, isFinal: boolean, stream = last()) => {
  await act(async () => stream.onEvent({ text, isFinal }));
};
const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

let root: Root;
beforeEach(async () => {
  jest.useFakeTimers();
  jest.spyOn(console, "log").mockImplementation(() => {});
  mockStreams.length = 0;
  mockPage = [verse(3, A3), verse(5, A5)];
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness />));
  await act(async () => recite.arm(2, mockPage));
  await act(async () => recite.startRecording());
  await say("الذين يؤمنون بالغيب ويقيمون الصلاة", true);
  // "ومما" is left out.
  await say("رزقناهم ينفقون", true);
});
afterEach(() => {
  act(() => root.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it("offers the missed word once it has stood a moment", async () => {
  expect(recite.reciteMistakes).toEqual(new Set(["2:3:6"]));
  expect(recite.latestMistake).toBeNull();
  await wait(MISTAKE_SETTLE_MS);
  expect(recite.latestMistake).toMatchObject({ sura: 2, aya: 3, kind: "missed" });
});

it("stays open while recitation is heard whose words cannot be placed", async () => {
  for (let i = 0; i < 6; i++) {
    await wait(SILENCE_TIMEOUT_MS / 2);
    act(() => last().onHeard?.());
  }
  expect(recite.status).toBe("recording");
  await wait(SILENCE_TIMEOUT_MS + 1000);
  expect(recite.status).toBe("armed");
});

it("closes the microphone while paused and keeps the session through a long ayah", async () => {
  act(() => recite.pauseListening());
  expect(mockStreams[0].stopped).toBe(true);
  expect(recite.listeningPaused).toBe(true);
  await wait(SILENCE_TIMEOUT_MS * 3);
  expect(recite.status).toBe("recording");
  expect(mockStreams).toHaveLength(1);
});

it("ignores what the closed stream still delivers", async () => {
  const before = recite.recitePartialTarget;
  act(() => recite.pauseListening());
  await say(A5, true, mockStreams[0]);
  act(() => mockStreams[0].onError("socket closed"));
  expect(recite.recitePartialTarget).toEqual(before);
  expect(recite.status).toBe("recording");
});

it("carries on from the same place with the red words kept", async () => {
  act(() => recite.pauseListening());
  await act(async () => recite.resumeListening());
  expect(mockStreams).toHaveLength(2);
  expect(recite.listeningPaused).toBe(false);
  expect(recite.identifying).toBe(false);
  expect(recite.reciteMistakes).toEqual(new Set(["2:3:6"]));
  await say("أولئك على هدى من ربهم", true);
  await wait(3000);
  expect(recite.recitePartialTarget).toMatchObject({ sura: 2, aya: 5, revealedWordCount: 5 });
});

it("a pause goes on in the same recording", async () => {
  act(() => recite.pauseListening());
  await act(async () => recite.resumeListening());
  expect(mockStreams.map((s) => s.record)).toEqual(["new", "continue"]);
  act(() => recite.stopRecording());
  await act(async () => recite.startRecording());
  expect(last().record).toBe("new");
});

it("clears the mistake when the ayah is said right after hearing it", async () => {
  await wait(MISTAKE_SETTLE_MS);
  act(() => recite.pauseListening());
  await act(async () => recite.resumeListening());
  await say(A3, true);
  expect(recite.reciteMistakes.size).toBe(0);
  expect(recite.latestMistake).toBeNull();
});

it("keeps the words of an unfinished phrase", async () => {
  await say("أولئك على هدى من", false);
  act(() => recite.pauseListening());
  await wait(3000);
  expect(recite.recitePartialTarget).toMatchObject({ sura: 2, aya: 5, revealedWordCount: 4 });
});

it("does not reopen the microphone after the session was stopped while paused", async () => {
  act(() => recite.pauseListening());
  act(() => recite.stopRecording());
  await act(async () => recite.resumeListening());
  expect(mockStreams).toHaveLength(1);
  expect(recite.listeningPaused).toBe(false);
  expect(recite.latestMistake).toBeNull();
});
