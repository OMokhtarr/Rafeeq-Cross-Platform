/**
 * ON-DEVICE STT ADAPTER
 *
 * Wraps the native `RafeeqRecite` plugin in the shared `OpenStream` contract.
 * Tasmee and Tilawa report which Qur'an word they heard rather than a
 * transcript, so each reported word is mapped back to its corpus word and
 * the words are sent as if they were the transcript. A word the engine
 * graded wrong is sent as what it heard, or as MISMATCH_WORD when it heard
 * nothing usable, so the aligner counts it as a mistake.
 */

import { getCorpusAyahWords } from "../../data/quran.service";
import { logText } from "./log-text";
import {
  MISMATCH_WORD,
  corpusIndexToEngine,
  corpusWordsFor,
} from "./ondevice-words";
import type { NativeReciteEvent, NativeWord } from "./ondevice.plugin";
import { RafeeqRecite } from "./ondevice.plugin";
import type { ReciteEngine } from "./recite-engine.setting";
import type { OpenStream, SttStreamEvent, SttWord } from "./types";

type Engine = Exclude<ReciteEngine, "soniox">;
type Hint = { surah: number; ayah: number; word: number };
type WordEngine = Exclude<Engine, "tajweedformer">;

export function openOnDeviceStream(engine: Engine): OpenStream {
  return async (onEvent, onError, options) => {
    const hint = options?.hint;
    // Only Tasmee and Tilawa report word positions; TajweedFormer ignores it.
    const nativeHint: Hint | undefined =
      hint && engine !== "tajweedformer"
        ? {
            ...hint,
            word: corpusIndexToEngine(engine, hint.surah, hint.ayah, hint.word),
          }
        : hint;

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

    const beforeHint = (w: NativeWord) =>
      !!nativeHint &&
      w.surah === nativeHint.surah &&
      (w.ayah < nativeHint.ayah ||
        (w.ayah === nativeHint.ayah && w.word < nativeHint.word));

    const toWords = async (
      native: NativeWord[],
      wordEngine: WordEngine,
    ): Promise<SttWord[]> => {
      const out: SttWord[] = [];
      for (const w of native) {
        if (beforeHint(w)) continue;
        const corpus = corpusWordsFor(
          wordEngine,
          w,
          await ayahWords(w.surah, w.ayah),
        );
        if (corpus.length === 0) continue;
        if (w.ok) {
          for (const word of corpus) out.push({ word, confidence: 1 });
        } else {
          const heard = w.heard?.trim();
          out.push({ word: heard || MISMATCH_WORD, confidence: 1 });
        }
      }
      return out;
    };

    const toEvent = async (
      e: NativeReciteEvent,
    ): Promise<SttStreamEvent | null> => {
      if (engine === "tajweedformer" || !e.words) {
        return e.text === undefined
          ? null
          : { text: e.text, isFinal: e.isFinal };
      }
      const words = await toWords(e.words, engine);
      if (words.length === 0 && !e.isFinal) return null;
      return {
        text: words.map((w) => w.word).join(" "),
        isFinal: e.isFinal,
        words,
      };
    };

    let stopped = false;
    let errored = false;
    let chain: Promise<void> = Promise.resolve();

    const handles = await Promise.all([
      RafeeqRecite.addListener("reciteEvent", (e) => {
        // One promise chain keeps events in arrival order across the async
        // corpus lookups.
        chain = chain.then(async () => {
          if (stopped) return;
          try {
            const event = await toEvent(e);
            if (!event || stopped) return;
            console.log(
              `[recite-stream] ${engine}`,
              event.isFinal ? "final" : "interim",
              logText(event.text),
            );
            onEvent(event);
          } catch (err) {
            console.log(`[recite-stream] ${engine} event failed`, logText(err));
          }
        });
      }),
      RafeeqRecite.addListener("reciteError", (e) => {
        if (stopped || errored) return;
        errored = true;
        console.log(`[recite-stream] ${engine} error`, logText(e.message));
        onError(e.message);
      }),
      RafeeqRecite.addListener("reciteProgress", () => undefined),
    ]);

    const removeListeners = () => {
      handles.forEach((h) => void h.remove());
    };

    try {
      await RafeeqRecite.start({
        engine,
        ...(nativeHint ? { hint: nativeHint } : {}),
      });
    } catch (err) {
      stopped = true;
      removeListeners();
      throw err;
    }

    return {
      stop: () => {
        if (stopped) return;
        stopped = true;
        removeListeners();
        void RafeeqRecite.stop().catch(() => undefined);
      },
    };
  };
}
