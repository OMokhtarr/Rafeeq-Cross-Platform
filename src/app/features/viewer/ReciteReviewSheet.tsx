import React, { useEffect, useMemo, useState } from "react";
import { useLang } from "../../core/context/LanguageContext";
import { useTheme } from "../../core/context/ThemeContext";
import { useSheetDrag } from "../../core/hooks/useSheetDrag";
import { reviewWord, type ReviewItem } from "../../core/hooks/recite/shared/reciteReview";
import { getSurahNameIn } from "../../core/services/data/metadata.service";
import { toHindiNumbers } from "../../core/utils/arabic.util";
import { registerOverlay } from "../../core/utils/overlay-registry";
import { slipClass, slipLabel } from "./slipLabel";
import "../../shared/components/verse-action-sheet/VerseActionSheet.css";
import "./ReciteReviewSheet.css";

interface Props {
  open: boolean;
  items: ReviewItem[];
  /** The `sura:aya` now loading or playing. */
  hearing: string | null;
  loading: boolean;
  onHear: (sura: number, aya: number) => void;
  onStopHearing: () => void;
  /** Show this word on its page. */
  onGo: (item: ReviewItem) => void;
  onClose: () => void;
}

/** The slips of a finished recording, by ayah. Hints and no score: it ends by
 *  saying that the app does not check everything. */
const ReciteReviewSheet: React.FC<Props> = ({
  open,
  items,
  hearing,
  loading,
  onHear,
  onStopHearing,
  onGo,
  onClose,
}) => {
  const { t, lang, isRTL } = useLang();
  const { isNight } = useTheme();
  const { ref, dragHandlers } = useSheetDrag<HTMLElement>({ onDismiss: onClose });

  // The system's back closes the sheet, not the page.
  useEffect(() => {
    if (!open) return;
    return registerOverlay(onClose);
  }, [open, onClose]);

  const [words, setWords] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void Promise.all(
      items.map(async (item): Promise<[string, string]> => [item.key, await reviewWord(item)]),
    ).then((entries) => {
      if (!cancelled) setWords(new Map(entries));
    });
    return () => {
      cancelled = true;
    };
  }, [open, items]);

  const ayahs = useMemo(() => {
    const byAyah = new Map<string, ReviewItem[]>();
    for (const item of items) {
      const key = `${item.sura}:${item.aya}`;
      byAyah.set(key, [...(byAyah.get(key) ?? []), item]);
    }
    return [...byAyah];
  }, [items]);

  if (!open) return null;

  return (
    <>
      <div className="vas-backdrop" onClick={onClose} aria-hidden="true" />
      <aside
        ref={ref}
        className={`vas-sheet recite-review-sheet${isNight ? " vas-sheet--night" : ""}`}
        role="dialog"
        aria-label={t.mushaf.reviewTitle}
        dir={isRTL ? "rtl" : "ltr"}
        {...dragHandlers}
      >
        <div className="vas-handle" aria-hidden="true" />
        <header className="vas-header">
          <h3 className="vas-title">{t.mushaf.reviewTitle}</h3>
          <button
            type="button"
            className="vas-close"
            onClick={onClose}
            aria-label={t.mushaf.closeLabel}
          >
            <svg
              viewBox="0 0 24 24"
              width="14"
              height="14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <line x1="6" y1="6" x2="18" y2="18" />
              <line x1="18" y1="6" x2="6" y2="18" />
            </svg>
          </button>
        </header>

        <div className="vas-body">
          <div className="recite-review-content">
            {ayahs.map(([key, slips]) => {
              const { sura, aya } = slips[0];
              const playing = hearing === key;
              return (
                <section key={key} className="recite-review-ayah">
                  <header className="recite-review-ayah-head">
                    <h4 className="recite-review-ayah-name">
                      {getSurahNameIn(sura, lang)} {lang === "ar" ? toHindiNumbers(aya) : aya}
                    </h4>
                    <button
                      type="button"
                      className="rf-btn rf-btn--secondary rf-btn--sm recite-review-hear"
                      onClick={() => (playing ? onStopHearing() : onHear(sura, aya))}
                      aria-busy={playing && loading}
                    >
                      <svg
                        viewBox="0 0 24 24"
                        width="14"
                        height="14"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        {playing ? (
                          <rect x="6" y="6" width="12" height="12" rx="1.5" />
                        ) : (
                          <polygon points="7 4 20 12 7 20 7 4" />
                        )}
                      </svg>
                      {playing ? t.mushaf.stopAyah : t.mushaf.hearAyah}
                    </button>
                  </header>
                  <ul className="recite-review-list">
                    {slips.map((item) => (
                      <li key={item.key}>
                        <button
                          type="button"
                          className="recite-review-row"
                          onClick={() => onGo(item)}
                        >
                          <span className="recite-review-word" lang="ar" dir="rtl">
                            {words.get(item.key)}
                          </span>
                          <span className={slipClass(item.kind)}>{slipLabel(item.kind, t)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
            <p className="recite-review-limits">{t.mushaf.reviewLimits}</p>
          </div>
        </div>
      </aside>
    </>
  );
};

export default ReciteReviewSheet;
