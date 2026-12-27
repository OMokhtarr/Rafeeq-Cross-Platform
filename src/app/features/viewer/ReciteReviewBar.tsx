import React from "react";
import { useLang } from "../../core/context/LanguageContext";
import "./ReciteMistakeBar.css";

interface Props {
  count: number;
  onOpen: () => void;
  onClose: () => void;
}

/** Offers the review after a recording, in the mistake bar's place. */
const ReciteReviewBar: React.FC<Props> = ({ count, onOpen, onClose }) => {
  const { t } = useLang();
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
          {t.mushaf.reviewCount(count)}
        </p>
        <button
          type="button"
          className="rf-btn rf-btn--primary recite-mistake-hear"
          onClick={onOpen}
        >
          {t.mushaf.reviewOpen}
        </button>
      </div>
    </div>
  );
};

export default ReciteReviewBar;
