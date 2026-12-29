import React from "react";
import type { SlipCounts } from "../../core/hooks/recite/shared/slipCounts";
import type { ReciteMistake } from "../../core/hooks/recite/shared/useLatestMistake";
import { useLang } from "../../core/context/LanguageContext";
import { toHindiNumbers } from "../../core/utils/arabic.util";
import { tourAttr } from "../onboarding/tourCatalog";
import { slipClass, slipLabel } from "./slipLabel";
import "./ReciteCountersPill.css";

type CountKind = "mistake" | "tajweed";

/** A crossed circle for a word mistake; a madd wave over a curve for tajweed. */
export const SlipIcon: React.FC<{ kind: CountKind }> = ({ kind }) => (
  <svg
    className={`slip-icon slip-icon--${kind}`}
    viewBox="0 0 24 24"
    width="20"
    height="20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {kind === "mistake" ? (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M9 9l6 6M15 9l-6 6" />
      </>
    ) : (
      <>
        <path d="M5 7c2.5-4 5.5-3 7-1s5 2 7-2" />
        <path d="M3 14v2c0 3 3 4 9 4s9-1 9-4v-2" />
      </>
    )}
  </svg>
);

/** One number with its icon, read out as "2 mistakes". Dimmed at zero: no tick,
 *  since the app cannot check everything. */
export const SlipCount: React.FC<{ kind: CountKind; count: number }> = ({ kind, count }) => {
  const { t, lang } = useLang();
  const label = kind === "mistake" ? t.mushaf.mistakesCount : t.mushaf.tajweedCount;
  return (
    <span
      className={`rec-count${count === 0 ? " rec-count--zero" : ""}`}
      role="img"
      aria-label={label(count)}
    >
      <SlipIcon kind={kind} />
      {lang === "ar" ? toHindiNumbers(count) : count}
    </span>
  );
};

/** The side class that keeps a bottom pill clear of the page number: right on
 *  odd pages, left on even ones. */
export const pillSide = (page: number): string =>
  page % 2 === 1 ? "rec-pill--odd" : "rec-pill--even";

interface Props {
  counts: SlipCounts;
  /** False when tajweed notes are switched off in Settings. */
  showTajweed: boolean;
  latest: ReciteMistake | null;
  identifying: boolean;
  page: number;
  /** The ayah of `latest` is loading or playing. */
  hearing: boolean;
  loading: boolean;
  onHear: () => void;
  onStop: () => void;
}

/** The bottom bar while reciting: both counts, the latest slip, and its ayah by
 *  the reciter. Sits in the band the bottom nav leaves, beside the page number,
 *  so it never covers the page. */
const ReciteCountersPill: React.FC<Props> = ({
  counts,
  showTajweed,
  latest,
  identifying,
  page,
  hearing,
  loading,
  onHear,
  onStop,
}) => {
  const { t, lang } = useLang();
  const clean = counts.mistakes + counts.tajweed === 0;
  const waiting = identifying ? t.mushaf.reciteBegin : clean ? t.mushaf.noSlipsYet : "";
  return (
    <div className={`rec-pill rec-pill--bottom ${pillSide(page)}`}>
      <span className="rec-counts" {...tourAttr("viewer.reciteBar.counters")}>
        <SlipCount kind="mistake" count={counts.mistakes} />
        {showTajweed && <SlipCount kind="tajweed" count={counts.tajweed} />}
      </span>
      <div className="rec-pill-say">
        {/* Always there, so a screen reader reads each new slip, and only that. */}
        <p role="status">
          {latest && (
            <>
              <span className={slipClass(latest.kind)}>{slipLabel(latest.kind, t)}</span>{" "}
              <span className="rec-pill-sub">
                {t.mushaf.mistakeAyah(lang === "ar" ? toHindiNumbers(latest.aya) : String(latest.aya))}
              </span>
            </>
          )}
        </p>
        {!latest && <p className="rec-pill-quiet">{waiting}</p>}
      </div>
      {latest && (
        <button
          type="button"
          className="rec-pill-play"
          onClick={hearing ? onStop : onHear}
          aria-busy={loading}
          aria-label={hearing ? t.mushaf.stopAyah : t.mushaf.hearAyah}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
            {hearing ? (
              <rect x="6" y="6" width="12" height="12" rx="1.5" />
            ) : (
              <polygon points="8 4 20 12 8 20" />
            )}
          </svg>
        </button>
      )}
    </div>
  );
};

export default ReciteCountersPill;
