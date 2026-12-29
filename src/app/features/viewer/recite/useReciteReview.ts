/**
 * RECITE REVIEW — whether the review of a session is open, and its two sounds:
 * the user's own recitation and the reciter's, one at a time.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReviewItem } from "../../../core/hooks/recite/shared/reciteReview";
import type { FinishedRecitation } from "../../../core/hooks/useReciteMode";
import { registerOverlay } from "../../../core/utils/overlay-registry";
import { fromFinished, type ReviewSession } from "./reviewSession";
import { useRecitationPlayer, type RecitationPlayer } from "./useRecitationPlayer";

interface Options {
  finished: FinishedRecitation | null;
  items: ReviewItem[];
  reciter: { hear: (sura: number, aya: number) => void; stop: () => void };
  /** Puts the finished session aside for good. */
  dismiss: () => void;
}

export interface ReciteReviewState {
  session: ReviewSession | null;
  open: boolean;
  /** Not open, but there to go back to. */
  waiting: boolean;
  player: RecitationPlayer;
  hearReciter: (sura: number, aya: number) => void;
  /** Back to the page. The session waits there. */
  close: () => void;
  reopen: () => void;
  dismiss: () => void;
}

export function useReciteReview({ finished, items, reciter, dismiss }: Options): ReciteReviewState {
  const ended = finished !== null;
  // When the session ended, the same while its sound is being made.
  const recordedAt = useMemo(() => (ended ? new Date().toISOString() : ""), [ended]);
  const session = useMemo(
    () => (finished ? fromFinished(finished, items, recordedAt) : null),
    [finished, items, recordedAt],
  );

  // What the user chose for that session. Until then it opens by itself, unless
  // something else took over.
  const [choice, setChoice] = useState<{ of: string; open: boolean } | null>(null);
  const open =
    session !== null && (choice?.of === recordedAt ? choice.open : finished?.quiet === false);

  const own = useRecitationPlayer(session);
  const { play: playOwn, stop: stopOwn } = own;
  const { hear, stop: stopReciter } = reciter;

  const close = useCallback(() => setChoice({ of: recordedAt, open: false }), [recordedAt]);
  const reopen = useCallback(() => setChoice({ of: recordedAt, open: true }), [recordedAt]);

  // The system's back closes the review, not the page.
  useEffect(() => {
    if (open) return registerOverlay(close);
  }, [open, close]);

  // Closed, or replaced by a new recording: nothing goes on sounding. Through a
  // ref, since `stopReciter` is another function on most renders.
  const quietRef = useRef(() => {});
  quietRef.current = () => {
    stopOwn();
    stopReciter();
  };
  useEffect(() => {
    if (open) return () => quietRef.current();
  }, [open]);

  const player = useMemo<RecitationPlayer>(
    () => ({
      ...own,
      play: (range) => {
        stopReciter();
        playOwn(range);
      },
    }),
    [own, playOwn, stopReciter],
  );
  const hearReciter = useCallback(
    (sura: number, aya: number) => {
      stopOwn();
      hear(sura, aya);
    },
    [hear, stopOwn],
  );

  return {
    session,
    open,
    waiting: session !== null && !open,
    player,
    hearReciter,
    close,
    reopen,
    dismiss,
  };
}
