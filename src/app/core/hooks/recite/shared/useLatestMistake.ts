/**
 * LATEST MISTAKE — the one red word the "hear the ayah" bar is about.
 *
 * Marks change with every interim: a word can turn red and clear again a
 * moment later when the engine revises what it heard. A mistake is reported
 * only once it has stood for MISTAKE_SETTLE_MS, and withdrawn as soon as its
 * mark clears (the reciter said the word right).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { MarkKind, Marks } from "../../../services/quran/recite-aligner.service";

export const MISTAKE_SETTLE_MS = 600;

export interface ReciteMistake {
  /** `sura:aya:wordIndex`, the marks' own key. */
  key: string;
  sura: number;
  aya: number;
  kind: MarkKind;
}

export function useLatestMistake() {
  const [latest, setLatest] = useState<ReciteMistake | null>(null);
  const marksRef = useRef<Marks>(new Map());
  const timersRef = useRef(new Set<ReturnType<typeof setTimeout>>());

  const cancelTimers = useCallback(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current.clear();
  }, []);

  const observe = useCallback((marks: Marks) => {
    const added = [...marks.keys()].filter((key) => !marksRef.current.has(key));
    marksRef.current = marks;
    setLatest((cur) => (cur && !marks.has(cur.key) ? null : cur));
    if (!added.length) return;
    const timer = setTimeout(() => {
      timersRef.current.delete(timer);
      // The first word of a skipped run: that is where the reciter went wrong.
      const key = added.find((k) => marksRef.current.has(k));
      const mark = key && marksRef.current.get(key);
      if (!key || !mark) return;
      const [sura, aya] = key.split(":").map(Number);
      setLatest({ key, sura, aya, kind: mark.kind });
    }, MISTAKE_SETTLE_MS);
    timersRef.current.add(timer);
  }, []);

  const dismiss = useCallback(() => setLatest(null), []);

  const clear = useCallback(() => {
    cancelTimers();
    marksRef.current = new Map();
    setLatest(null);
  }, [cancelTimers]);

  useEffect(() => cancelTimers, [cancelTimers]);

  return { latest, observe, dismiss, clear };
}
