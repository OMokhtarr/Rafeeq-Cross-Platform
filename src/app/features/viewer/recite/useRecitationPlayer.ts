/**
 * RECITATION PLAYER — plays the sound of a review session, whole or one range.
 *
 * The sound is loaded as soon as there is one, so the first tap answers at once.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AyahSpan } from "../../../core/hooks/recite/shared/ayahTimeline";
import { loadSound } from "../../../core/services/audio/recitations.service";
import type { ReviewSession } from "./reviewSession";

export interface SoundRange {
  from: number;
  to: number;
}

export interface RecitationPlayer {
  playing: boolean;
  timeMs: number;
  /** The `sura:aya` being heard, from the spans. Null while nothing plays. */
  ayah: string | null;
  /** The session had a sound, and it cannot be loaded. */
  missing: boolean;
  /** Without a range: from `timeMs` to the end. */
  play: (range?: SoundRange) => void;
  seek: (ms: number) => void;
  /** Stays where it is, so `play` goes on from there. */
  stop: () => void;
}

/** How often the time moves on, and how late a range can end. */
const TICK_MS = 200;
const NO_SPANS: AyahSpan[] = [];

const keyOf = (span: AyahSpan | undefined) => (span ? `${span.sura}:${span.aya}` : null);

/** The ayah a range was made for: it has a little of its neighbours at its ends. */
function mostlyIn(spans: AyahSpan[], { from, to }: SoundRange): AyahSpan | undefined {
  const shared = (s: AyahSpan) => Math.min(s.endMs, to) - Math.max(s.startMs, from);
  return spans.reduce<AyahSpan | undefined>(
    (best, s) => (shared(s) > (best ? shared(best) : 0) ? s : best),
    undefined,
  );
}

/** The ayah begun last by `ms`. */
function begunBy(spans: AyahSpan[], ms: number): AyahSpan | undefined {
  return spans.reduce<AyahSpan | undefined>(
    (best, s) => (s.startMs <= ms && (!best || s.startMs >= best.startMs) ? s : best),
    undefined,
  );
}

export function useRecitationPlayer(session: ReviewSession | null): RecitationPlayer {
  const id = session?.sound === "ready" ? session.id : null;
  const spans = session?.spans ?? NO_SPANS;
  const [playing, setPlaying] = useState(false);
  const [timeMs, setTimeMs] = useState(0);
  const [range, setRange] = useState<SoundRange | null>(null);
  const [missing, setMissing] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  // Where to play from. Kept apart from the element, which may not be there yet.
  const timeRef = useRef(0);
  const wantedRef = useRef(false);

  const move = useCallback((ms: number) => {
    timeRef.current = ms;
    setTimeMs(ms);
  }, []);

  const halt = useCallback(() => {
    wantedRef.current = false;
    audioRef.current?.pause();
    setPlaying(false);
    setRange(null);
  }, []);

  /** Put the element where `timeRef` says. Before its length is known a place
   *  set on it can be ignored, so it is set again then. */
  const place = useCallback((audio: HTMLAudioElement) => {
    const set = () => {
      if (audioRef.current === audio) audio.currentTime = timeRef.current / 1000;
    };
    if (audio.readyState >= 1) set();
    else audio.addEventListener("loadedmetadata", set, { once: true });
  }, []);

  const begin = useCallback(
    (audio: HTMLAudioElement) => {
      place(audio);
      audio.play().catch(() => {
        // A play cut short by a stop rejects too.
        if (audioRef.current === audio && audio.paused) halt();
      });
    },
    [halt, place],
  );

  useEffect(() => {
    if (id === null) return;
    let gone = false;
    let url: string | null = null;
    loadSound(id)
      .then((loaded) => {
        if (gone) {
          URL.revokeObjectURL(loaded);
          return;
        }
        url = loaded;
        const audio = new Audio(loaded);
        audio.preload = "auto";
        audio.addEventListener("ended", () => {
          if (audioRef.current !== audio) return;
          halt();
          move(0);
        });
        audio.load();
        audioRef.current = audio;
        if (wantedRef.current) begin(audio);
      })
      .catch(() => {
        if (gone) return;
        setMissing(true);
        halt();
      });
    return () => {
      gone = true;
      halt();
      move(0);
      setMissing(false);
      audioRef.current = null;
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, begin, halt, move]);

  const play = useCallback(
    (next?: SoundRange) => {
      if (id === null || missing) return;
      if (next) move(next.from);
      setRange(next ?? null);
      setPlaying(true);
      wantedRef.current = true;
      if (audioRef.current) begin(audioRef.current);
    },
    [begin, id, missing, move],
  );

  const seek = useCallback(
    (ms: number) => {
      move(ms);
      setRange(null);
      if (audioRef.current) place(audioRef.current);
    },
    [move, place],
  );

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const audio = audioRef.current;
      if (!audio) return;
      const now = Math.round(audio.currentTime * 1000);
      move(now);
      if (range && now >= range.to) halt();
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [halt, move, playing, range]);

  const ayah = playing ? keyOf(range ? mostlyIn(spans, range) : begunBy(spans, timeMs)) : null;

  return useMemo(
    () => ({ playing, timeMs, ayah, missing, play, seek, stop: halt }),
    [playing, timeMs, ayah, missing, play, seek, halt],
  );
}
