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
import { AWAY_LIMIT_MS } from "../recite/shared/useAwayPause";
import { useReciteMode } from "../useReciteMode";

interface MockStream {
  onEvent: (e: SttStreamEvent) => void;
  record?: string;
  /** A call takes the microphone. */
  onMicTaken?: () => void;
  stop: jest.Mock;
  finish: jest.Mock;
  /** Ends the finish the session is waiting for. */
  finished: () => void;
}
const mockStreams: MockStream[] = [];
/** What opening the microphone waits for. */
let mockOpening: Promise<void> = Promise.resolve();
jest.mock("../../services/audio/speech-to-text-stream.service", () => ({
  openSttStream: (
    onEvent: MockStream["onEvent"],
    _onError: unknown,
    options?: Pick<MockStream, "record" | "onMicTaken">,
  ) => {
    const stream: MockStream = {
      onEvent,
      record: options?.record,
      onMicTaken: options?.onMicTaken,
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
let mockMicFree: () => void = () => {};
jest.mock("../../services/audio/recitations.service", () => ({
  recordingSupported: jest.fn(),
  finishRecording: jest.fn(),
  discardRecording: jest.fn(),
  onMicFree: (action: () => void) => {
    mockMicFree = action;
    return () => {};
  },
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
const listenAgain = jest.fn();
const Harness = () => {
  recite = useReciteMode(() => {}, () => {}, { onListenAgain: listenAgain });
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
const stop = async () => {
  await act(async () => recite.stopRecording());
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
  listenAgain.mockReset();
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
  expect(recite.finished).toMatchObject({ slipsOnly: false, sound: "preparing" });
  await file(FILE);
  expect(recite.finished?.sound).toEqual(FILE);
  expect(recite.finished?.spans).toEqual([
    { sura: 2, aya: 3, startMs: 0, endMs: 4000 },
    { sura: 2, aya: 5, startMs: 4000, endMs: 9500 },
  ]);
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
  expect(recite.finished).toEqual({ slipsOnly: true, sound: null, spans: [] });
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

  const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

  it("pauses, and coming back goes on in the same recording", async () => {
    await reciteTwoAyahs();
    await show("hidden");
    expect([recite.status, recite.listeningPaused]).toEqual(["recording", true]);
    expect(mockStreams[0].finish).toHaveBeenCalledTimes(1);
    await wait(60_000);
    expect(mockStreams).toHaveLength(1);
    await show("visible");
    expect([recite.status, recite.listeningPaused]).toEqual(["recording", false]);
    expect(mockStreams.map((s) => s.record)).toEqual(["new", "continue"]);
    expect(listenAgain).toHaveBeenCalledTimes(1);
  });

  it("ends the session after more than ten minutes away, with its review", async () => {
    await reciteTwoAyahs();
    await show("hidden");
    await act(async () => last().finished());
    await wait(AWAY_LIMIT_MS + 1000);
    expect(recite.status).toBe("recording");
    await show("visible");
    expect(recite.status).toBe("armed");
    expect(recite.finished).toMatchObject({ sound: FILE });
    expect(mockStreams).toHaveLength(1);
    expect(listenAgain).not.toHaveBeenCalled();
  });

  it("an ayah still playing on return keeps the microphone off until it ends", async () => {
    await reciteTwoAyahs();
    await act(async () => recite.pauseListening());
    await show("hidden");
    await show("visible");
    expect(recite.listeningPaused).toBe(true);
    await act(async () => recite.resumeListening());
    expect([recite.listeningPaused, mockStreams.length]).toEqual([false, 2]);
  });

  it("an ayah that ends meanwhile turns the microphone on only on return", async () => {
    await reciteTwoAyahs();
    await act(async () => recite.pauseListening());
    await show("hidden");
    await act(async () => recite.resumeListening());
    expect([recite.listeningPaused, mockStreams.length]).toEqual([true, 1]);
    expect(listenAgain).not.toHaveBeenCalled();
    await show("visible");
    expect([recite.listeningPaused, mockStreams.length]).toEqual([false, 2]);
  });

  it("leaving again while the microphone opens pauses too", async () => {
    await reciteTwoAyahs();
    await show("hidden");
    mockOpening = new Promise(() => {});
    await show("visible");
    await show("hidden");
    expect(recite.listeningPaused).toBe(true);
    mockOpening = Promise.resolve();
    await show("visible");
    expect([recite.listeningPaused, mockStreams.length]).toEqual([false, 3]);
  });

  it("a session ended while paused is not opened again", async () => {
    await reciteTwoAyahs();
    await show("hidden");
    await act(async () => recite.disarm());
    await show("visible");
    expect(mockStreams).toHaveLength(1);
  });

  it("a call pauses it until the call ends", async () => {
    await reciteTwoAyahs();
    await act(async () => last().onMicTaken?.());
    expect([recite.status, recite.listeningPaused]).toEqual(["recording", true]);
    await act(async () => mockMicFree());
    expect([recite.listeningPaused, mockStreams.length]).toEqual([false, 2]);
  });

  it("a call that ends out of sight waits for the return", async () => {
    await reciteTwoAyahs();
    await act(async () => last().onMicTaken?.());
    await show("hidden");
    await act(async () => mockMicFree());
    expect(mockStreams).toHaveLength(1);
    await show("visible");
    expect(mockStreams).toHaveLength(2);
  });

  it("a session begun after a call that never ended can still be paused", async () => {
    await reciteTwoAyahs();
    await act(async () => last().onMicTaken?.());
    await stop();
    await act(async () => recite.startRecording());
    await act(async () => recite.pauseListening());
    await act(async () => recite.resumeListening());
    expect(recite.listeningPaused).toBe(false);
  });

  it("does nothing while the microphone is being asked for", async () => {
    await act(async () => recite.stopRecording());
    mockOpening = new Promise(() => {});
    await act(async () => recite.startRecording());
    await show("hidden");
    expect([recite.status, recite.listeningPaused]).toEqual(["recording", false]);
  });

  it("does nothing on the web, where a hidden tab still hears", async () => {
    (recordingSupported as jest.Mock).mockReturnValue(false);
    await show("hidden");
    expect([recite.status, recite.listeningPaused]).toEqual(["recording", false]);
  });
});
