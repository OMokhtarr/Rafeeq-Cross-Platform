/**
 * PLAYBACK QUEUE HOOK
 *
 * Sequenced ayah‑by‑ayah audio playback for the Playback Settings screen.
 * Owns a single shared <audio> element, walks through `queue` (an array of
 * "sura:aya" keys), and honors:
 *   - playbackRate
 *   - repeatVerse  (1..20 | "loop")
 *   - repeatRange  (1..20 | "loop")
 *   - verseGap     (silence after every play of a verse, so the listener can repeat it)
 *
 * Audio URLs are resolved through the audio‑cache service. Cached blobs
 * play instantly while uncached verses are downloaded on‑the‑fly. When a
 * range is started, all uncached verses in the range are downloaded in the
 * background so subsequent verses play without delay.
 *
 * The `ended` event is manually re‑bound after every `play()` to guarantee
 * automatic advance to the next verse.
 *
 * Sessions are recorded (with the queue) so they can be resumed later.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Capacitor } from "@capacitor/core";
import {
  getCachedOrDownload,
  downloadAndCache,
  hasCached,
} from "../services/audio/audio-cache.service";
import {
  getRangeDurations,
  type RangeDurations,
} from "../services/audio/audio-duration.service";
import { getSurahNameIn } from "../services/data/metadata.service";
import type { Lang } from "../i18n/strings";
import {
  isNativeOutput,
  nativePlayVerse,
  nativeBismillahIntro,
  nativePause as nativeOutPause,
  nativeStop as nativeOutStop,
  nativeResume as nativeOutResume,
  nativeSeek as nativeOutSeek,
  nativeSetSpeed as nativeOutSetSpeed,
  nativeSetVerseGap as nativeOutSetVerseGap,
  nativeGetState as nativeOutGetState,
  nativeHandOver,
  dropPendingVerse,
  pushNativeQueue,
  pushVerseDurations,
  resolveNativeQueue,
} from "../services/audio/native-audio-output";
import { recordRecitationSession } from "../services/storage/recitation-history.service";

export type RepeatMode = number | "loop";

/** Silence after every play of a verse: seconds (0 = none), or "ayah" for as long as the verse
 *  itself took, so the listener has time to repeat it after the reciter. */
export type VerseGap = number | "ayah";

/**
 * How long the silence after a verse lasts, in wall-clock ms. A fixed gap ignores the playback
 * speed; an "ayah" gap lasts as long as the verse took to play at that speed.
 */
export function verseGapMs(gap: VerseGap, verseDurationSec: number, rate: number): number {
  if (gap === "ayah") {
    if (!Number.isFinite(verseDurationSec) || verseDurationSec <= 0) return 0;
    return Math.round((verseDurationSec * 1000) / (rate > 0 ? rate : 1));
  }
  return gap > 0 ? Math.round(gap * 1000) : 0;
}

export interface VerseKey {
  sura: number;
  aya: number;
}

export interface PlaybackState {
  currentIndex: number;
  currentVerse: string | null;
  isPlaying: boolean;
  isLoading: boolean;
  error: string | null;
  verseRepeatCount: number;
  rangePassCount: number;
  positionMs: number;
  durationMs: number;
  repeatPageActive: boolean;
}

export interface PlaybackControls {
  state: PlaybackState;
  queue: VerseKey[];
  start: (queue: VerseKey[]) => Promise<void>;
  /**
   * Adopt an in-progress native (Android) playback on cold-start handoff: the native
   * ExoPlayer is already playing `queue[startIndex]`, so this syncs JS state to that
   * index WITHOUT reloading/restarting the track, then arms progression for the rest.
   */
  startAt: (queue: VerseKey[], startIndex: number) => Promise<void>;
  /**
   * Attach a brand-new brain (the app was closed, then reopened) to the session native is still
   * holding. Native keeps the audio it has loaded, so nothing is reloaded or restarted. Ignored
   * if this brain already owns a queue, unless `replace` is set.
   */
  adoptNative: (session: {
    queue: VerseKey[];
    index: number;
    positionMs: number;
    playing: boolean;
    repeatRange: RepeatMode;
    /** Native could name this queue but not build its urls; resolve them so it can carry on
     *  by itself if the app is closed again. */
    needsUrls: boolean;
    /** Take it also in place of a queue this brain already owns (iOS, where native continues by
     *  itself whenever the app is off screen). */
    replace?: boolean;
    /** The native player's repeat of each verse, and which of those plays this is. */
    repeatVerse?: RepeatMode;
    versePlay?: number;
  }) => void;
  pause: () => void;
  resume: () => Promise<void>;
  stop: () => void;
  next: () => void;
  prev: () => void;
  jumpToIndex: (index: number) => void;
  seekToMs: (positionMs: number) => void;
  /**
   * Called when the native ExoPlayer reports the current track finished (Android).
   * Applies the same repeat/range/page progression the <audio> 'ended' event drives.
   */
  notifyTrackEnded: () => void;
  /**
   * Called ~1×/sec by the native ExoPlayer (Android) with the current verse's position
   * and duration in ms. Updates the in-app slider (range position = elapsed prior verses
   * + this verse's position) and learns verse durations to build the range total.
   */
  notifyNativePosition: (
    perVersePositionMs: number,
    perVerseDurationMs: number,
    tickIndex: number,
  ) => void;
  /** Sync the in-app play/pause button to ExoPlayer's real state (Android) — e.g. when
   * the user pauses/plays from the notification. */
  notifyNativePlaying: (playing: boolean) => void;
  setRepeatPageRange: (range: { first: number; last: number } | null) => void;
  setPlaybackRate: (rate: number) => void;
  getPlaybackRate: () => number;
  setReciter: (reciter: string) => void;
  getReciter: () => string;
  setRepeatVerse: (mode: RepeatMode) => void;
  setRepeatRange: (mode: RepeatMode) => void;
  setVerseGap: (gap: VerseGap) => void;
  getRepeatVerse: () => RepeatMode;
  /** Current range-repeat mode (1..20 | "loop"), read for syncing native fallback behavior. */
  getRepeatRange: () => RepeatMode;
  /** Full range passes still to play, INCLUDING the one currently in progress. Returns -1 for
   *  "loop" (infinite). Lets the native stall fallback stop a finite Nx range after exactly N
   *  passes even while the phone is locked. */
  getRangeRemainingPasses: () => number;
  resumeSession: (session: {
    queue: VerseKey[];
    verseKey: string;
    elapsedSeconds: number;
    reciter: string;
  }) => Promise<void>;
  /** After the WebView was frozen (phone locked) while native kept advancing the range, re-sync
   *  the brain to native's actual position so playback continues from there, not the lock point. */
  syncFromNative: (opts?: { afterStall?: boolean }) => Promise<void>;
}

