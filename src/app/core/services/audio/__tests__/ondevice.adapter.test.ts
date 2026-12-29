type Listener = (payload: unknown) => void;

jest.mock("@capacitor/core", () => {
  const plugin = {
    isAvailable: jest.fn(),
    prepare: jest.fn(),
    start: jest.fn(),
    stop: jest.fn(),
    finish: jest.fn(),
    addListener: jest.fn(),
  };
  return {
    registerPlugin: () => plugin,
    Capacitor: { getPlatform: jest.fn() },
  };
});
jest.mock("../../data/quran.service", () => ({ getCorpusAyahWords: jest.fn() }));
jest.mock("../stt/soniox.adapter", () => ({ openSonioxStream: jest.fn() }));

import { Capacitor, registerPlugin } from "@capacitor/core";
import { getCorpusAyahWords } from "../../data/quran.service";
import { cancelPendingOnDeviceStart, openOnDeviceStream } from "../stt/ondevice.adapter";
import { MISMATCH_WORD } from "../stt/ondevice-words";
import { openSonioxStream } from "../stt/soniox.adapter";
import { writeReciteEngine } from "../stt/recite-engine.setting";
import { openSttStream } from "../speech-to-text-stream.service";

const plugin = registerPlugin("RafeeqRecite") as unknown as Record<string, jest.Mock>;
const platform = Capacitor.getPlatform as jest.Mock;
const corpus = getCorpusAyahWords as jest.Mock;
const soniox = openSonioxStream as jest.Mock;

let listeners: Record<string, Listener>;
let removed: jest.Mock[];

const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  localStorage.clear();
  listeners = {};
  removed = [];
  platform.mockReturnValue("android");
  plugin.start.mockResolvedValue(undefined);
  plugin.stop.mockResolvedValue(undefined);
  plugin.finish.mockResolvedValue(undefined);
  plugin.addListener.mockImplementation(async (name: string, cb: Listener) => {
    listeners[name] = cb;
    const remove = jest.fn().mockResolvedValue(undefined);
    removed.push(remove);
    return { remove };
  });
  corpus.mockResolvedValue(["ٱلْحَمْدُ", "لِلَّهِ", "رَبِّ", "ٱلْعَٰلَمِينَ"]);
  jest.spyOn(console, "log").mockImplementation(() => undefined);
});

