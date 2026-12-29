import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import type { Verse, VerseWord } from "../../../shared/models/verse.model";
import type {
  SttPlace,
  SttStreamEvent,
} from "../../services/audio/speech-to-text-stream.service";
import {
  discardRecording,
  finishRecording,
  recordingSupported,
} from "../../services/audio/recitations.service";
import { useReciteMode } from "../useReciteMode";

interface MockStream {
  onEvent: (e: SttStreamEvent) => void;
  stop: jest.Mock;
  finish: jest.Mock;
  /** Ends the finish the session is waiting for. */
  finished: () => void;
}
const mockStreams: MockStream[] = [];
/** What opening the microphone waits for. */
let mockOpening: Promise<void> = Promise.resolve();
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
    return mockOpening.then(() => ({ stop: stream.stop, finish: stream.finish }));
  },
}));
jest.mock("../../services/audio/stt/ondevice.adapter", () => ({
  cancelPendingOnDeviceStart: () => {},
}));
jest.mock("../../services/audio/recitations.service", () => ({
  recordingSupported: jest.fn(),
  finishRecording: jest.fn(),
  discardRecording: jest.fn(),
}));
const finish = finishRecording as jest.Mock;
const discard = discardRecording as jest.Mock;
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
/** Two ayahs heard, up to 4 and 9 seconds into the recording. */
const reciteTwoAyahs = async () => {
  const words = (ayah: number, count: number): SttPlace[] =>
    Array.from({ length: count }, (_, word) => ({ surah: 2, ayah, word, ok: true }));
  await act(async () => last().onEvent({ text: A3, isFinal: true, places: words(3, 8), at: 4000 }));
  await act(async () => last().onEvent({ text: A5, isFinal: true, places: words(5, 8), at: 9000 }));
};
const stop = async (opts?: { atOnce?: boolean }) => {
  await act(async () => recite.stopRecording(opts));
  await act(async () => last().finished());
};
const FILE = { id: "a", durationMs: 9500 };
/** The end of a `finishRecording` the test decides on. */
const pendingFile = () => {
  let done: (file: typeof FILE | null) => void = () => {};
  finish.mockReturnValueOnce(new Promise((resolve) => { done = resolve; }));
  return (file: typeof FILE | null) => act(async () => done(file));
};

let root: Root;
beforeEach(async () => {
  jest.useFakeTimers();
  jest.spyOn(console, "log").mockImplementation(() => {});
  (recordingSupported as jest.Mock).mockReturnValue(true);
  finish.mockReset().mockResolvedValue(FILE);
  discard.mockReset().mockResolvedValue(undefined);
  mockStreams.length = 0;
  mockOpening = Promise.resolve();
  mockPage = [verse(3, A3), verse(5, A5)];
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness />));
  await act(async () => recite.arm(2, mockPage));
  await act(async () => recite.startRecording());
});
afterEach(() => {
  act(() => root.unmount());
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it("is there once the last phrase is graded, and its sound a little later", async () => {
  const file = pendingFile();
  await reciteTwoAyahs();
  await act(async () => recite.stopRecording());
  expect(recite.finished).toBeNull();
  expect(finish).not.toHaveBeenCalled();
  await act(async () => last().finished());
  expect(recite.finished).toMatchObject({ slipsOnly: false, sound: "preparing", quiet: false });
  await file(FILE);
  expect(recite.finished?.sound).toEqual(FILE);
  expect(recite.finished?.spans).toEqual([
    { sura: 2, aya: 3, startMs: 0, endMs: 4000 },
    { sura: 2, aya: 5, startMs: 4000, endMs: 9500 },
  ]);
});

it("is quiet when something else took over", async () => {
  await reciteTwoAyahs();
  await stop({ atOnce: true });
  expect(recite.finished).toMatchObject({ quiet: true, sound: FILE });
});

it("a session with no ayah found leaves nothing", async () => {
  await stop();
  expect(recite.finished).toBeNull();
  expect(discard).toHaveBeenCalledTimes(1);
  expect(finish).not.toHaveBeenCalled();
});

it("a late recording is dropped", async () => {
  const file = pendingFile();
  await reciteTwoAyahs();
  await stop();
  await act(async () => recite.startRecording());
  expect(recite.finished).toBeNull();
  await file(FILE);
  expect(recite.finished).toBeNull();
});

it("without its sound the review still opens", async () => {
  finish.mockRejectedValueOnce(new Error("disk full"));
  await reciteTwoAyahs();
  await stop();
  expect(recite.finished).toMatchObject({ sound: null });
  expect(recite.finished?.spans).toHaveLength(2);
});

it("leaving recite mode deletes what was not saved", async () => {
  await reciteTwoAyahs();
  await stop();
  await act(async () => recite.disarm());
  expect(recite.finished).toBeNull();
  expect(discard).toHaveBeenCalledTimes(1);
});

it("leaving while the last phrase is graded leaves nothing", async () => {
  await reciteTwoAyahs();
  await act(async () => recite.stopRecording());
  await act(async () => recite.disarm());
  await act(async () => last().finished());
  expect(recite.finished).toBeNull();
  expect(finish).not.toHaveBeenCalled();
  expect(discard).toHaveBeenCalledTimes(1);
});

it("closing the page deletes what was not saved", async () => {
  await reciteTwoAyahs();
  await stop();
  await act(async () => root.unmount());
  expect(discard).toHaveBeenCalledTimes(1);
  root = createRoot(document.createElement("div"));
});

it("putting it aside deletes the sound, also one still being made", async () => {
  const file = pendingFile();
  await reciteTwoAyahs();
  await stop();
  await act(async () => recite.dismissFinished());
  expect(discard).toHaveBeenCalledTimes(1);
  await file(FILE);
  expect(recite.finished).toBeNull();
});

it("on the web has slips only", async () => {
  (recordingSupported as jest.Mock).mockReturnValue(false);
  await act(async () =>
    last().onEvent({
      text: A3, isFinal: true, tajweed: [{ surah: 2, ayah: 3, word: 1, reason: "madd" }],
    }));
  await stop();
  expect(recite.finished).toEqual({ slipsOnly: true, sound: null, spans: [], quiet: false });
  expect(finish).not.toHaveBeenCalled();
  await act(async () => recite.disarm());
  expect(discard).not.toHaveBeenCalled();
});

describe("leaving the app", () => {
  let visibility = "visible";
  beforeEach(() => {
    visibility = "visible";
    jest.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility as never);
  });
  const show = async (state: "hidden" | "visible") => {
    visibility = state;
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
  };

  it("ends the session, which is there on return", async () => {
    await reciteTwoAyahs();
    await show("hidden");
    expect(recite.status).toBe("armed");
    await act(async () => last().finished());
    await show("visible");
    expect(recite.finished).toMatchObject({ quiet: false, sound: FILE });
  });

  it("also ends one paused to hear an ayah", async () => {
    await reciteTwoAyahs();
    await act(async () => recite.pauseListening());
    await show("hidden");
    expect(recite.status).toBe("armed");
  });

  it("does nothing while the microphone is being asked for", async () => {
    await act(async () => recite.stopRecording());
    mockOpening = new Promise(() => {});
    await act(async () => recite.startRecording());
    await show("hidden");
    expect(recite.status).toBe("recording");
  });

  it("does nothing on the web, where a hidden tab still hears", async () => {
    (recordingSupported as jest.Mock).mockReturnValue(false);
    await show("hidden");
    expect(recite.status).toBe("recording");
  });
});