export interface UsePlaybackQueueOptions {
  reciter: string;
  playbackRate?: number;
  repeatVerse?: RepeatMode;
  repeatRange?: RepeatMode;
  verseGap?: VerseGap;
  /**
   * Called when the queue finishes naturally with no remaining repeat passes (i.e. the
   * surah ended and the user is NOT looping it). Return true if continuation was handled
   * (e.g. the next surah was started) so the hook does NOT stop; return false/undefined to
   * let the hook stop(). Surah-level knowledge (verse counts, next-surah) lives in the
   * caller (PlaybackContext), not here.
   */
  onQueueEnded?: () => boolean;
  /** The app's language, which names the surah on the playback card and in the car. */
  lang?: Lang;
}

/** Max time start() waits for range durations before playing anyway. */
const DURATIONS_WAIT_MS = 2500;

const INITIAL_STATE: PlaybackState = {
  currentIndex: -1,
  currentVerse: null,
  isPlaying: false,
  isLoading: false,
  error: null,
  verseRepeatCount: 0,
  rangePassCount: 0,
  positionMs: 0,
  durationMs: 0,
  repeatPageActive: false,
};


/** The page's own media card. Null on iOS, where the native player fills the lock screen and
 *  listens to its buttons, and the WebView would compete for both. */
function pageMediaSession(): MediaSession | null {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return null;
  return Capacitor.getPlatform() === "ios" ? null : navigator.mediaSession;
}

function setMediaPlaybackState(playbackState: MediaSessionPlaybackState) {
  const session = pageMediaSession();
  if (session) session.playbackState = playbackState;
}