describe("openOnDeviceStream", () => {
  it("forwards words as text", async () => {
    const onEvent = jest.fn();
    await openOnDeviceStream("tilawa")(onEvent, jest.fn());
    listeners.reciteEvent({
      isFinal: false,
      words: [
        { surah: 1, ayah: 2, word: 1, ok: true },
        { surah: 1, ayah: 2, word: 2, ok: true },
      ],
    });
    await flush();
    expect(onEvent).toHaveBeenCalledWith({
      text: "ٱلْحَمْدُ لِلَّهِ",
      isFinal: false,
      words: [
        { word: "ٱلْحَمْدُ", confidence: 1 },
        { word: "لِلَّهِ", confidence: 1 },
      ],
      places: [
        { surah: 1, ayah: 2, word: 0, ok: true },
        { surah: 1, ayah: 2, word: 1, ok: true },
      ],
    });
  });

  it("sends heard text for a wrong word", async () => {
    const onEvent = jest.fn();
    await openOnDeviceStream("tilawa")(onEvent, jest.fn());
    listeners.reciteEvent({
      isFinal: true,
      words: [
        { surah: 1, ayah: 2, word: 1, ok: false, heard: "لله" },
        { surah: 1, ayah: 2, word: 2, ok: false },
      ],
    });
    await flush();
    const ev = onEvent.mock.calls[0][0];
    expect(ev.words.map((w: { word: string }) => w.word)).toEqual([
      "لله",
      MISMATCH_WORD,
    ]);
  });

  it("maps TajweedFormer words, which count from 0 like the corpus", async () => {
    const onEvent = jest.fn();
    await openOnDeviceStream("tajweedformer")(onEvent, jest.fn(), {
      hint: { surah: 1, ayah: 2, word: 2 },
    });
    expect(plugin.start).toHaveBeenCalledWith({
      engine: "tajweedformer",
      hint: { surah: 1, ayah: 2, word: 2 },
    });
    listeners.reciteEvent({
      isFinal: true,
      words: [
        { surah: 1, ayah: 2, word: 2, ok: true },
        { surah: 1, ayah: 2, word: 3, ok: false, heard: "غافلين" },
      ],
    });
    await flush();
    expect(onEvent.mock.calls[0][0].text).toBe("رَبِّ غافلين");
  });

  it("forwards the text of an event with no words", async () => {
    const onEvent = jest.fn();
    await openOnDeviceStream("tajweedformer")(onEvent, jest.fn());
    listeners.reciteEvent({ isFinal: true, text: "الحمد لله" });
    await flush();
    expect(onEvent).toHaveBeenCalledWith({ text: "الحمد لله", isFinal: true });
  });

  it("drops words more than one before the hint", async () => {
    const onEvent = jest.fn();
    await openOnDeviceStream("tilawa")(onEvent, jest.fn(), {
      hint: { surah: 1, ayah: 2, word: 3 },
    });
    listeners.reciteEvent({
      isFinal: false,
      words: [1, 2, 3, 4].map((word) => ({ surah: 1, ayah: 2, word, ok: true })),
    });
    await flush();
    // The word just before the hint is kept: a hint one word late must not
    // drop the first hidden word.
    expect(onEvent.mock.calls[0][0].text).toBe("رَبِّ ٱلْعَٰلَمِينَ");
  });

  it("keeps the word just before the hint", async () => {
    const onEvent = jest.fn();
    await openOnDeviceStream("tilawa")(onEvent, jest.fn(), {
      hint: { surah: 1, ayah: 2, word: 1 },
    });
    listeners.reciteEvent({
      isFinal: false,
      words: [{ surah: 1, ayah: 2, word: 1, ok: true }],
    });
    await flush();
    expect(onEvent.mock.calls[0][0].text).toBe("ٱلْحَمْدُ");
  });

  it("drops words of an earlier ayah than the hint", async () => {
    const onEvent = jest.fn();
    await openOnDeviceStream("tilawa")(onEvent, jest.fn(), {
      hint: { surah: 1, ayah: 3, word: 0 },
    });
    listeners.reciteEvent({
      isFinal: false,
      words: [
        { surah: 1, ayah: 2, word: 4, ok: true },
        { surah: 1, ayah: 3, word: 1, ok: true },
      ],
    });
    await flush();
    expect(onEvent.mock.calls[0][0].text).toBe("ٱلْحَمْدُ");
  });

  it("sends two tokens for a wrong Tasmee join", async () => {
    corpus.mockResolvedValue(["a", "b", "c", "d", "e"]);
    const onEvent = jest.fn();
    await openOnDeviceStream("tasmee")(onEvent, jest.fn());
    listeners.reciteEvent({
      isFinal: false,
      words: [{ surah: 2, ayah: 181, word: 2, ok: false, heard: "x" }],
    });
    await flush();
    expect(onEvent.mock.calls[0][0].words).toEqual([
      { word: "x", confidence: 1 },
      { word: MISMATCH_WORD, confidence: 1 },
    ]);
  });

  it("drops a corpus word inside a Tasmee join that is more than one before the hint", async () => {
    corpus.mockResolvedValue(["a", "b", "c", "d", "e"]);
    const onEvent = jest.fn();
    await openOnDeviceStream("tasmee")(onEvent, jest.fn(), {
      hint: { surah: 2, ayah: 181, word: 4 },
    });
    listeners.reciteEvent({
      isFinal: false,
      words: [{ surah: 2, ayah: 181, word: 2, ok: true }],
    });
    await flush();
    expect(onEvent.mock.calls[0][0].text).toBe("d");
  });

  it("reports a corpus lookup failure once and stops", async () => {
    corpus.mockRejectedValue(new Error("offline"));
    const onEvent = jest.fn();
    const onError = jest.fn();
    await openOnDeviceStream("tilawa")(onEvent, onError);
    const ev = { isFinal: false, words: [{ surah: 1, ayah: 2, word: 1, ok: true }] };
    listeners.reciteEvent(ev);
    listeners.reciteEvent(ev);
    await flush();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith("The Quran text could not be loaded.");
    expect(onEvent).not.toHaveBeenCalled();
  });

  it("converts the hint for the engine", async () => {
    await openOnDeviceStream("tasmee")(jest.fn(), jest.fn(), {
      hint: { surah: 2, ayah: 181, word: 4 },
    });
    expect(plugin.start).toHaveBeenCalledWith({
      engine: "tasmee",
      hint: { surah: 2, ayah: 181, word: 3 },
    });
  });

  it("reports one error", async () => {
    const onError = jest.fn();
    await openOnDeviceStream("tilawa")(jest.fn(), onError);
    listeners.reciteError({ code: "engine-crashed", message: "boom" });
    listeners.reciteError({ code: "engine-crashed", message: "again" });
    await flush();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith("boom");
  });

  it("sends a queued final before a later error", async () => {
    let release: (words: string[]) => void = () => undefined;
    corpus.mockReturnValue(new Promise<string[]>((r) => (release = r)));
    const onEvent = jest.fn();
    const onError = jest.fn();
    await openOnDeviceStream("tilawa")(onEvent, onError);
    listeners.reciteEvent({
      isFinal: true,
      words: [{ surah: 1, ayah: 2, word: 1, ok: true }],
    });
    listeners.reciteError({ code: "engine-crashed", message: "boom" });
    await flush();
    expect(onError).not.toHaveBeenCalled();
    release(["ٱلْحَمْدُ"]);
    await flush();
    expect(onEvent).toHaveBeenCalledWith(
      expect.objectContaining({ text: "ٱلْحَمْدُ", isFinal: true }),
    );
    expect(onError).toHaveBeenCalledWith("boom");
    expect(onEvent.mock.invocationCallOrder[0]).toBeLessThan(
      onError.mock.invocationCallOrder[0],
    );
  });

  it("listens only for words, errors and that something is heard", async () => {
    await openOnDeviceStream("tilawa")(jest.fn(), jest.fn());
    expect(Object.keys(listeners).sort()).toEqual([
      "reciteError",
      "reciteEvent",
      "reciteHeard",
    ]);
  });

  it("cancels a start still waiting at the microphone prompt", async () => {
    let answerPrompt: (e: Error) => void = () => undefined;
    plugin.start.mockReturnValue(new Promise((_, r) => (answerPrompt = r)));
    const onEvent = jest.fn();
    const opening = openOnDeviceStream("tasmee")(onEvent, jest.fn());
    await flush();
    cancelPendingOnDeviceStart();
    const handle = await opening;
    expect(plugin.stop).toHaveBeenCalledTimes(1);
    removed.forEach((r) => expect(r).toHaveBeenCalledTimes(1));
    // The late answer changes nothing, and the handle cannot stop a newer run.
    answerPrompt(new Error("cancelled"));
    handle.stop();
    await flush();
    expect(plugin.stop).toHaveBeenCalledTimes(1);
    expect(onEvent).not.toHaveBeenCalled();
  });

  it("never opens the mic when cancelled while its listeners are being added", async () => {
    const opening = openOnDeviceStream("tasmee")(jest.fn(), jest.fn());
    cancelPendingOnDeviceStart();
    await opening;
    expect(plugin.start).not.toHaveBeenCalled();
    expect(removed.length).toBe(3);
    removed.forEach((r) => expect(r).toHaveBeenCalledTimes(1));
  });

  it("has nothing to cancel once the stream is open", async () => {
    await openOnDeviceStream("tasmee")(jest.fn(), jest.fn());
    cancelPendingOnDeviceStart();
    expect(plugin.stop).not.toHaveBeenCalled();
  });

  it("ignores events after stop", async () => {
    const onEvent = jest.fn();
    const handle = await openOnDeviceStream("tajweedformer")(onEvent, jest.fn());
    handle.stop();
    handle.stop();
    listeners.reciteEvent({ isFinal: true, text: "late" });
    await flush();
    expect(onEvent).not.toHaveBeenCalled();
    expect(plugin.stop).toHaveBeenCalledTimes(1);
    expect(removed.length).toBe(3);
    removed.forEach((r) => expect(r).toHaveBeenCalledTimes(1));
  });

  it("rejects when start rejects", async () => {
    plugin.start.mockRejectedValue(new Error("mic-denied"));
    await expect(
      openOnDeviceStream("tilawa")(jest.fn(), jest.fn()),
    ).rejects.toThrow("mic-denied");
    expect(removed.length).toBe(3);
    removed.forEach((r) => expect(r).toHaveBeenCalledTimes(1));
  });
});

