/**
 * REVIEW SESSION — one shape for a session that just ended and for a saved one,
 * so the review does not care which it shows.
 */

import type { AyahSpan } from "../../../core/hooks/recite/shared/ayahTimeline";
import type { ReviewItem } from "../../../core/hooks/recite/shared/reciteReview";
import type { FinishedRecitation } from "../../../core/hooks/useReciteMode";
import type { AyahRef, SavedRecitation } from "../../../core/services/audio/recitations.service";

export interface ReviewSession {
  /** Null without a sound file. */
  id: string | null;
  saved: boolean;
  /** ISO. */
  recordedAt: string;
  durationMs: number;
  /** "unsupported" where nothing is ever recorded, as on the web. */
  sound: "preparing" | "ready" | "none" | "unsupported";
  from: AyahRef;
  to: AyahRef;
  /** Mushaf order. */
  slips: ReviewItem[];
  spans: AyahSpan[];
}

const inOrder = (a: AyahRef, b: AyahRef) => a.sura - b.sura || a.aya - b.aya;

/** Null when no ayah was placed and nothing was said wrong: nothing to review. */
export function fromFinished(
  { slipsOnly, sound, spans }: FinishedRecitation,
  items: ReviewItem[],
  recordedAt: string,
): ReviewSession | null {
  const ayahs = [...spans, ...items].map(({ sura, aya }) => ({ sura, aya })).sort(inOrder);
  if (!ayahs.length) return null;
  const file = sound === "preparing" ? null : sound;
  return {
    id: file?.id ?? null,
    saved: false,
    recordedAt,
    durationMs: file?.durationMs ?? 0,
    sound: slipsOnly ? "unsupported" : sound === "preparing" ? "preparing" : file ? "ready" : "none",
    from: ayahs[0],
    to: ayahs[ayahs.length - 1],
    slips: items,
    spans,
  };
}

export function fromSaved(saved: SavedRecitation): ReviewSession {
  return {
    id: saved.id,
    saved: true,
    recordedAt: saved.recordedAt,
    durationMs: saved.durationMs,
    sound: "ready",
    from: saved.from,
    to: saved.to,
    slips: saved.slips.map(({ key, kind }) => {
      const [sura, aya, wordIndex] = key.split(":").map(Number);
      return { key, sura, aya, wordIndex, kind };
    }),
    spans: saved.ayahs,
  };
}

/** Only a session with a sound file can be saved. */
export function toSaved(session: ReviewSession): SavedRecitation {
  if (session.id === null) throw new Error("no recording to save");
  return {
    version: 1,
    id: session.id,
    recordedAt: session.recordedAt,
    durationMs: session.durationMs,
    from: session.from,
    to: session.to,
    slips: session.slips.map(({ key, kind }) => ({ key, kind })),
    ayahs: session.spans,
  };
}
