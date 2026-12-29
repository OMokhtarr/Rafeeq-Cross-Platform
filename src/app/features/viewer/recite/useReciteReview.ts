/**
 * RECITE REVIEW — whether the review of a session is open, and its two sounds:
 * the user's own recitation and the reciter's, one at a time.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReviewItem } from "../../../core/hooks/recite/shared/reciteReview";
import type { FinishedRecitation } from "../../../core/hooks/useReciteMode";
import { registerOverlay } from "../../../core/utils/overlay-registry";
import { fromFinished, type ReviewSession } from "./reviewSession";
import type { SaveAnswer } from "./SaveQuestion";
import { useRecitationPlayer, type RecitationPlayer } from "./useRecitationPlayer";

interface Options {
  finished: FinishedRecitation | null;
  items: ReviewItem[];
  /** One opened from the saved list. It is shown instead of the finished one. */
  saved: ReviewSession | null;
  /** The viewer is the page on screen, so the phone's Back is about the review. */
  onScreen: boolean;
  reciter: { hear: (sura: number, aya: number) => void; stop: () => void };
  /** Puts the finished session aside for good. */
  dismiss: () => void;
  /** Leads back to the saved list. */
  onSavedClosed: () => void;
}

export interface ReciteReviewState {
  session: ReviewSession | null;
  open: boolean;
  /** Not open, but there to go back to. */
  waiting: boolean;
  /** There is a new sound, to save or not. */
  asks: boolean;
  answer: SaveAnswer | null;
  setAnswer: (answer: SaveAnswer) => void;
  player: RecitationPlayer;
  hearReciter: (sura: number, aya: number) => void;
  /** Back to the page. The session waits there. */
  close: () => void;
  reopen: () => void;
  dismiss: () => void;
}

export function useReciteReview({
  finished,
  items,
  saved,
  onScreen,
  reciter,
  dismiss,
  onSavedClosed,
}: Options): ReciteReviewState {
  const ended = finished !== null;
  // When the session ended, the same while its sound is being made.
  const recordedAt = useMemo(() => (ended ? new Date().toISOString() : ""), [ended]);
  const fresh = useMemo(
    () => (finished ? fromFinished(finished, items, recordedAt) : null),
    [finished, items, recordedAt],
  );

  // What the user chose for that session. Until then it opens by itself, unless
  // something else took over.
  const [choice, setChoice] = useState<{ of: string; open: boolean } | null>(null);
  const freshOpen =
    fresh !== null && (choice?.of === recordedAt ? choice.open : finished?.quiet === false);
  const [answered, setAnswered] = useState<{ of: string; answer: SaveAnswer } | null>(null);
  const answer = answered?.of === recordedAt ? answered.answer : null;
  const setAnswer = useCallback(
    (given: SaveAnswer) => setAnswered({ of: recordedAt, answer: given }),
    [recordedAt],
  );
  // Answered and closed, in either order: a save may end after the review closed.
  const done = fresh !== null && answer !== null && !freshOpen;
  useEffect(() => {
    if (done) dismiss();
  }, [done, dismiss]);

  const session = saved ?? fresh;
  const open = saved !== null || freshOpen;

  const own = useRecitationPlayer(session);
  const { play: playOwn, stop: stopOwn } = own;
  const { hear, stop: stopReciter } = reciter;

  const isSaved = saved !== null;
  const close = useCallback(() => {
    if (isSaved) onSavedClosed();
    else setChoice({ of: recordedAt, open: false });
  }, [isSaved, onSavedClosed, recordedAt]);
  const reopen = useCallback(() => setChoice({ of: recordedAt, open: true }), [recordedAt]);

  // The system's back closes the review, not the page.
  useEffect(() => {
    if (open && onScreen) return registerOverlay(close);
  }, [open, onScreen, close]);

  // Closed, left for another page, or replaced by a new recording: nothing goes on
  // sounding. Through a ref, since `stopReciter` is another function on most renders.
  const quietRef = useRef(() => {});
  quietRef.current = () => {
    stopOwn();
    stopReciter();
  };
  useEffect(() => {
    if (open && onScreen) return () => quietRef.current();
  }, [open, onScreen]);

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
    waiting: fresh !== null && !open && answer === null,
    asks: saved === null && fresh?.sound === "ready" && !own.missing,
    answer,
    setAnswer,
    player,
    hearReciter,
    close,
    reopen,
    dismiss,
  };
}
