import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import type { Verse, VerseWord } from "../../../shared/models/verse.model";
import type {
  SttStreamEvent,
  TajweedReason,
} from "../../services/audio/speech-to-text-stream.service";
import { useReciteMode } from "../useReciteMode";

interface MockStream {
  onEvent: (e: SttStreamEvent) => void;
  stop: jest.Mock;
  finish: jest.Mock;
  /** Ends the finish the session is waiting for. */
  finished: () => void;
}
const mockStreams: MockStream[] = [];
let mockHasFinish = true;
jest.mock("../../services/audio/speech-to-text-stream.service", () => ({
  openSttStream: (onEvent: MockStream["onEvent"]) => {
    const stream: MockStream = {
      onEvent,
      stop: jest.fn(),
      finish: jest.fn(
        () => new Promise<void>((resolve) => { stream.finished = resolve; }),
      ),
      finished: () => {},
    };
    mockStreams.push(stream);
    return Promise.resolve(
      mockHasFinish ? { stop: stream.stop, finish: stream.finish } : { stop: stream.stop },
    );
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
const Harness = ({ tajweedNotes }: { tajweedNotes?: boolean }) => {
  recite = useReciteMode(() => {}, () => {}, { tajweedNotes });
  return null;
};
const last = () => mockStreams[mockStreams.length - 1];
const say = async (text: string, isFinal: boolean) => {
  await act(async () => last().onEvent({ text, isFinal }));
};
const note = async (
  word: number,
  reason: TajweedReason | null,
  { stream = last(), text = "" } = {},
) => {
  await act(async () =>
    stream.onEvent({ text, isFinal: true, tajweed: [{ surah: 2, ayah: 3, word, reason }] }),
  );
};
const notes = () => [...recite.notes];

let root: Root;
beforeEach(async () => {
  jest.useFakeTimers();
  jest.spyOn(console, "log").mockImplementation(() => {});
  mockStreams.length = 0;
  mockHasFinish = true;
  mockPage = [verse(3, A3), verse(5, A5)];
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness />));
  await act(async () => recite.arm(2, mockPage));
  await act(async () => recite.startRecording());
  await say("الذين يؤمنون بالغيب ويقيمون الصلاة", true);
});
afterEach(() => {
  act(() => root.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it("keeps a note without moving the reveal", async () => {
  const before = recite.recitePartialTarget;
  await note(1, "madd", { text: "كلام آخر" });
  expect(notes()).toEqual([["2:3:1", "madd"]]);
  expect(recite.recitePartialTarget).toEqual(before);
  expect(recite.latestMistake).toMatchObject({ key: "2:3:1", kind: "madd" });
});

it("a missed word hides its note, in the bar too", async () => {
  await note(5, "ghunnah");
  await say("رزقناهم ينفقون", true);
  expect([...recite.marks.keys()]).toEqual(["2:3:5"]);
  expect(notes()).toEqual([]);
  expect(recite.latestMistake).toBeNull();
});

it("shows no notes with tajweed notes off", async () => {
  act(() => root.render(<Harness tajweedNotes={false} />));
  await note(1, "madd");
  await note(2, "vowel");
  expect(notes()).toEqual([]);
});

it("counts mistakes and tajweed slips apart", async () => {
  await note(1, "vowel");
  await say("رزقناهم ينفقون", true);
  await act(async () => jest.advanceTimersByTime(600));
  expect(recite.counts).toEqual({ mistakes: 1, tajweed: 1 });
  await note(1, null);
  expect(recite.counts).toEqual({ mistakes: 1, tajweed: 0 });
});

it("stopping waits for the last phrase", async () => {
  act(() => recite.stopRecording());
  expect(recite.status).toBe("armed");
  expect(recite.finished).toBeNull();
  await note(4, "madd");
  await act(async () => last().finished());
  expect(notes()).toEqual([["2:3:4", "madd"]]);
  expect(recite.finished).not.toBeNull();
  act(() => recite.dismissFinished());
  expect(recite.finished).toBeNull();
});

it("drops late notes of an earlier recording", async () => {
  const first = last();
  act(() => recite.stopRecording());
  await act(async () => recite.startRecording());
  await note(4, "madd", { stream: first });
  await act(async () => first.finished());
  expect(notes()).toEqual([]);
  expect(recite.finished).toBeNull();
});

it("leaving while finishing shows no review", async () => {
  await note(1, "madd");
  act(() => recite.stopRecording());
  act(() => recite.disarm());
  expect(last().stop).toHaveBeenCalled();
  await act(async () => last().finished());
  expect(recite.finished).toBeNull();
  expect(notes()).toEqual([]);
  expect(recite.marks.size).toBe(0);
});

it("pausing to hear an ayah keeps the notes of its phrase", async () => {
  act(() => recite.pauseListening());
  expect(last().finish).toHaveBeenCalledTimes(1);
  await note(4, "madd");
  expect(notes()).toEqual([["2:3:4", "madd"]]);
  await act(async () => recite.resumeListening());
  expect(mockStreams).toHaveLength(2);
  expect(notes()).toEqual([["2:3:4", "madd"]]);
});

it("stopping while paused still waits for the phrase before the pause", async () => {
  await note(4, "madd");
  act(() => recite.pauseListening());
  act(() => recite.stopRecording());
  await act(async () => {});
  expect(recite.finished).toBeNull();
  await act(async () => last().finished());
  expect(recite.finished).not.toBeNull();
});

it("uses stop for an engine without finish", async () => {
  act(() => recite.disarm());
  mockHasFinish = false;
  await act(async () => recite.arm(2, mockPage));
  await act(async () => recite.startRecording());
  await note(4, "madd");
  await act(async () => recite.stopRecording());
  expect(last().stop).toHaveBeenCalled();
  expect(recite.finished).not.toBeNull();
});

it("stopping at once does not wait", async () => {
  await act(async () => recite.stopRecording({ atOnce: true }));
  expect(last().stop).toHaveBeenCalled();
  expect(last().finish).not.toHaveBeenCalled();
});

it("notes are cleared by a new recording", async () => {
  await note(1, "madd");
  await act(async () => recite.stopRecording());
  await act(async () => last().finished());
  expect(notes()).toHaveLength(1);
  await act(async () => recite.startRecording());
  expect(notes()).toEqual([]);
  expect(recite.finished).toBeNull();
});
