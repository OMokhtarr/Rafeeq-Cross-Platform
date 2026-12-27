/**
 * LATEST MISTAKE — the one word the "hear the ayah" bar is about.
 *
 * Marks change with every interim: a word can turn red and clear again a
 * moment later when the engine revises what it heard. A mistake is reported
 * only once it has stood for MISTAKE_SETTLE_MS, and withdrawn as soon as its
 * mark clears (the reciter said the word right). A harakat or tajweed note
 * comes with settled words only, so it is reported at once.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { MarkKind, Marks } from "../../../services/quran/recite-aligner.service";
import type { SlipKind, TajweedNotes } from "./tajweedNotes";

export const MISTAKE_SETTLE_MS = 600;

export interface ReciteMistake {
  /** `sura:aya:wordIndex`, the marks' and notes' own key. */
  key: string;
  sura: number;
  aya: number;
  kind: SlipKind;
}

const isMark = (kind: SlipKind): kind is MarkKind => kind === "missed" || kind === "wrong";

const mistakeAt = (key: string, kind: SlipKind): ReciteMistake => {
  const [sura, aya] = key.split(":").map(Number);
  return { key, sura, aya, kind };
};

export function useLatestMistake() {
  const [latest, setLatest] = useState<ReciteMistake | null>(null);
  const marksRef = useRef<Marks>(new Map());
  const notesRef = useRef<TajweedNotes>(new Map());
  const timersRef = useRef(new Set<ReturnType<typeof setTimeout>>());

  const cancelTimers = useCallback(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current.clear();
  }, []);

  const observe = useCallback((marks: Marks) => {
    const added = [...marks.keys()].filter((key) => !marksRef.current.has(key));
    marksRef.current = marks;
    setLatest((cur) => (cur && isMark(cur.kind) && !marks.has(cur.key) ? null : cur));
    if (!added.length) return;
    const timer = setTimeout(() => {
      timersRef.current.delete(timer);
      // The first word of a skipped run: that is where the reciter went wrong.
      const key = added.find((k) => marksRef.current.has(k));
      const mark = key && marksRef.current.get(key);
      if (!key || !mark) return;
      setLatest(mistakeAt(key, mark.kind));
    }, MISTAKE_SETTLE_MS);
    timersRef.current.add(timer);
  }, []);

  const observeNotes = useCallback((notes: TajweedNotes) => {
    const before = notesRef.current;
    notesRef.current = notes;
    const added = [...notes].find(([key, reason]) => before.get(key) !== reason);
    setLatest((cur) => {
      if (added) return mistakeAt(...added);
      return cur && !isMark(cur.kind) && notes.get(cur.key) !== cur.kind ? null : cur;
    });
  }, []);

  const dismiss = useCallback(() => setLatest(null), []);

  const clear = useCallback(() => {
    cancelTimers();
    marksRef.current = new Map();
    notesRef.current = new Map();
    setLatest(null);
  }, [cancelTimers]);

  useEffect(() => cancelTimers, [cancelTimers]);

  return { latest, observe, observeNotes, dismiss, clear };
}
