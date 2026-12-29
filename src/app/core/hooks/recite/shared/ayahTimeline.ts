/**
 * AYAH TIMELINE — where each ayah sits in the recording of a recite session.
 *
 * The engine re-sends the words of a phrase, revising them, until a final
 * settles it. Each phrase is therefore read afresh from its newest version,
 * with the time every word was first heard, so a place the engine took back
 * leaves nothing behind.
 */

import type { SttPlace } from "../../../services/audio/speech-to-text-stream.service";

export interface AyahSpan {
  sura: number;
  aya: number;
  startMs: number;
  endMs: number;
}

export interface AyahTimeline {
  /** Takes one event's words, heard by `at` ms into the recording. */
  add(places: SttPlace[], at: number, isFinal: boolean): void;
  /** Mushaf order. The ayah recited last ends at `durationMs`. */
  spans(durationMs: number): AyahSpan[];
}

/** Heard around an ayah: words are placed a little after they are said. */
export const LEAD_MS = 500;
export const TAIL_MS = 1000;

interface Reading {
  spans: ReadonlyMap<string, AyahSpan>;
  /** The ayah recited last. */
  current: string | null;
}

interface Heard {
  at: number;
  /** When the last new word before this one's event was heard. */
  before: number;
}

const wordKey = (p: SttPlace) => `${p.surah}:${p.ayah}:${p.word}`;

/** `settled` with the words of one phrase added. */
function read(settled: Reading, phrase: SttPlace[], heard: ReadonlyMap<string, Heard>): Reading {
  const spans = new Map(settled.spans);
  let current = settled.current;
  const seen = new Set<string>();
  for (const place of phrase) {
    const word = wordKey(place);
    const time = heard.get(word);
    if (!time || seen.has(word)) continue;
    seen.add(word);
    const ayah = `${place.surah}:${place.ayah}`;
    const span = spans.get(ayah);
    // Another ayah, or this one from its first word again: its newest reading.
    if (ayah !== current || !span || place.word === 0) {
      spans.set(ayah, {
        sura: place.surah,
        aya: place.ayah,
        startMs: time.before,
        endMs: time.at,
      });
    } else {
      spans.set(ayah, { ...span, endMs: time.at });
    }
    current = ayah;
  }
  return { spans, current };
}

export function createAyahTimeline(): AyahTimeline {
  let settled: Reading = { spans: new Map(), current: null };
  let latest = settled;
  let heard = new Map<string, Heard>();
  let lastNewAt = 0;

  return {
    add(places, at, isFinal) {
      const before = lastNewAt;
      for (const place of places) {
        const word = wordKey(place);
        if (heard.has(word)) continue;
        heard.set(word, { at, before });
        lastNewAt = at;
      }
      latest = read(settled, places, heard);
      if (!isFinal) return;
      settled = latest;
      heard = new Map();
    },
    spans(durationMs) {
      const { spans, current } = latest;
      return [...spans]
        .map(([ayah, span]) =>
          ayah === current ? { ...span, endMs: Math.max(span.endMs, durationMs) } : span,
        )
        .sort((a, b) => a.sura - b.sura || a.aya - b.aya);
    },
  };
}

/** A part of the recording, played for one ayah. */
export interface SoundRange {
  /** `sura:aya` */
  ayah: string;
  from: number;
  to: number;
}

/** What to play for one ayah. Null for an ayah that was not recited. */
export function playRange(
  spans: AyahSpan[],
  sura: number,
  aya: number,
  durationMs: number,
): SoundRange | null {
  const span = spans.find((s) => s.sura === sura && s.aya === aya);
  if (!span) return null;
  return {
    ayah: `${sura}:${aya}`,
    from: Math.max(0, span.startMs - LEAD_MS),
    to: Math.min(durationMs, span.endMs + TAIL_MS),
  };
}