describe("openSttStream", () => {
  beforeEach(() => {
    soniox.mockResolvedValue({ stop: jest.fn() });
  });

  it("uses the plugin on Android with an on-device engine", async () => {
    writeReciteEngine("tasmee");
    await openSttStream(jest.fn(), jest.fn());
    expect(plugin.start).toHaveBeenCalled();
    expect(soniox).not.toHaveBeenCalled();
  });

  it("uses Soniox when the setting is soniox", async () => {
    writeReciteEngine("soniox");
    await openSttStream(jest.fn(), jest.fn());
    expect(soniox).toHaveBeenCalled();
    expect(plugin.start).not.toHaveBeenCalled();
  });

  it("uses Tasmee on iOS, whatever is saved", async () => {
    writeReciteEngine("soniox");
    platform.mockReturnValue("ios");
    await openSttStream(jest.fn(), jest.fn());
    expect(plugin.start).toHaveBeenCalledWith({ engine: "tasmee" });
    expect(soniox).not.toHaveBeenCalled();
  });

  it("uses Soniox on the web", async () => {
    writeReciteEngine("tasmee");
    platform.mockReturnValue("web");
    await openSttStream(jest.fn(), jest.fn());
    expect(soniox).toHaveBeenCalled();
    expect(plugin.start).not.toHaveBeenCalled();
  });

  it("uses Tasmee in a release build, whatever is saved", async () => {
    const env = process.env as Record<string, string | undefined>;
    const testEnv = env.NODE_ENV;
    env.NODE_ENV = "production";
    try {
      writeReciteEngine("tilawa");
      const onEvent = jest.fn();
      const onError = jest.fn();
      const options = { hint: { surah: 1, ayah: 2, word: 0 } };
      await openSttStream(onEvent, onError, options);
      expect(plugin.start).toHaveBeenCalledWith({
        engine: "tasmee",
        hint: { surah: 1, ayah: 2, word: 0 },
      });
      expect(soniox).not.toHaveBeenCalled();
    } finally {
      env.NODE_ENV = testEnv;
    }
  });
});

