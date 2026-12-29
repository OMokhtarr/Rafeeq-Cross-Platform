/**
 * RECORDING NOTE — says once, before the first session that is recorded, that
 * the recitation is recorded and stays on the phone.
 */

import { useCallback, useRef, useState } from "react";
import { recordingSupported } from "../../../core/services/audio/recitations.service";

const KEY = "rafiq_recite_recording_note_v1";

function seen(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export function useRecordingNote() {
  const [open, setOpen] = useState(false);
  const startRef = useRef<() => void>(() => {});

  /** Runs `start`, after the note the first time. */
  const before = useCallback((start: () => void) => {
    if (!recordingSupported() || seen()) {
      start();
      return;
    }
    startRef.current = start;
    setOpen(true);
  }, []);

  const accept = useCallback(() => {
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      // Storage unavailable: the note is shown again next time.
    }
    setOpen(false);
    startRef.current();
  }, []);

  const cancel = useCallback(() => setOpen(false), []);

  return { open, before, accept, cancel };
}