export function usePlaybackQueue(
  initial: UsePlaybackQueueOptions,
): PlaybackControls {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const queueRef = useRef<VerseKey[]>([]);
  const indexRef = useRef(0);
  const verseRepeatCountRef = useRef(0);
  const rangePassCountRef = useRef(0);

  const isLoadingRef = useRef(false);
  const reciterRef = useRef(initial.reciter);
  const currentVerseKeyRef = useRef<string | null>(null);
  const playbackRateRef = useRef(initial.playbackRate ?? 1);
  const repeatVerseRef = useRef<RepeatMode>(initial.repeatVerse ?? 1);
  const repeatRangeRef = useRef<RepeatMode>(initial.repeatRange ?? 1);
  const repeatPageRangeRef = useRef<{ first: number; last: number } | null>(null);
  const verseGapRef = useRef<VerseGap>(initial.verseGap ?? 0);
  // The silence after a verse (web <audio> only; in the apps the native player plays it). While it
  // runs, gapNextRef holds what comes after it, and a pause keeps it there for resume.
  const gapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gapNextRef = useRef<(() => void) | null>(null);
  const onQueueEndedRef = useRef<UsePlaybackQueueOptions["onQueueEnded"]>(
    initial.onQueueEnded,
  );
  onQueueEndedRef.current = initial.onQueueEnded;
  const langRef = useRef<Lang>(initial.lang ?? "ar");
  langRef.current = initial.lang ?? "ar";

  const currentBlobUrlRef = useRef<string | null>(null);
  const prefetchAbortRef = useRef<AbortController | null>(null);

  // Accumulated elapsed seconds from all completed verses in the current range pass
  const elapsedBeforeCurrentVerseRef = useRef(0);
  // Known durations per verse index, filled as each verse loads
  const verseDurationsRef = useRef<Record<number, number>>({});
  // Estimated total duration of the range (sum of known verse durations)
  const totalRangeDurationRef = useRef(0);
  // Last per-verse duration reported by ExoPlayer — fallback for advance() when
  // the verse ended before its duration was stored in verseDurationsRef.
  const lastNativeVerseDurationSecRef = useRef(0);
  // True while transitioning between verses on native — suppresses the spurious
  // "paused" event ExoPlayer fires between tracks.
  const isVerseTransitioningRef = useRef(false);
  const nativePlayingPauseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const [state, setState] = useState<PlaybackState>(INITIAL_STATE);
  const [activeQueue, setActiveQueue] = useState<VerseKey[]>([]);

  // Ref to store the playIndex function to break circular dependency
  const playIndexRef = useRef<(idx: number) => Promise<void>>(async () => {});
  // Same for syncFromNative, which start() needs but which is defined after it.
  const syncFromNativeRef = useRef<PlaybackControls["syncFromNative"]>(async () => {});

  const ensureEl = useCallback((): HTMLAudioElement => {
    if (audioRef.current) return audioRef.current;

    const el = new Audio();
    el.preload = "auto";
    el.playbackRate = playbackRateRef.current;

    // Attach state‑updating listeners — ignore events that fire during
    // verse transitions (isLoading true) to prevent play/pause icon flicker.
    el.addEventListener("pause", () =>
      setState((s) =>
        s.isPlaying && !s.isLoading ? { ...s, isPlaying: false } : s,
      ),
    );
    el.addEventListener("play", () =>
      setState((s) => (s.isPlaying ? s : { ...s, isPlaying: true })),
    );
    el.addEventListener("error", () =>
      setState((s) => ({
        ...s,
        isPlaying: false,
        isLoading: false,
        error: "audio error",
      })),
    );
    el.addEventListener("durationchange", () => {
      const dur = el.duration;
      if (!isFinite(dur) || dur <= 0) return;
      const idx = indexRef.current;
      const prev = verseDurationsRef.current[idx] ?? 0;
      // Only update the total if the duration changed (e.g. first time, or correction).
      // The prefetch probe may have already stored this verse's duration; avoid double-counting.
      if (Math.abs(dur - prev) < 0.01) return;
      verseDurationsRef.current[idx] = dur;
      totalRangeDurationRef.current = Math.max(
        0,
        totalRangeDurationRef.current - prev + dur,
      );
      setState((s) => ({
        ...s,
        durationMs: Math.round(totalRangeDurationRef.current * 1000),
      }));
    });
    el.addEventListener("timeupdate", () => {
      if (isLoadingRef.current) return;
      const rangePos = elapsedBeforeCurrentVerseRef.current + el.currentTime;
      setState((s) => ({ ...s, positionMs: Math.round(rangePos * 1000) }));
    });

    audioRef.current = el;
    return el;
  }, []);

  const updateMediaSession = useCallback(
    (verseKey: string, playing: boolean) => {
      const session = pageMediaSession();
      if (!session) return;
      const [s, a] = verseKey.split(":");
      try {
        session.metadata = new MediaMetadata({
          title: `سورة ${s} — آية ${a}`,
          artist: "رفيق",
          album: "القرآن الكريم",
          artwork: [
            { src: "/images/rafeeq.png", sizes: "512x512", type: "image/png" },
          ],
        });
        session.playbackState = playing ? "playing" : "paused";
        const el = audioRef.current;
        const totalDuration = totalRangeDurationRef.current;
        if (
          el &&
          isFinite(el.duration) &&
          el.duration > 0 &&
          totalDuration > 0
        ) {
          const rangePosition =
            elapsedBeforeCurrentVerseRef.current + el.currentTime;
          session.setPositionState({
            duration: totalDuration,
            playbackRate: el.playbackRate,
            position: Math.min(rangePosition, totalDuration),
          });
        }
      } catch {
        /* ignore */
      }
    },
    [],
  );

  const releaseCurrentBlob = useCallback(() => {
    if (currentBlobUrlRef.current) {
      try {
        URL.revokeObjectURL(currentBlobUrlRef.current);
      } catch {}
      currentBlobUrlRef.current = null;
    }
  }, []);

  const cancelGap = useCallback(() => {
    if (gapTimerRef.current) clearTimeout(gapTimerRef.current);
    gapTimerRef.current = null;
    gapNextRef.current = null;
  }, []);

  /** Pause a running gap, keeping what comes after it. False when no gap is running. */
  const pauseGap = useCallback((): boolean => {
    if (!gapNextRef.current) return false;
    if (gapTimerRef.current) clearTimeout(gapTimerRef.current);
    gapTimerRef.current = null;
    return true;
  }, []);

  /** End a gap now (a resume during it) and carry on. False when no gap was waiting. */
  const finishGap = useCallback((): boolean => {
    const next = gapNextRef.current;
    if (!next) return false;
    cancelGap();
    next();
    return true;
  }, [cancelGap]);

  const stop = useCallback(() => {
    cancelGap();
    prefetchAbortRef.current?.abort();
    if (isNativeOutput()) {
      if (currentVerseKeyRef.current) {
        recordRecitationSession(
          currentVerseKeyRef.current,
          0,
          reciterRef.current,
          queueRef.current.length > 0 ? queueRef.current : undefined,
        );
      }
      // A real stop, not a pause: a paused track is resumable, so a reopened app would adopt it.
      nativeOutStop();
    } else {
      const el = audioRef.current;
      if (el && currentVerseKeyRef.current) {
        recordRecitationSession(
          currentVerseKeyRef.current,
          el.currentTime,
          reciterRef.current,
          queueRef.current.length > 0 ? queueRef.current : undefined,
        );
        el.pause();
        el.removeAttribute("src");
        el.load();
      }
    }
    releaseCurrentBlob();
    currentVerseKeyRef.current = null;
    queueRef.current = [];
    indexRef.current = 0;
    verseRepeatCountRef.current = 0;
    rangePassCountRef.current = 0;
    elapsedBeforeCurrentVerseRef.current = 0;
    verseDurationsRef.current = {};
    totalRangeDurationRef.current = 0;
    lastNativeVerseDurationSecRef.current = 0;
    isVerseTransitioningRef.current = false;
    try {
      setMediaPlaybackState("none");
    } catch {}
    setState({ ...INITIAL_STATE, positionMs: 0, durationMs: 0 });
    setActiveQueue([]);
  }, [releaseCurrentBlob, cancelGap]);

  // advance logic – defined before playIndex, using the ref
  const advance = useCallback(() => {
    const queue = queueRef.current;
    if (queue.length === 0) {
      stop();
      return;
    }
    const repeatVerse = repeatVerseRef.current;
    const verseTarget =
      repeatVerse === "loop"
        ? Number.POSITIVE_INFINITY
        : Math.max(1, repeatVerse);
    if (verseRepeatCountRef.current < verseTarget) {
      void playIndexRef.current(indexRef.current);
      return;
    }
    verseRepeatCountRef.current = 0;
    const nextIdx = indexRef.current + 1;

    // If repeat-page is active and we just finished the last verse of the page,
    // loop back to the first verse of the page.
    const pageRange = repeatPageRangeRef.current;
    if (pageRange !== null && indexRef.current >= pageRange.last) {
      let elapsed = 0;
      for (let i = 0; i < pageRange.first; i++) {
        elapsed += verseDurationsRef.current[i] ?? 0;
      }
      elapsedBeforeCurrentVerseRef.current = elapsed;
      isVerseTransitioningRef.current = true;
      void playIndexRef.current(pageRange.first);
      return;
    }

    if (nextIdx < queue.length) {
      // Advance elapsed by the completed verse's known duration; fall back to the last
      // ExoPlayer-reported duration so the position never jumps to 0 between verses.
      const knownDur = verseDurationsRef.current[indexRef.current];
      elapsedBeforeCurrentVerseRef.current +=
        knownDur != null && knownDur > 0
          ? knownDur
          : lastNativeVerseDurationSecRef.current;
      isVerseTransitioningRef.current = true;
      void playIndexRef.current(nextIdx);
      return;
    }
    rangePassCountRef.current += 1;
    const repeatRange = repeatRangeRef.current;
    const rangeTarget =
      repeatRange === "loop"
        ? Number.POSITIVE_INFINITY
        : Math.max(1, repeatRange);
    if (rangePassCountRef.current < rangeTarget) {
      // Loop back to start — reset position to beginning of range
      elapsedBeforeCurrentVerseRef.current = 0;
      isVerseTransitioningRef.current = true;
      void playIndexRef.current(0);
      return;
    }
    // A FINITE repeat (1×/2×/3×) has played its chosen number of times — STOP here. The user
    // asked for exactly this range, this many times; do NOT auto-advance into the next surah.
    // Only "loop" continues (infinitely), and it never reaches this branch. onQueueEnded (the
    // auto-next-surah continuation) is therefore intentionally NOT called for a finite count.
    if (repeatRange !== "loop") {
      stop();
      return;
    }
    // (Unreachable for "loop" — it loops above — but kept for safety.) Give the caller a chance
    // to continue; if it doesn't, stop.
    if (onQueueEndedRef.current?.()) return;
    stop();
  }, [stop]);

  // A verse ended on the <audio> element: hold the silence the user chose, then advance. It still
  // counts as playing (the element fired "pause" just before "ended").
  const advanceAfterGap = useCallback(() => {
    const el = audioRef.current;
    const ms = verseGapMs(verseGapRef.current, el?.duration ?? 0, playbackRateRef.current);
    if (ms <= 0) {
      advance();
      return;
    }
    cancelGap();
    setState((s) => (s.isPlaying ? s : { ...s, isPlaying: true }));
    gapNextRef.current = advance;
    gapTimerRef.current = setTimeout(() => {
      finishGap();
    }, ms);
  }, [advance, cancelGap, finishGap]);

  const endedHandlerRef = useRef<(() => void) | null>(null);

  const bindEnded = useCallback(() => {
    const el = audioRef.current;
    if (!el) return;
    if (endedHandlerRef.current) {
      el.removeEventListener("ended", endedHandlerRef.current);
    }
    const handler = () => advanceAfterGap();
    endedHandlerRef.current = handler;
    el.addEventListener("ended", handler);
  }, [advanceAfterGap]);

  const playIndex = useCallback(
    async (idx: number) => {
      const queue = queueRef.current;
      if (idx < 0 || idx >= queue.length) {
        stop();
        return;
      }
      // Whatever asked for this verse (a skip, a jump, the gap itself) replaces a pending gap.
      cancelGap();
      const { sura, aya } = queue[idx];
      const verseKey = `${sura}:${aya}`;
      indexRef.current = idx;
      currentVerseKeyRef.current = verseKey;

      // Keep Media Session in "playing" state throughout verse transitions
      // so the notification never shows a paused state between verses
      try {
        setMediaPlaybackState("playing");
      } catch {}

      isLoadingRef.current = true;
      setState((s) => ({
        ...s,
        currentIndex: idx,
        currentVerse: verseKey,
        // Seed the cumulative position to this verse's start (sum of all prior verses) NOW,
        // so the notification's position is correct the instant the verse-change sync fires.
        // Without this it briefly shows the PREVIOUS verse's last position (the new verse's
        // first native tick hasn't arrived yet), making the bar appear to reset/jump.
        positionMs: Math.round(elapsedBeforeCurrentVerseRef.current * 1000),
        isLoading: true,
        error: null,
        verseRepeatCount: verseRepeatCountRef.current + 1,
        rangePassCount: rangePassCountRef.current,
      }));

      // ── Native output path ────────────────────────────────────────────────
      // ExoPlayer plays the resolved file; the JS brain keeps progression. We do
      // NOT touch the <audio> element here. Advancing to the next verse happens via
      // the 'nativeTrackEnded' carAction (wired in PlaybackContext → advance()).
      if (isNativeOutput()) {
        try {
          const surahName = getSurahNameIn(sura, langRef.current);
          const versePlay = verseRepeatCountRef.current + 1;
          const played = await nativePlayVerse(
            reciterRef.current,
            sura,
            aya,
            idx,
            surahName,
            versePlay,
          );
          // Another verse took over while this one downloaded; that one sets the state.
          if (played === "superseded") return;
          // Set, not added to: unlocking re-syncs twice, and both load this same play of the verse.
          if (indexRef.current === idx) verseRepeatCountRef.current = versePlay;
          isLoadingRef.current = false;
          updateMediaSession(verseKey, true);
          setState((s) => ({
            ...s,
            isPlaying: true,
            isLoading: false,
            verseRepeatCount: verseRepeatCountRef.current,
          }));
          // Prefetch next verse's file so the transition is gapless.
          const nextIdx2 = idx + 1;
          if (nextIdx2 < queue.length) {
            const { sura: ns, aya: na } = queue[nextIdx2];
            downloadAndCache(reciterRef.current, ns, na).catch(() => {});
          }
        } catch (err) {
          isLoadingRef.current = false;
          const message = err instanceof Error ? err.message : "playback failed";
          setState((s) => ({
            ...s,
            isPlaying: false,
            isLoading: false,
            error: message,
          }));
        }
        return;
      }

      try {
        const blobUrl = await getCachedOrDownload(
          reciterRef.current,
          sura,
          aya,
        );
        releaseCurrentBlob();
        currentBlobUrlRef.current = blobUrl;

        const el = ensureEl();
        el.src = blobUrl;
        el.playbackRate = playbackRateRef.current;

        // Wait until ready to play
        await new Promise<void>((resolve, reject) => {
          const onCanPlay = () => {
            el.removeEventListener("canplay", onCanPlay);
            el.removeEventListener("error", onError);
            resolve();
          };
          const onError = () => {
            el.removeEventListener("canplay", onCanPlay);
            el.removeEventListener("error", onError);
            reject(new Error("audio load error"));
          };
          el.addEventListener("canplay", onCanPlay);
          el.addEventListener("error", onError);
          if (el.readyState >= 3) onCanPlay();
        });

        verseRepeatCountRef.current += 1;

        // Try el.play() up to 4 times with back-off.
        // On Android Auto cold-start, the WebView may report NotAllowedError on
        // the first attempt even with mediaPlaybackRequiresUserGesture=false because
        // the audio context hasn't been unlocked yet. Retrying after a short delay
        // usually succeeds once the system acknowledges the audio focus grant.
        let playErr: unknown = null;
        for (let attempt = 0; attempt < 4; attempt++) {
          try {
            await el.play();
            playErr = null;
            break;
          } catch (e) {
            playErr = e;
            if (!(e instanceof DOMException && e.name === "NotAllowedError")) break;
            await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
          }
        }
        if (playErr !== null) {
          isLoadingRef.current = false;
          if (
            playErr instanceof DOMException &&
            playErr.name === "NotAllowedError"
          ) {
            setState((s) => ({
              ...s,
              isPlaying: false,
              isLoading: false,
              currentVerse: verseKey,
            }));
            return;
          }
          throw playErr;
        }

        // Re‑bind ended after every successful play
        bindEnded();

        isLoadingRef.current = false;
        updateMediaSession(verseKey, true);
        setState((s) => ({
          ...s,
          isPlaying: true,
          isLoading: false,
          verseRepeatCount: verseRepeatCountRef.current,
        }));

        // Prefetch next verse
        const nextIdx = idx + 1;
        if (nextIdx < queue.length) {
          const { sura: ns, aya: na } = queue[nextIdx];
          downloadAndCache(reciterRef.current, ns, na).catch(() => {});
        }
      } catch (err) {
        isLoadingRef.current = false;
        const message = err instanceof Error ? err.message : "playback failed";
        setState((s) => ({
          ...s,
          isPlaying: false,
          isLoading: false,
          error: message,
        }));
      }
    },
    [bindEnded, cancelGap, ensureEl, releaseCurrentBlob, stop, updateMediaSession],
  );

  // Store playIndex in ref for advance
  playIndexRef.current = playIndex;

  // Media Session actions
  useEffect(() => {
    const ms = pageMediaSession();
    if (!ms) return;
    const onPlay = async () => {
      if (finishGap()) return;
      const el = audioRef.current;
      if (el && el.src) await el.play().catch(() => {});
    };
    const onPause = () => {
      if (pauseGap()) setState((s) => ({ ...s, isPlaying: false }));
      const el = audioRef.current;
      if (el) el.pause();
    };
    const onNext = () => {
      verseRepeatCountRef.current = 0;
      const next = indexRef.current + 1;
      if (next < queueRef.current.length) {
        elapsedBeforeCurrentVerseRef.current +=
          verseDurationsRef.current[indexRef.current] ?? 0;
        void playIndexRef.current(next);
      } else {
        stop();
      }
    };
    const onPrev = () => {
      verseRepeatCountRef.current = 0;
      const target = indexRef.current - 1;
      if (target >= 0) {
        let elapsed = 0;
        for (let i = 0; i < target; i++) {
          elapsed += verseDurationsRef.current[i] ?? 0;
        }
        elapsedBeforeCurrentVerseRef.current = elapsed;
        void playIndexRef.current(target);
      }
    };
    try {
      ms.setActionHandler("play", onPlay);
      ms.setActionHandler("pause", onPause);
      ms.setActionHandler("nexttrack", onNext);
      ms.setActionHandler("previoustrack", onPrev);
    } catch {}
    return () => {
      try {
        ms.setActionHandler("play", null);
        ms.setActionHandler("pause", null);
        ms.setActionHandler("nexttrack", null);
        ms.setActionHandler("previoustrack", null);
      } catch {}
    };
  }, [stop, finishGap, pauseGap]);

  // Play bismillah (1:1) as a silent intro — no queue/state changes.
  // Resolves when the audio ends or on any error (non-fatal).
  const playBismillahIntro = useCallback(async (): Promise<void> => {
    try {
      const blobUrl = await getCachedOrDownload(reciterRef.current, 1, 1);
      const el = ensureEl();
      el.src = blobUrl;
      el.playbackRate = playbackRateRef.current;
      // Retry play() up to 3 times — on Android Auto cold-start the audio context
      // may not be unlocked on the first attempt.
      let played = false;
      for (let attempt = 0; attempt < 3 && !played; attempt++) {
        try {
          await el.play();
          played = true;
        } catch {
          if (attempt < 2) await new Promise((r) => setTimeout(r, 300));
        }
      }
      if (played) {
        await new Promise<void>((resolve) => {
          const done = () => {
            el.removeEventListener("ended", done);
            el.removeEventListener("error", done);
            resolve();
          };
          el.addEventListener("ended", done);
          el.addEventListener("error", done);
        });
      }
      URL.revokeObjectURL(blobUrl);
    } catch {
      // Never block the main recitation if bismillah fails
    }
  }, [ensureEl]);

  // Keep native's persisted queue identical to what the brain is playing: native continues from it
  // when the brain goes away, and hands it back to the next brain.
  const persistNativeQueue = useCallback((queue: VerseKey[], index: number) => {
    if (!isNativeOutput()) return;
    pushNativeQueue(
      reciterRef.current,
      queue,
      index,
      getSurahNameIn(queue[index].sura, langRef.current),
    ).catch(() => {});
  }, []);

  // Resolve durations from the timestamp endpoint so the slider total is correct when the brain
  // adopts playback mid-range. Audio is already playing, so this runs in the background and
  // corrects the bar once resolved. `offsetMs` is the position within the adopted verse.
  const resolveAdoptedDurations = useCallback(
    (queue: VerseKey[], index: number, offsetMs: number, signal: AbortSignal) => {
      const reciter = reciterRef.current;
      void (async () => {
        const { perVerseSec, totalSec } = await getRangeDurations(
          reciter,
          queue,
          signal,
        );
        if (signal.aborted) return;
        if (isNativeOutput()) pushVerseDurations(reciter, queue, perVerseSec);
        for (let i = 0; i < perVerseSec.length; i++) {
          if (perVerseSec[i] > 0) verseDurationsRef.current[i] = perVerseSec[i];
        }
        totalRangeDurationRef.current = totalSec;
        // Position reflects all verses before the adopted index.
        let elapsed = 0;
        for (let i = 0; i < index; i++) elapsed += verseDurationsRef.current[i] ?? 0;
        elapsedBeforeCurrentVerseRef.current = elapsed;
        setState((s) => ({
          ...s,
          positionMs: Math.round(elapsed * 1000) + offsetMs,
          durationMs: Math.round(totalRangeDurationRef.current * 1000),
        }));
      })();
    },
    [],
  );

  // start: initiate playback and background prefetch
  const start = useCallback(
    async (queue: VerseKey[]) => {
      if (queue.length === 0) return;

      prefetchAbortRef.current?.abort();
      queueRef.current = queue.slice();
      setActiveQueue(queue.slice());
      indexRef.current = 0;
      verseRepeatCountRef.current = 0;
      rangePassCountRef.current = 0;
      elapsedBeforeCurrentVerseRef.current = 0;
      verseDurationsRef.current = {};
      totalRangeDurationRef.current = 0;
      lastNativeVerseDurationSecRef.current = 0;
      isVerseTransitioningRef.current = false;

      const controller = new AbortController();
      prefetchAbortRef.current = controller;

      // Before anything can play or wait: the app may be closed at any point from here on.
      persistNativeQueue(queue, 0);

      // Bismillah intro plays when starting at aya 1 of any surah except Al-Fatiha
      // (sura 1, whose verse 1 is already the bismillah) and At-Tawbah (sura 9, which
      // has no bismillah by tradition).
      const first = queue[0];
      const wantsBismillah =
        first.aya === 1 && first.sura !== 1 && first.sura !== 9;

      const reciter = reciterRef.current;
      const signal = controller.signal;

      // Show a loading state and reset the bar to 0/0 while we resolve the range total
      // (below) before the first verse plays.
      isLoadingRef.current = true;
      setState((s) => ({
        ...s,
        currentVerse: `${first.sura}:${first.aya}`,
        isLoading: true,
        isPlaying: false,
        positionMs: 0,
        durationMs: 0,
      }));

      // Resolve the WHOLE range's per-verse + total duration BEFORE playback starts, using
      // the Quran Foundation timestamp endpoint (exact ms, cached, whole-surah total in one
      // call). This replaces probing downloaded audio files, which was unreliable on Android
      // (the WebView often never reports metadata for capacitor:// URLs), leaving the total
      // wrong and growing one verse at a time. Accurate per-verse durations also keep the
      // cumulative position correct at every verse boundary (no notification-bar reset).
      // Durations are cosmetic (the bar), so never let a slow lookup (e.g. a long, uncached
      // surah) hold back audio: wait at most DURATIONS_WAIT_MS, then play and apply the total
      // whenever it lands.
      const applyDurations = ({ perVerseSec, totalSec }: RangeDurations) => {
        if (signal.aborted || queueRef.current.length === 0) return;
        if (isNativeOutput()) pushVerseDurations(reciter, queue, perVerseSec);
        for (let i = 0; i < perVerseSec.length; i++) {
          if (perVerseSec[i] > 0) verseDurationsRef.current[i] = perVerseSec[i];
        }
        totalRangeDurationRef.current = totalSec;
        let elapsed = 0;
        for (let i = 0; i < indexRef.current; i++)
          elapsed += verseDurationsRef.current[i] ?? 0;
        elapsedBeforeCurrentVerseRef.current = elapsed;
        setState((s) => ({
          ...s,
          durationMs: Math.round(totalRangeDurationRef.current * 1000),
        }));
      };
      const durationsPromise = getRangeDurations(reciter, queue, signal);
      const early = await Promise.race([
        durationsPromise,
        new Promise<null>((r) => setTimeout(() => r(null), DURATIONS_WAIT_MS)),
      ]);
      if (signal.aborted || queueRef.current.length === 0) return;
      if (early) applyDurations(early);
      else void durationsPromise.then(applyDurations);

      if (isNativeOutput()) {
        // The native player is the output; the <audio> element is unused.
        if (wantsBismillah) {
          setState((s) => ({
            ...s,
            currentVerse: `${first.sura}:${first.aya}`,
            isLoading: true,
          }));
          const nativeMovedOn = await nativeBismillahIntro(reciterRef.current);
          // Stopped, or another session took over, during the intro.
          if (signal.aborted || queueRef.current.length === 0) return;
          if (nativeMovedOn) {
            await syncFromNativeRef.current({ afterStall: true });
            return;
          }
        }
      } else {
        ensureEl();
        if (wantsBismillah) {
          setState((s) => ({
            ...s,
            currentVerse: `${first.sura}:${first.aya}`,
            isLoading: true,
          }));
          await playBismillahIntro();
          // If stop() was called while bismillah was playing, bail out
          if (queueRef.current.length === 0) return;
        }
      }

      await playIndex(0);
    },
    [ensureEl, playIndex, playBismillahIntro, persistNativeQueue],
  );

  // startAt: cold-start handoff (Android). ExoPlayer is already playing queue[startIndex];
  // adopt that index. We reload the CURRENT verse via playIndex (a small restart of just
  // this verse, not the whole surah) which also flips native into JS-driven mode so future
  // verse-ends route through the brain. No bismillah (we're resuming mid-queue).
  const startAt = useCallback(
    async (queue: VerseKey[], startIndex: number) => {
      if (queue.length === 0) return;
      const idx = Math.max(0, Math.min(startIndex, queue.length - 1));

      prefetchAbortRef.current?.abort();
      queueRef.current = queue.slice();
      setActiveQueue(queue.slice());
      indexRef.current = idx;
      verseRepeatCountRef.current = 0;
      rangePassCountRef.current = 0;
      elapsedBeforeCurrentVerseRef.current = 0;
      verseDurationsRef.current = {};
      totalRangeDurationRef.current = 0;
      lastNativeVerseDurationSecRef.current = 0;
      isVerseTransitioningRef.current = false;

      const controller = new AbortController();
      prefetchAbortRef.current = controller;

      persistNativeQueue(queue, idx);

      await playIndex(idx);

      resolveAdoptedDurations(queue, idx, 0, controller.signal);
    },
    [playIndex, persistNativeQueue, resolveAdoptedDurations],
  );

  // adoptNative: unlike startAt, native hands over the verse it already has loaded, so the audio
  // carries on untouched. It runs synchronously so a verse-end right behind this event finds the
  // queue in place.
  const adoptNative = useCallback<PlaybackControls["adoptNative"]>(
    ({
      queue, index, positionMs, playing, repeatRange, needsUrls, replace, repeatVerse, versePlay = 1,
    }) => {
      if (queueRef.current.length > 0 && !replace) return;
      if (index < 0 || index >= queue.length) return;
      const { sura, aya } = queue[index];
      const verseKey = `${sura}:${aya}`;

      // Whatever this brain was still starting or loading is outdated now.
      prefetchAbortRef.current?.abort();
      if (replace) dropPendingVerse();
      if (nativePlayingPauseTimerRef.current) clearTimeout(nativePlayingPauseTimerRef.current);
      if (repeatVerse != null) repeatVerseRef.current = repeatVerse;
      queueRef.current = queue.slice();
      setActiveQueue(queue.slice());
      indexRef.current = index;
      currentVerseKeyRef.current = verseKey;
      // This verse is already playing. Leaving 0 would replay it when it ends.
      verseRepeatCountRef.current = versePlay;
      rangePassCountRef.current = 0;
      repeatRangeRef.current = repeatRange;
      elapsedBeforeCurrentVerseRef.current = 0;
      verseDurationsRef.current = {};
      totalRangeDurationRef.current = 0;
      lastNativeVerseDurationSecRef.current = 0;
      isVerseTransitioningRef.current = false;
      isLoadingRef.current = false;
      setState((s) => ({
        ...s,
        currentIndex: index,
        currentVerse: verseKey,
        isPlaying: playing,
        isLoading: false,
        error: null,
        verseRepeatCount: versePlay,
        rangePassCount: 0,
        positionMs,
      }));

      const controller = new AbortController();
      prefetchAbortRef.current = controller;
      resolveAdoptedDurations(queue, index, positionMs, controller.signal);

      if (needsUrls) {
        resolveNativeQueue(
          reciterRef.current,
          queue,
          index,
          getSurahNameIn(sura, langRef.current),
        ).catch(() => {});
      }

      if (index + 1 < queue.length) {
        const { sura: ns, aya: na } = queue[index + 1];
        downloadAndCache(reciterRef.current, ns, na).catch(() => {});
      }
    },
    [resolveAdoptedDurations],
  );

  const pause = useCallback(() => {
    const el = audioRef.current;
    if (currentVerseKeyRef.current) {
      recordRecitationSession(
        currentVerseKeyRef.current,
        el?.currentTime ?? 0,
        reciterRef.current,
        queueRef.current.length > 0 ? queueRef.current : undefined,
      );
    }
    if (isNativeOutput()) {
      nativeOutPause();
      setState((s) => ({ ...s, isPlaying: false }));
    } else {
      // During a gap the element has already ended, so it fires no "pause" of its own.
      if (pauseGap()) setState((s) => ({ ...s, isPlaying: false }));
      el?.pause();
    }
    try {
      setMediaPlaybackState("paused");
    } catch {}
  }, [pauseGap]);

  const resume = useCallback(async () => {
    if (isNativeOutput()) {
      // If native already finished the range (e.g. while the phone was locked), the player has
      // nothing to resume and play() would stay silent — replay the range from its start instead.
      const st = await nativeOutGetState();
      if (!st.playing && st.resumable === false && queueRef.current.length > 0) {
        await start(queueRef.current);
        return;
      }
      nativeOutResume();
      setState((s) => ({ ...s, isPlaying: true }));
      try {
        setMediaPlaybackState("playing");
      } catch {}
      return;
    }
    // Paused during a gap: the silence is over, go straight to what follows it.
    if (finishGap()) return;
    const el = audioRef.current;
    if (el && el.src) {
      await el.play().catch(() => {});
      try {
        setMediaPlaybackState("playing");
      } catch {}
    }
  }, [start, finishGap]);

  const next = useCallback(() => {
    verseRepeatCountRef.current = 0;
    const target = indexRef.current + 1;
    if (target < queueRef.current.length) {
      elapsedBeforeCurrentVerseRef.current +=
        verseDurationsRef.current[indexRef.current] ?? 0;
      setState((s) => ({
        ...s,
        positionMs: Math.round(elapsedBeforeCurrentVerseRef.current * 1000),
        durationMs: Math.round(totalRangeDurationRef.current * 1000),
      }));
      void playIndexRef.current(target);
    } else {
      stop();
    }
  }, [stop]);

  const prev = useCallback(() => {
    verseRepeatCountRef.current = 0;
    const target = indexRef.current - 1;
    if (target >= 0) {
      let elapsed = 0;
      for (let i = 0; i < target; i++) {
        elapsed += verseDurationsRef.current[i] ?? 0;
      }
      elapsedBeforeCurrentVerseRef.current = elapsed;
      setState((s) => ({
        ...s,
        positionMs: Math.round(elapsed * 1000),
        durationMs: Math.round(totalRangeDurationRef.current * 1000),
      }));
      void playIndexRef.current(target);
    }
  }, []);

  const jumpToIndex = useCallback((index: number) => {
    if (index < 0 || index >= queueRef.current.length) return;
    verseRepeatCountRef.current = 0;
    let elapsed = 0;
    for (let i = 0; i < index; i++) {
      elapsed += verseDurationsRef.current[i] ?? 0;
    }
    elapsedBeforeCurrentVerseRef.current = elapsed;
    // Immediately reflect the new position in state so the UI updates before
    // the first timeupdate fires from the newly loaded verse.
    setState((s) => ({
      ...s,
      positionMs: Math.round(elapsed * 1000),
      durationMs: Math.round(totalRangeDurationRef.current * 1000),
    }));
    void playIndexRef.current(index);
  }, []);

  // Seek to an absolute position (ms) within the range. Finds the verse containing
  // that position, loads it if needed, and seeks within it.
  const seekToMs = useCallback((positionMs: number) => {
    const queue = queueRef.current;
    if (queue.length === 0) return;
    const targetSec = positionMs / 1000;
    let elapsed = 0;
    let targetIndex = queue.length - 1;
    for (let i = 0; i < queue.length; i++) {
      const dur = verseDurationsRef.current[i] ?? 0;
      if (elapsed + dur > targetSec || i === queue.length - 1) {
        targetIndex = i;
        break;
      }
      elapsed += dur;
    }
    const offsetSec = Math.max(0, targetSec - elapsed);
    if (targetIndex === indexRef.current) {
      // Same verse — just seek within it
      elapsedBeforeCurrentVerseRef.current = elapsed;
      if (isNativeOutput()) {
        nativeOutSeek(Math.round(offsetSec * 1000));
      } else {
        const el = audioRef.current;
        if (el) el.currentTime = offsetSec;
      }
    } else {
      // Different verse — jump to it then seek
      verseRepeatCountRef.current = 0;
      elapsedBeforeCurrentVerseRef.current = elapsed;
      setState((s) => ({
        ...s,
        positionMs: Math.round(elapsed * 1000),
        durationMs: Math.round(totalRangeDurationRef.current * 1000),
      }));
      void (async () => {
        await playIndexRef.current(targetIndex);
        if (offsetSec > 0) {
          if (isNativeOutput()) {
            nativeOutSeek(Math.round(offsetSec * 1000));
          } else {
            const el = audioRef.current;
            if (el) el.currentTime = offsetSec;
          }
        }
      })();
    }
  }, []);

  // ─── notifyNativePosition (Android) ──────────────────────────────────────────
  // Mirrors the <audio> "timeupdate" + "durationchange" handlers for the native path.
  const notifyNativePosition = useCallback(
    (perVersePositionMs: number, perVerseDurationMs: number, tickIndex: number) => {
      const idx = indexRef.current;

      // Drop stale ticks: a position update emitted for a previous verse can arrive over
      // the bridge AFTER a jump (prev/next page) already moved us to a new verse. Applying
      // it would yank the slider to a wrong position or momentarily to 0. We only accept
      // ticks tagged with the current index (tickIndex < 0 means untagged — accept it).
      if (tickIndex >= 0 && tickIndex !== idx) return;

      // Track the latest per-verse duration ONLY as a fallback for advance() (so the
      // position never jumps to 0 between verses). We deliberately do NOT write to
      // verseDurationsRef or totalRangeDurationRef here: those are owned exclusively by
      // the upfront prefetch probe in start()/startAt(). Writing a native-tick duration
      // into verseDurationsRef without also adjusting totalRangeDurationRef caused the
      // prefetch probe to later subtract a value it never added — making the displayed
      // total shrink over time. The range total must stay FIXED for the whole range.
      if (perVerseDurationMs > 0) {
        lastNativeVerseDurationSecRef.current = perVerseDurationMs / 1000;
      }

      const rangePosSec =
        elapsedBeforeCurrentVerseRef.current + perVersePositionMs / 1000;
      // Position only. Duration is fixed for the range and pushed separately; never
      // overwrite it from a per-verse tick (which would make the right-side total jitter).
      setState((s) => ({
        ...s,
        positionMs: Math.round(rangePosSec * 1000),
      }));
    },
    [],
  );

  const notifyNativePlaying = useCallback((playing: boolean) => {
    // Clear any pending debounced pause.
    if (nativePlayingPauseTimerRef.current) {
      clearTimeout(nativePlayingPauseTimerRef.current);
      nativePlayingPauseTimerRef.current = null;
    }
    if (playing) {
      isVerseTransitioningRef.current = false;
      setState((s) => (s.isPlaying ? s : { ...s, isPlaying: true }));
      return;
    }
    // Suppress the spurious "paused" event ExoPlayer fires between verse tracks.
    if (isVerseTransitioningRef.current) return;
    // Debounce "paused": ExoPlayer reports a momentary pause BETWEEN verses while the
    // next track loads. Only show paused if playback hasn't resumed within 800ms — a
    // real user pause (notification) stays paused; a verse transition resumes and cancels.
    nativePlayingPauseTimerRef.current = setTimeout(() => {
      nativePlayingPauseTimerRef.current = null;
      if (!isLoadingRef.current && !isVerseTransitioningRef.current) {
        setState((s) => (s.isPlaying ? { ...s, isPlaying: false } : s));
      }
    }, 800);
  }, []);

  // ─── resumeSession ─────────────────────────────────────────────────────────
  const resumeSession = useCallback(
    async (session: {
      queue: VerseKey[];
      verseKey: string;
      elapsedSeconds: number;
      reciter: string;
    }) => {
      const { queue, verseKey, elapsedSeconds, reciter } = session;

      // Stop any current playback
      stop();

      // Set reciter if provided
      if (reciter) reciterRef.current = reciter;

      // Set up the queue
      queueRef.current = queue.slice();
      const idx = queue.findIndex((v) => `${v.sura}:${v.aya}` === verseKey);
      if (idx === -1) {
        indexRef.current = 0;
      } else {
        indexRef.current = idx;
      }
      verseRepeatCountRef.current = 0;
      rangePassCountRef.current = 0;
      elapsedBeforeCurrentVerseRef.current = 0;
      verseDurationsRef.current = {};
      totalRangeDurationRef.current = 0;

      // Prefetch like normal start does
      prefetchAbortRef.current?.abort();
      const controller = new AbortController();
      prefetchAbortRef.current = controller;

      persistNativeQueue(queue, indexRef.current);

      await playIndex(indexRef.current);

      // Seek to saved time after playback starts
      if (elapsedSeconds > 0) {
        if (isNativeOutput()) {
          nativeOutSeek(Math.round(elapsedSeconds * 1000));
        } else {
          const el = audioRef.current;
          if (el) el.currentTime = elapsedSeconds;
        }
      }

      // Background prefetch
      const signal = controller.signal;
      const prefetchAll = async () => {
        for (const verse of queue) {
          if (signal.aborted) break;
          const { sura, aya } = verse;
          if (!(await hasCached(reciterRef.current, sura, aya))) {
            try {
              await downloadAndCache(reciterRef.current, sura, aya, signal);
            } catch {}
          }
        }
      };
      prefetchAll();
    },
    [stop, playIndex, persistNativeQueue],
  );

  // ─── syncFromNative ──────────────────────────────────────────────────────────
  // After the WebView was frozen (phone locked / backgrounded), the native player may have
  // advanced the range on its own (the brain-stall fallback). On resume the brain is stuck at the
  // verse it froze on, so playback would jump BACK there. This re-syncs the brain to where native
  // ACTUALLY is: if native is driving and ahead of us, adopt its index (and in-verse offset) and
  // take back control from there — no rewind, no lost verses.
  // `afterStall`: native's watchdog is known to have handled a verse-end while we were frozen. If it
  // finished the range it stops without taking over (nativeDriving stays false), so the stopped
  // check must run even then.
  const syncFromNative = useCallback(async (opts?: { afterStall?: boolean }) => {
    if (!isNativeOutput()) return;
    // iOS answers with an event instead, which also covers a session the car started while this
    // brain had none.
    if (await nativeHandOver()) return;
    if (queueRef.current.length === 0) return;
    const st = await nativeOutGetState();
    if (!st.nativeDriving && !opts?.afterStall) return; // brain never lost control — nothing to adopt
    // Native finished the range (repeat count reached) or was paused while we were frozen —
    // adopting would call playIndex and restart audio the user expects to be stopped.
    if (!st.playing) {
      // Finished (nothing left to resume): end our session too. Keeping the verse we froze on
      // made the app offer "resume" from mid-range on a player with nothing loaded — silence.
      if (st.resumable === false) {
        stop();
        return;
      }
      setState((s) => (s.isPlaying ? { ...s, isPlaying: false } : s));
      return;
    }
    const idx = st.coldIndex;
    if (idx < 0 || idx >= queueRef.current.length) return;
    // Adopt native's index. Recompute elapsed-before for the range-relative position, load that
    // verse through the brain (which flips native back into JS-driven mode), then seek to the
    // in-verse offset native was at so audio continues seamlessly. It is the same play of the verse,
    // which playIndex counts again.
    verseRepeatCountRef.current = Math.max(0, (st.versePlay ?? 1) - 1);
    indexRef.current = idx;
    let elapsed = 0;
    for (let i = 0; i < idx; i++) elapsed += verseDurationsRef.current[i] ?? 0;
    elapsedBeforeCurrentVerseRef.current = elapsed;
    const offsetSec = Math.max(0, st.positionMs / 1000);
    setState((s) => ({
      ...s,
      positionMs: Math.round((elapsed + offsetSec) * 1000),
      durationMs: Math.round(totalRangeDurationRef.current * 1000),
    }));
    await playIndex(idx);
    if (st.positionMs > 0) nativeOutSeek(Math.round(st.positionMs));
  }, [playIndex, stop]);
  syncFromNativeRef.current = syncFromNative;

  const setRepeatPageRange = useCallback(
    (range: { first: number; last: number } | null) => {
      repeatPageRangeRef.current = range;
      const active = range !== null;
      // Bail out if the flag is unchanged so a redundant call can't trigger a
      // re-render (and re-fire the caller's effect → infinite update loop).
      setState((s) => (s.repeatPageActive === active ? s : { ...s, repeatPageActive: active }));
    },
    [],
  );

  const setPlaybackRate = useCallback((rate: number) => {
    playbackRateRef.current = rate;
    if (isNativeOutput()) {
      nativeOutSetSpeed(rate);
      return;
    }
    if (audioRef.current) audioRef.current.playbackRate = rate;
  }, []);
  // Current playback rate, so the car's speed-button label can follow an in-app speed change.
  const getPlaybackRate = useCallback(() => playbackRateRef.current, []);
  const setReciter = useCallback((r: string) => {
    reciterRef.current = r;
  }, []);
  const getReciter = useCallback(() => reciterRef.current, []);
  const setRepeatVerse = useCallback((m: RepeatMode) => {
    repeatVerseRef.current = m;
  }, []);
  const setRepeatRange = useCallback((m: RepeatMode) => {
    repeatRangeRef.current = m;
  }, []);
  const setVerseGap = useCallback((gap: VerseGap) => {
    verseGapRef.current = gap;
    // The native player holds the silence itself, so it also happens with the screen locked.
    if (isNativeOutput()) nativeOutSetVerseGap(gap);
  }, []);
  const getRepeatVerse = useCallback((): RepeatMode => repeatVerseRef.current, []);
  const getRepeatRange = useCallback((): RepeatMode => repeatRangeRef.current, []);
  const getRangeRemainingPasses = useCallback((): number => {
    const mode = repeatRangeRef.current;
    if (mode === "loop") return -1; // infinite
    const target = Math.max(1, mode);
    // rangePassCountRef counts COMPLETED passes (incremented at the range end). The pass in
    // progress isn't counted yet, so passes still to play (current + future) = target - completed.
    return Math.max(0, target - rangePassCountRef.current);
  }, []);

  return {
    state,
    queue: activeQueue,
    start,
    startAt,
    adoptNative,
    pause,
    resume,
    stop,
    next,
    prev,
    jumpToIndex,
    seekToMs,
    notifyTrackEnded: advance,
    notifyNativePosition,
    notifyNativePlaying,
    setRepeatPageRange,
    setPlaybackRate,
    getPlaybackRate,
    setReciter,
    getReciter,
    setRepeatVerse,
    setRepeatRange,
    setVerseGap,
    getRepeatVerse,
    getRepeatRange,
    getRangeRemainingPasses,
    resumeSession,
    syncFromNative,
  };
}