describe("tajweed changes", () => {
  const change = { surah: 2, ayah: 181, word: 5, reason: "madd" };
  const word = { surah: 1, ayah: 2, word: 0, ok: true };

  it("passes tajweed changes through with the engine's own word number", async () => {
    const onEvent = jest.fn();
    await openOnDeviceStream("tasmee")(onEvent, jest.fn());
    listeners.reciteEvent({ isFinal: true, words: [word], tajweed: [change] });
    await flush();
    expect(onEvent.mock.calls[0][0].tajweed).toEqual([change]);
    expect(onEvent.mock.calls[0][0].text).toBe("ٱلْحَمْدُ");
  });

  it("an event without tajweed has no tajweed key", async () => {
    const onEvent = jest.fn();
    await openOnDeviceStream("tasmee")(onEvent, jest.fn());
    listeners.reciteEvent({ isFinal: true, words: [word] });
    await flush();
    expect(onEvent.mock.calls[0][0]).not.toHaveProperty("tajweed");
  });
});

describe("recording", () => {
  const word = { surah: 1, ayah: 2, word: 0, ok: true };

  it.each(["new", "continue"] as const)("asks Tasmee for a %s recording", async (record) => {
    await openOnDeviceStream("tasmee")(jest.fn(), jest.fn(), { record });
    expect(plugin.start).toHaveBeenCalledWith({ engine: "tasmee", record });
  });

  it("asks no other engine", async () => {
    await openOnDeviceStream("tilawa")(jest.fn(), jest.fn(), { record: "new" });
    expect(plugin.start).toHaveBeenCalledWith({ engine: "tilawa" });
  });

  it("passes the time in the recording, only when there is one", async () => {
    const onEvent = jest.fn();
    await openOnDeviceStream("tasmee")(onEvent, jest.fn(), { record: "new" });
    listeners.reciteEvent({ isFinal: false, words: [word], at: 1250 });
    listeners.reciteEvent({ isFinal: true, words: [word] });
    await flush();
    expect(onEvent.mock.calls[0][0].at).toBe(1250);
    expect(onEvent.mock.calls[1][0]).not.toHaveProperty("at");
  });

  it("passes the time of the last phrase while finishing", async () => {
    const onEvent = jest.fn();
    const handle = await openOnDeviceStream("tasmee")(onEvent, jest.fn(), { record: "new" });
    plugin.finish.mockImplementation(async () => {
      listeners.reciteEvent({ isFinal: true, words: [word], at: 9000 });
    });
    await handle.finish!();
    expect(onEvent.mock.calls).toEqual([
      [{ text: "", isFinal: true, at: 9000, places: [{ surah: 1, ayah: 2, word: 0, ok: true }] }],
    ]);
  });
});

