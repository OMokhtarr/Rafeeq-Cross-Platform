/**
 * REVIEW ON THE MUSHAF — the review shown on the page itself: whether it is, the
 * slip that was picked, and the page that follows the sound.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReviewItem } from "../../../core/hooks/recite/shared/reciteReview";
import { slipPositionKeys } from "../../../core/hooks/recite/shared/tajweedNotes";
import type { AyahRef } from "../../../core/services/audio/recitations.service";
import { registerOverlay } from "../../../core/utils/overlay-registry";
import type { Verse } from "../../../shared/models/verse.model";
import type { ReviewSession } from "./reviewSession";

interface Options {
  session: ReviewSession | null;
  /** The review is open, as its list or as this. */
  open: boolean;
  /** The viewer is the page on screen. */
  onScreen: boolean;
  /** The `sura:aya` being heard. */
  ayah: string | null;
  /** Of the page that is shown. */
  verses: Verse[];
  goTo: (ayah: AyahRef) => void;
}

const NO_SLIPS: ReviewItem[] = [];

export function useReviewMushaf({ session, open, onScreen, ayah, verses, goTo }: Options) {
  const [view, setView] = useState<{ picked: ReviewItem | null } | null>(null);
  const shown = open && view !== null;
  const picked = shown ? view.picked : null;

  // A review that was closed opens as its list again.
  useEffect(() => {
    if (!open) setView(null);
  }, [open]);

  const show = useCallback(
    (item?: ReviewItem) => {
      setView({ picked: item ?? null });
      const [sura, aya] = (ayah ?? "").split(":").map(Number);
      const place = item ?? (ayah ? { sura, aya } : session?.from);
      if (place) goTo(place);
    },
    [ayah, goTo, session],
  );
  const back = useCallback(() => setView(null), []);

  useEffect(() => {
    if (shown && onScreen) return registerOverlay(back);
  }, [shown, onScreen, back]);

  // Only when another ayah begins, so the user can turn away in the meantime.
  const followRef = useRef((_key: string) => {});
  followRef.current = (key) => {
    const [sura, aya] = key.split(":").map(Number);
    if (shown) goTo({ sura, aya });
  };
  useEffect(() => {
    if (ayah) followRef.current(ayah);
  }, [ayah]);

  const slips = useMemo(
    () => slipPositionKeys(shown && session ? session.slips : NO_SLIPS, verses),
    [shown, session, verses],
  );
  const outlined = [...slips.itemAt].find(([, item]) => item.key === picked?.key)?.[0];
  const tap = useCallback(
    (wordKey: string) => {
      const item = slips.itemAt.get(wordKey) ?? null;
      setView((now) => now && { picked: now.picked?.key === item?.key ? null : item });
    },
    [slips],
  );
  const letGo = useCallback(() => setView((now) => now && { picked: null }), []);

  return { shown, picked, outlined, slips, show, back, tap, letGo };
}
