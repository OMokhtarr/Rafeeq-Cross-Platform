import React from "react";
import type { ReciteMistake } from "../../core/hooks/recite/shared/useLatestMistake";
import { useLang } from "../../core/context/LanguageContext";
import { toHindiNumbers } from "../../core/utils/arabic.util";
import "./ReciteMistakeBar.css";

interface Props {
  mistake: ReciteMistake;
  /** The ayah is loading or playing. */
  active: boolean;
  loading: boolean;
  onHear: () => void;
  onStop: () => void;
  onClose: () => void;
}

/** Names the last mistake and plays its ayah. Sits over the bottom nav, so it
 *  never covers the page. */
const ReciteMistakeBar: React.FC<Props> = ({
  mistake,
  active,
  loading,
  onHear,
  onStop,
  onClose,
}) => {
  const { t, lang } = useLang();
  const aya = lang === "ar" ? toHindiNumbers(mistake.aya) : String(mistake.aya);
  return (
    <div className="recite-mistake-bar">
      <div className="recite-mistake-inner">
        <button
          type="button"
          className="recite-mistake-close"
          onClick={onClose}
          aria-label={t.mushaf.closeLabel}
        >
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <line x1="6" y1="6" x2="18" y2="18" />
            <line x1="18" y1="6" x2="6" y2="18" />
          </svg>
        </button>
        <p className="recite-mistake-text" role="status">
          <span className="recite-mistake-kind">
            {mistake.kind === "missed" ? t.mushaf.mistakeMissed : t.mushaf.mistakeWrong}
          </span>{" "}
          <span className="recite-mistake-aya">{t.mushaf.mistakeAyah(aya)}</span>
        </p>
        <button
          type="button"
          className="rf-btn rf-btn--primary recite-mistake-hear"
          onClick={active ? onStop : onHear}
          aria-busy={loading}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
            {active ? (
              <rect x="6" y="6" width="12" height="12" rx="1.5" />
            ) : (
              <polygon points="7 4 20 12 7 20 7 4" />
            )}
          </svg>
          {active ? t.mushaf.stopAyah : t.mushaf.hearAyah}
        </button>
      </div>
    </div>
  );
};

export default ReciteMistakeBar;
