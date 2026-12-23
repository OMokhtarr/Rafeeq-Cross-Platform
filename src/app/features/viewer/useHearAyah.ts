/**
 * HEAR AYAH — plays one ayah in the middle of a recite session.
 *
 * The microphone is off from the tap until the ayah ends (or is stopped, or
 * fails to play), so recite mode never hears the reciter's voice as the
 * user's. The session keeps its place and its red words.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useAudioPlayer } from "../../core/hooks/useAudioPlayer";
import { getCachedOrDownload } from "../../core/services/audio/audio-cache.service";

interface HearAyahOptions {
  /** A recite session is running (its microphone on, or paused by this hook). */
  recording: boolean;
  reciter: string;
  pauseListening: () => void;
  resumeListening: () => void;
  onError: () => void;
}

export function useHearAyah({
  recording,
  reciter,
  pauseListening,
  resumeListening,
  onError,
}: HearAyahOptions) {
  const { play, stop: stopAudio, isPlaying } = useAudioPlayer();
  const [loading, setLoading] = useState(false);
  // Holding the microphone off. Each hear() gets a number, so a slow download
  // that was stopped meanwhile cannot start playing.
  const holdingRef = useRef(false);
  const requestRef = useRef(0);
  const urlRef = useRef<string | null>(null);

  const silence = useCallback(() => {
    requestRef.current += 1;
    setLoading(false);
    stopAudio();
    if (urlRef.current?.startsWith("blob:")) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  }, [stopAudio]);

  const finish = useCallback(() => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    silence();
    resumeListening();
  }, [resumeListening, silence]);

  const hear = useCallback(
    async (sura: number, aya: number) => {
      if (holdingRef.current) return;
      holdingRef.current = true;
      const request = ++requestRef.current;
      pauseListening();
      setLoading(true);
      try {
        const url = await getCachedOrDownload(reciter, sura, aya);
        if (request !== requestRef.current) return;
        urlRef.current = url;
        await play(`${sura}:${aya}`, url);
        if (request === requestRef.current) setLoading(false);
      } catch {
        if (request !== requestRef.current) return;
        onError();
        finish();
      }
    },
    [finish, onError, pauseListening, play, reciter],
  );

  // The ayah ended by itself.
  const wasPlayingRef = useRef(false);
  useEffect(() => {
    const ended = wasPlayingRef.current && !isPlaying;
    wasPlayingRef.current = isPlaying;
    if (ended) finish();
  }, [isPlaying, finish]);

  // The session ended under it: go quiet, and leave the microphone alone.
  useEffect(() => {
    if (recording || !holdingRef.current) return;
    holdingRef.current = false;
    silence();
  }, [recording, silence]);

  return { hear, stop: finish, loading, active: loading || isPlaying };
}