describe("the microphone taken by the phone", () => {
  const open = async (record?: "new") => {
    const on = { error: jest.fn(), taken: jest.fn() };
    await openOnDeviceStream("tasmee")(jest.fn(), on.error, { record, onMicTaken: on.taken });
    return on;
  };
  const report = async (code: string) => {
    listeners.reciteError({ code, message: "Recitation was interrupted." });
    await flush();
  };

  it("a call is no error for a session", async () => {
    const on = await open("new");
    await report("interrupted");
    expect(on.taken).toHaveBeenCalledTimes(1);
    expect(on.error).not.toHaveBeenCalled();
  });

  it("leaving the app is left to the page", async () => {
    const on = await open("new");
    await report("left");
    expect(on.taken).not.toHaveBeenCalled();
    expect(on.error).not.toHaveBeenCalled();
  });

  it.each(["interrupted", "left"])("%s ends anything else that listens", async (code) => {
    const on = await open();
    await report(code);
    expect(on.error).toHaveBeenCalledTimes(1);
    expect(on.taken).not.toHaveBeenCalled();
  });
});

it("marks the place of a wrong word nothing was heard for", async () => {
  const onEvent = jest.fn();
  await openOnDeviceStream("tasmee")(onEvent, jest.fn());
  listeners.reciteEvent({
    isFinal: true,
    words: [
      { surah: 1, ayah: 2, word: 0, ok: false },
      { surah: 1, ayah: 2, word: 1, ok: false, heard: "له" },
    ],
  });
  await flush();
  expect(onEvent.mock.calls[0][0].places).toEqual([
    { surah: 1, ayah: 2, word: 0, ok: false, silent: true },
    { surah: 1, ayah: 2, word: 1, ok: false },
  ]);
});

