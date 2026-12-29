/**
 * SETTLED MARKS — the red words that have stood for MISTAKE_SETTLE_MS.
 *
 * An interim can mark a word and take it back a moment later. Counting only
 * settled marks keeps the number from flickering; a cleared mark goes at once.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import type { Marks } from "../../../services/quran/recite-aligner.service";
import { MISTAKE_SETTLE_MS } from "./useLatestMistake";

export function useSettledMarks(marks: Marks): Marks {
  const [settled, setSettled] = useState<ReadonlySet<string>>(new Set());
  const waitingRef = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const waiting = waitingRef.current;
    waiting.forEach((timer, key) => {
      if (marks.has(key)) return;
      clearTimeout(timer);
      waiting.delete(key);
    });
    setSettled((cur) =>
      [...cur].every((key) => marks.has(key))
        ? cur
        : new Set([...cur].filter((key) => marks.has(key))),
    );
    marks.forEach((_, key) => {
      if (waiting.has(key)) return;
      // Kept in `waiting` after it fires, so a standing mark is timed once.
      waiting.set(
        key,
        setTimeout(() => setSettled((cur) => new Set(cur).add(key)), MISTAKE_SETTLE_MS),
      );
    });
  }, [marks]);

  useEffect(() => {
    const waiting = waitingRef.current;
    return () => {
      waiting.forEach(clearTimeout);
      waiting.clear();
    };
  }, []);

  return useMemo(() => new Map([...marks].filter(([key]) => settled.has(key))), [marks, settled]);
}
