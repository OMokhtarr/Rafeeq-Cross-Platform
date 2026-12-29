/**
 * ON-DEVICE STT ADAPTER
 *
 * Wraps the native `RafeeqRecite` plugin in the shared `OpenStream` contract.
 * The engines report which Qur'an word they heard rather than a transcript, so each reported word is mapped back to its corpus word and
 * the words are sent as if they were the transcript. A word the engine
 * graded wrong is sent as what it heard, or as MISMATCH_WORD when it heard
 * nothing usable, so the aligner counts it as a mistake.
 */

import { getCorpusAyahWords } from "../../data/quran.service";
import { logText } from "./log-text";
import {
  MISMATCH_WORD,
  corpusIndexToEngine,
  corpusStartIndex,
  corpusWordsFor,
} from "./ondevice-words";
import type { PluginListenerHandle } from "@capacitor/core";
import type { NativeReciteError, NativeReciteEvent, NativeWord } from "./ondevice.plugin";
import { RafeeqRecite } from "./ondevice.plugin";
import type { ReciteEngine } from "./recite-engine.setting";
import type { OpenStream, SttPlace, SttStreamEvent, SttWord } from "./types";

type Engine = Exclude<ReciteEngine, "soniox">;
type Hint = { surah: number; ayah: number; word: number };

/** Cancels the start still in progress (e.g. at the microphone prompt), if any. */
let cancelPending: (() => void) | null = null;

/**
 * Stop a session whose stream has not opened yet, so there is no handle to
 * stop: the user left while the microphone prompt was up. Its open call then
 * resolves with a handle that does nothing. A no-op when nothing is opening.
 */
export function cancelPendingOnDeviceStart(): void {
  cancelPending?.();
}

