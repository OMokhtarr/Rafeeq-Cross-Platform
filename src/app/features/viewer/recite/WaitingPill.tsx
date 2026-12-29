import React from "react";
import { useLang } from "../../../core/context/LanguageContext";
import { pillSide } from "../ReciteCountersPill";
import type { ReviewSession } from "./reviewSession";

interface Props {
  session: ReviewSession;
  page: number;
  onOpen: () => void;
  /** Puts the session away for good. */
  onClose: () => void;
}

/** Leads back to a review that was left, in the band of the bottom nav, beside
 *  the page number. */
const WaitingPill: React.FC<Props> = ({ session, page, onOpen, onClose }) => {
  const { t } = useLang();
  const canBeSaved = session.sound === "ready" || session.sound === "preparing";
  return (
    <div className={`rec-pill rec-pill--bottom rec-pill--waiting ${pillSide(page)}`}>
      <button
        type="button"
        className="rec-review-icon"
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
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
      <p className="rec-pill-note" role="status">
        {canBeSaved ? t.mushaf.notSaved : t.mushaf.reviewTitle}
      </p>
      <button type="button" className="rf-btn rf-btn--primary rec-pill-btn" onClick={onOpen}>
        {t.mushaf.reviewOpen}
      </button>
    </div>
  );
};

export default WaitingPill;