describe("finish", () => {
  const change = { surah: 1, ayah: 2, word: 0, reason: "ghunnah" };
  const word = { surah: 1, ayah: 2, word: 0, ok: true };
  let endNative: () => void;

  const open = async () => {
    const onEvent = jest.fn();
    const onError = jest.fn();
    const handle = await openOnDeviceStream("tasmee")(onEvent, onError);
    return { onEvent, onError, handle };
  };

  beforeEach(() => {
    plugin.finish.mockImplementation(
      () => new Promise<void>((resolve) => { endNative = resolve; }),
    );
  });

  it("finish delivers only tajweed", async () => {
    const { onEvent, handle } = await open();
    const done = handle.finish!();
    listeners.reciteEvent({ isFinal: true, words: [word], tajweed: [change] });
    listeners.reciteEvent({ isFinal: true, words: [word] });
    listeners.reciteEvent({ isFinal: false, words: [word] });
    endNative();
    await done;
    expect(onEvent.mock.calls).toEqual([
      [{ text: "", isFinal: true, tajweed: [change] }],
    ]);
  });

  it("finish removes the listeners and does not call native stop", async () => {
    const { handle } = await open();
    const done = handle.finish!();
    await flush();
    expect(removed.some((r) => r.mock.calls.length > 0)).toBe(false);
    endNative();
    await done;
    expect(removed.every((r) => r.mock.calls.length === 1)).toBe(true);
    handle.stop();
    expect(plugin.stop).not.toHaveBeenCalled();
  });

  it("stop during finish calls native stop once and ends the delivery", async () => {
    const { onEvent, handle } = await open();
    const done = handle.finish!();
    handle.stop();
    handle.stop();
    listeners.reciteEvent({ isFinal: true, words: [word], tajweed: [change] });
    endNative();
    await done;
    expect(plugin.stop).toHaveBeenCalledTimes(1);
    expect(onEvent).not.toHaveBeenCalled();
  });

  it("an error while finishing is not reported", async () => {
    const { onError, handle } = await open();
    const done = handle.finish!();
    listeners.reciteError({ code: "engine-crashed", message: "gone" });
    endNative();
    await done;
    expect(onError).not.toHaveBeenCalled();
  });

  it("finish resolves when native finish rejects", async () => {
    plugin.finish.mockRejectedValue(new Error("no"));
    const { handle } = await open();
    await expect(handle.finish!()).resolves.toBeUndefined();
  });

  it("a run still finishing is not heard by the next session", async () => {
    let started: () => void = () => undefined;
    plugin.start.mockReturnValue(new Promise<void>((r) => (started = r)));
    const onEvent = jest.fn();
    const opening = openOnDeviceStream("tasmee")(onEvent, jest.fn());
    await flush();
    // The native side has not ended the earlier run yet.
    listeners.reciteEvent({ isFinal: true, words: [word], tajweed: [change] });
    started();
    await opening;
    await flush();
    expect(onEvent).not.toHaveBeenCalled();
    listeners.reciteEvent({ isFinal: true, words: [word] });
    await flush();
    expect(onEvent).toHaveBeenCalledTimes(1);
  });

  it("an error before start answers is still reported", async () => {
    let started: () => void = () => undefined;
    plugin.start.mockReturnValue(new Promise<void>((r) => (started = r)));
    const onError = jest.fn();
    const opening = openOnDeviceStream("tasmee")(jest.fn(), onError);
    await flush();
    listeners.reciteError({ code: "mic-unavailable", message: "no mic" });
    started();
    await opening;
    await flush();
    expect(onError).toHaveBeenCalledWith("no mic");
  });

  it("keeps the notes of a final whose words were being looked up", async () => {
    let lookUp: (words: string[]) => void = () => undefined;
    corpus.mockReturnValue(new Promise((r) => (lookUp = r)));
    const { onEvent, handle } = await open();
    listeners.reciteEvent({ isFinal: true, words: [word], tajweed: [change] });
    await flush();
    const done = handle.finish!();
    lookUp(["ٱلْحَمْدُ"]);
    endNative();
    await done;
    expect(onEvent.mock.calls).toEqual([
      [{ text: "", isFinal: true, tajweed: [change] }],
    ]);
  });

  it("says when something is heard, until the session is finishing", async () => {
    const onHeard = jest.fn();
    const handle = await openOnDeviceStream("tasmee")(jest.fn(), jest.fn(), { onHeard });
    listeners.reciteHeard({});
    expect(onHeard).toHaveBeenCalledTimes(1);
    void handle.finish!();
    listeners.reciteHeard({});
    expect(onHeard).toHaveBeenCalledTimes(1);
  });

  it("closes the mic with stop when native finish fails", async () => {
    plugin.finish.mockRejectedValue(new Error("no"));
    const { handle } = await open();
    await handle.finish!();
    expect(plugin.stop).toHaveBeenCalledTimes(1);
  });

  it("a finish after stop does nothing", async () => {
    const { handle } = await open();
    handle.stop();
    await handle.finish!();
    expect(plugin.finish).not.toHaveBeenCalled();
  });
});
