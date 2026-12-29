/**
 * HEAR AYAH — plays one ayah in the middle of a recite session, or from the
 * review after it.
 *
 * The microphone is off from the tap until the ayah ends (or is stopped, or
 * fails to play), so recite mode never hears the reciter's voice as the
 * user's. The session keeps its place and its red words. In the review no
 * microphone is on, and none is turned on.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useAudioPlayer } from "../../core/hooks/useAudioPlayer";
import { getCachedOrDownload } from "../../core/services/audio/audio-cache.service";

interface HearAyahOptions {
  /** A recite session is running (its microphone on, or paused by this hook). */
  recording: boolean;
  /** The review of a finished recording is open. */
  reviewing?: boolean;
  reciter: string;
  pauseListening: () => void;
  resumeListening: () => void;
  onError: () => void;
}

export function useHearAyah({
  recording,
  reviewing = false,
  reciter,
  pauseListening,
  resumeListening,
  onError,
}: HearAyahOptions) {
  const { play, stop: stopAudio, isPlaying } = useAudioPlayer();
  const [loading, setLoading] = useState(false);
  // An ayah is loading or playing, with the microphone off. Each hear() gets a number, so a slow download
  // that was stopped meanwhile cannot start playing.
  const holdingRef = useRef(false);
  const requestRef = useRef(0);
  const urlRef = useRef<string | null>(null);
  const wasPlayingRef = useRef(false);

  const silence = useCallback(() => {
    requestRef.current += 1;
    // Stopped, not ended by itself.
    wasPlayingRef.current = false;
    setLoading(false);
    stopAudio();
    if (urlRef.current?.startsWith("blob:")) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
  }, [stopAudio]);

  const finish = useCallback(() => {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    silence();
    if (recording) resumeListening();
  }, [recording, resumeListening, silence]);

  const hear = useCallback(
    async (sura: number, aya: number) => {
      if (holdingRef.current) {
        // The review has a button for every ayah: the new one takes over.
        if (recording) return;
        silence();
      }
      holdingRef.current = true;
      const request = ++requestRef.current;
      if (recording) pauseListening();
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
    [finish, onError, pauseListening, play, reciter, recording, silence],
  );

  // The ayah ended by itself.
  useEffect(() => {
    const ended = wasPlayingRef.current && !isPlaying;
    wasPlayingRef.current = isPlaying;
    if (ended) finish();
  }, [isPlaying, finish]);

  // The session ended or the review closed under it: go quiet, and leave the
  // microphone alone. A session can end straight into its review.
  const wasRecordingRef = useRef(recording);
  useEffect(() => {
    const ended = wasRecordingRef.current && !recording;
    wasRecordingRef.current = recording;
    if (recording || (reviewing && !ended) || !holdingRef.current) return;
    holdingRef.current = false;
    silence();
  }, [recording, reviewing, silence]);

  return { hear, stop: finish, loading, active: loading || isPlaying };
}
