/**
 * AWAY PAUSE — pauses a recite session while the phone keeps the microphone
 * from it: the app is out of sight, or a call has begun. It goes on in the same
 * recording once the app is back, or the call is over.
 */

import { useCallback, useEffect, useMemo, useRef } from "react";
import { onMicFree, recordingSupported } from "../../../services/audio/recitations.service";

/** After longer than this the session ends on return, and its review opens. */
export const AWAY_LIMIT_MS = 10 * 60_000;

interface Options {
  /** A session is on and its microphone has opened. The question for the
   *  microphone can hide the page too: that is not leaving. */
  isOn: () => boolean;
  /** Its microphone is off already, for an ayah that is heard. */
  isPaused: () => boolean;
  pause: () => void;
  resume: () => void;
  stop: () => void;
}

export interface AwayPause {
  /** The microphone is gone. Does nothing while already away. */
  leave: () => void;
  /** Asked to listen again: true while away, and then it is done on return. */
  defer: () => boolean;
  /** A new session begins. */
  forget: () => void;
}

export function useAwayPause(options: Options): AwayPause {
  const optionsRef = useRef(options);
  optionsRef.current = options;
  const awayRef = useRef<{ since: number; resume: boolean } | null>(null);

  const leave = useCallback(() => {
    const { isOn, isPaused, pause } = optionsRef.current;
    if (awayRef.current || !isOn()) return;
    const resume = !isPaused();
    awayRef.current = { since: Date.now(), resume };
    if (resume) pause();
  }, []);

  const comeBack = useCallback(() => {
    const away = awayRef.current;
    if (!away || document.visibilityState === "hidden") return;
    awayRef.current = null;
    const { isOn, resume, stop } = optionsRef.current;
    if (!isOn()) return;
    if (Date.now() - away.since > AWAY_LIMIT_MS) stop();
    else if (away.resume) resume();
  }, []);

  const defer = useCallback(() => {
    if (!awayRef.current) return false;
    awayRef.current.resume = true;
    return true;
  }, []);

  const forget = useCallback(() => {
    awayRef.current = null;
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== "hidden") comeBack();
      // Only where sessions are recorded: a hidden web tab still hears.
      else if (recordingSupported()) leave();
    };
    document.addEventListener("visibilitychange", onVisibility);
    const removeMicFree = recordingSupported() ? onMicFree(comeBack) : undefined;
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      removeMicFree?.();
    };
  }, [comeBack, leave]);

  return useMemo(() => ({ leave, defer, forget }), [leave, defer, forget]);
}
