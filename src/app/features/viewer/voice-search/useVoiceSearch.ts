/**
 * One voice search: opens the mic with Tasmee, waits for it to place the
 * recitation, closes the mic and looks the verse up.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import {
  cancelPendingOnDeviceStart,
  openOnDeviceStream,
} from "../../../core/services/audio/stt/ondevice.adapter";
import type { SttStreamHandle } from "../../../core/services/audio/stt/types";
import {
  searchQuran,
  type SearchResult,
} from "../../../core/services/data/quran.service";
import { createPlaceFinder, type VersePlace } from "./voice-search-place";

/** How long the mic stays open without a verse. */
export const LISTEN_LIMIT_MS = 30_000;
/** When the panel asks for more: the engine never says a phrase is shared. */
export const KEEP_RECITING_MS = 10_000;

export type VoiceSearchState =
  | { status: "idle" }
  | { status: "starting" }
  | { status: "listening"; keepReciting: boolean }
  | { status: "found"; result: SearchResult }
  | { status: "not-found" }
  | { status: "error"; reason: "mic-denied" | "failed" };

/** Tasmee runs in the phone apps only. */
export const voiceSearchSupported = () => Capacitor.getPlatform() !== "web";

const isMicDenied = (err: unknown) =>
  (err as { code?: string } | null)?.code === "mic-denied";

export function useVoiceSearch() {
  const [state, setState] = useState<VoiceSearchState>({ status: "idle" });
  /** Bumped whenever a session ends, so its late events are ignored. */
  const sessionRef = useRef(0);
  const handleRef = useRef<SttStreamHandle | null>(null);
  const finderRef = useRef(createPlaceFinder());
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const activeRef = useRef(false);

  /** Closes the mic and drops whatever the session still had to say. */
  const close = useCallback(() => {
    sessionRef.current += 1;
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    if (!activeRef.current) return;
    activeRef.current = false;
    handleRef.current?.stop();
    handleRef.current = null;
    cancelPendingOnDeviceStart();
  }, []);

  /** Closes the mic and shows `place`, or that nothing was found. */
  const settle = useCallback(
    async (place: VersePlace | null) => {
      close();
      const session = sessionRef.current;
      if (!place) return setState({ status: "not-found" });
      let next: VoiceSearchState = { status: "error", reason: "failed" };
      try {
        const [result] = await searchQuran(`${place.surah}:${place.ayah}`);
        if (result) next = { status: "found", result };
      } catch (err) {
        console.error("[VoiceSearch] verse lookup failed", err);
      }
      if (session === sessionRef.current) setState(next);
    },
    [close],
  );

  const start = useCallback(async () => {
    close();
    const session = sessionRef.current;
    const isCurrent = () => session === sessionRef.current;
    const finder = createPlaceFinder();
    finderRef.current = finder;
    activeRef.current = true;
    setState({ status: "starting" });

    const fail = (reason: "mic-denied" | "failed") => {
      close();
      setState({ status: "error", reason });
    };

    try {
      const handle = await openOnDeviceStream("tasmee")(
        (event) => {
          if (!isCurrent()) return;
          const place = finder.hear(event.places ?? []);
          if (place) void settle(place);
        },
        () => {
          if (isCurrent()) fail("failed");
        },
      );
      if (!isCurrent()) return handle.stop();
      handleRef.current = handle;
      setState({ status: "listening", keepReciting: false });
      timersRef.current = [
        setTimeout(
          () => setState({ status: "listening", keepReciting: true }),
          KEEP_RECITING_MS,
        ),
        setTimeout(() => void settle(finder.finish()), LISTEN_LIMIT_MS),
      ];
    } catch (err) {
      if (isCurrent()) fail(isMicDenied(err) ? "mic-denied" : "failed");
    }
  }, [close, settle]);

  /** Closes the mic and leaves voice search. */
  const reset = useCallback(() => {
    close();
    setState({ status: "idle" });
  }, [close]);

  /** The Stop button: shows a verse that was only waiting for more words. */
  const stop = useCallback(() => {
    const place = finderRef.current.finish();
    if (place) void settle(place);
    else reset();
  }, [reset, settle]);

  /** The page or the app went out of sight: a result already shown stays. */
  const leave = useCallback(() => {
    if (activeRef.current) reset();
  }, [reset]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") leave();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      close();
    };
  }, [close, leave]);

  return { state, start, stop, reset, leave };
}