export function openOnDeviceStream(engine: Engine): OpenStream {
  return async (onEvent, onError, options) => {
    const hint = options?.hint;
    const record = engine === "tasmee" ? options?.record : undefined;
    const nativeHint: Hint | undefined = hint && {
      ...hint,
      word: corpusIndexToEngine(engine, hint.surah, hint.ayah, hint.word),
    };

    const ayahCache = new Map<string, string[]>();
    const ayahWords = async (surah: number, ayah: number) => {
      const key = `${surah}:${ayah}`;
      let words = ayahCache.get(key);
      if (!words) {
        words = await getCorpusAyahWords(surah, ayah);
        ayahCache.set(key, words);
      }
      return words;
    };

    // Dropping is done on corpus indices: a Tasmee join word can straddle the
    // hint. The word just before the hint is kept: a hint one word late would
    // otherwise drop the first hidden word (a false omission), while one word
    // early is harmless, as the quiz tracker starts at the verse start.
    const beforeHint = (surah: number, ayah: number, corpusIndex: number) =>
      !!hint &&
      surah === hint.surah &&
      (ayah < hint.ayah ||
        (ayah === hint.ayah && corpusIndex < hint.word - 1));

    const toWords = async (native: NativeWord[]): Promise<SttWord[]> => {
      const out: SttWord[] = [];
      for (const w of native) {
        const corpus = corpusWordsFor(
          engine,
          w,
          await ayahWords(w.surah, w.ayah),
        );
        const first = corpusStartIndex(engine, w);
        corpus.forEach((word, i) => {
          if (beforeHint(w.surah, w.ayah, first + i)) return;
          // One token per corpus word, so a wrong join still counts as two.
          const heard = i === 0 ? w.heard?.trim() : undefined;
          out.push({
            word: w.ok ? word : heard || MISMATCH_WORD,
            confidence: 1,
          });
        });
      }
      return out;
    };

    const toPlaces = (native: NativeWord[]): SttPlace[] =>
      native.map((w) => ({
        surah: w.surah,
        ayah: w.ayah,
        word: corpusStartIndex(engine, w),
        ok: w.ok,
        ...(w.ok || w.heard?.trim() ? {} : { silent: true as const }),
      }));

    const toEvent = async (
      e: NativeReciteEvent,
    ): Promise<SttStreamEvent | null> => {
      if (!e.words) {
        return e.text === undefined
          ? null
          : { text: e.text, isFinal: e.isFinal };
      }
      const words = await toWords(e.words);
      if (words.length === 0 && !e.isFinal) return null;
      return {
        text: words.map((w) => w.word).join(" "),
        isFinal: e.isFinal,
        words,
        places: toPlaces(e.words),
        ...(e.tajweed ? { tajweed: e.tajweed } : {}),
        ...(e.at === undefined ? {} : { at: e.at }),
      };
    };

    let handles: PluginListenerHandle[] = [];
    const removeListeners = () => {
      handles.forEach((h) => void h.remove());
      handles = [];
    };

    let stopped = false;
    const stop = () => {
      if (stopped) return;
      stopped = true;
      removeListeners();
      void RafeeqRecite.stop().catch(() => undefined);
    };

    // The mic is closed and the last phrase is being graded: only its tajweed
    // changes and its time in the recording go through, since stopping never
    // reveals anything.
    let finishing = false;
    const finish = async () => {
      if (stopped || finishing) return;
      finishing = true;
      await RafeeqRecite.finish().catch(() => {
        // The mic must close all the same.
        if (!stopped) return RafeeqRecite.stop().catch(() => undefined);
      });
      await chain;
      // No native stop: another run may have begun.
      stopped = true;
      removeListeners();
    };

    // From here, not from the native start: a session cancelled while its
    // listeners are being added must not go on to open the mic.
    let cancel: () => void = () => undefined;
    const cancelled = new Promise<void>((resolve) => {
      cancel = () => {
        stop();
        resolve();
      };
    });
    cancelPending = cancel;

    let errored = false;
    // Events carry no run number, so until the native side has answered this
    // start they belong to an earlier run that is still finishing.
    let started = false;
    let chain: Promise<void> = Promise.resolve();

    const reportError = (message: string) => {
      if (stopped || errored || finishing) return;
      errored = true;
      console.log(`[recite-stream] ${engine} error`, logText(message));
      onError(message);
    };

    const micLost = (e: NativeReciteError) => {
      // A session pauses and goes on. When the app is left the page sees to that.
      if (record && e.code === "left") return;
      if (record && e.code === "interrupted") {
        if (!stopped && !finishing) options?.onMicTaken?.();
        return;
      }
      reportError(e.message);
    };

    const sendNotes = (e: NativeReciteEvent) => {
      const timed = e.at !== undefined && e.words;
      if (!e.tajweed && !timed) return;
      onEvent({
        text: "",
        isFinal: e.isFinal,
        ...(e.tajweed ? { tajweed: e.tajweed } : {}),
        ...(timed ? { at: e.at, places: toPlaces(timed) } : {}),
      });
    };

    // One promise chain keeps events and errors in arrival order across the
    // async corpus lookups, so a final queued before an error is sent first.
    const added = await Promise.all([
      RafeeqRecite.addListener("reciteEvent", (e) => {
        if (!started) return;
        if (e.tajweed) {
          const notes = e.tajweed.map((n) => `${n.surah}:${n.ayah}:${n.word} ${n.reason ?? "ok"}`);
          console.log(`[recite-stream] ${engine} notes`, notes.join(", "));
        }
        chain = chain.then(async () => {
          if (stopped || errored) return;
          if (finishing) return sendNotes(e);
          try {
            const event = await toEvent(e);
            if (!event || stopped) return;
            // It began while the words were looked up.
            if (finishing) return sendNotes(e);
            console.log(
              `[recite-stream] ${engine}`,
              event.isFinal ? "final" : "interim",
              logText(event.text),
            );
            onEvent(event);
          } catch (err) {
            console.log(`[recite-stream] ${engine} event failed`, logText(err));
            reportError("The Quran text could not be loaded.");
          }
        });
      }),
      RafeeqRecite.addListener("reciteHeard", () => {
        if (started && !stopped && !finishing) options?.onHeard?.();
      }),
      RafeeqRecite.addListener("reciteError", (e) => {
        chain = chain.then(() => micLost(e));
      }),
    ]);

    handles = added;
    if (stopped) {
      removeListeners();
      return { stop };
    }

    try {
      // After a cancel the native start rejects late; the race ignores it.
      await Promise.race([
        RafeeqRecite.start({
          engine,
          ...(nativeHint ? { hint: nativeHint } : {}),
          ...(record ? { record } : {}),
        }).then(() => {
          started = true;
        }),
        cancelled,
      ]);
    } catch (err) {
      stopped = true;
      removeListeners();
      throw err;
    } finally {
      if (cancelPending === cancel) cancelPending = null;
    }

    return { stop, finish };
  };
}
