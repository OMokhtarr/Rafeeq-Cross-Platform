import React, { useRef, useState } from "react";
import { useLang } from "../../../core/context/LanguageContext";
import {
  listRecitations,
  MAX_SAVED,
  saveRecitation,
  type SavedRecitation,
} from "../../../core/services/audio/recitations.service";
import { logText } from "../../../core/services/audio/stt/log-text";
import { tourAttr } from "../../onboarding/tourCatalog";
import { dayLabel, rangeLabel } from "./format";
import ReciteCard from "./ReciteCard";
import { toSaved, type ReviewSession } from "./reviewSession";

export type SaveAnswer = "saved" | "declined";

interface Props {
  session: ReviewSession;
  /** Null until the user has answered. */
  answer: SaveAnswer | null;
  onSaved: () => void;
  onDeclined: () => void;
  /** Opens the list of saved recitations. */
  onShowSaved: () => void;
}

/** Asks whether to keep the session, at the bottom of its review. When the list is
 *  full it first names the one that would have to go. */
const SaveQuestion: React.FC<Props> = ({ session, answer, onSaved, onDeclined, onShowSaved }) => {
  const { t, lang } = useLang();
  const [failed, setFailed] = useState(false);
  const [oldest, setOldest] = useState<SavedRecitation | null>(null);
  const busyRef = useRef(false);

  const save = async (replaceId?: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setFailed(false);
    setOldest(null);
    try {
      if (replaceId === undefined) {
        const saved = await listRecitations();
        if (saved.length >= MAX_SAVED) {
          setOldest(saved[saved.length - 1]);
          return;
        }
      }
      await saveRecitation(toSaved(session), replaceId);
      onSaved();
    } catch (err) {
      console.log("[recitations] save failed", logText(err));
      setFailed(true);
    } finally {
      busyRef.current = false;
    }
  };

  if (answer === "declined") return null;
  if (answer === "saved") {
    return (
      <div className="rec-pill rec-pill--bottom">
        <p className="rec-pill-note" role="status">
          {t.mushaf.saved}
        </p>
        <button
          type="button"
          className="rf-btn rf-btn--secondary rec-pill-btn"
          onClick={onShowSaved}
        >
          {t.mushaf.savedRecitations}
        </button>
      </div>
    );
  }
  return (
    <>
      <div className="rec-pill rec-pill--bottom" {...tourAttr("viewer.review.save")}>
        {failed ? (
          <p className="rec-pill-note rec-pill-note--small" role="alert">
            {t.mushaf.saveFailed}
          </p>
        ) : (
          <p className="rec-pill-note">{t.mushaf.saveQuestion}</p>
        )}
        <button type="button" className="rf-btn rf-btn--secondary rec-pill-btn" onClick={onDeclined}>
          {t.mushaf.dontSave}
        </button>
        <button
          type="button"
          className="rf-btn rf-btn--primary rec-pill-btn"
          onClick={() => void save()}
        >
          {t.mushaf.save}
        </button>
      </div>
      {oldest && (
        <ReciteCard
          title={t.mushaf.fullTitle(MAX_SAVED)}
          onCancel={() => setOldest(null)}
          actions={
            <>
              <button
                type="button"
                className="rf-btn rf-btn--secondary"
                onClick={() => setOldest(null)}
              >
                {t.mushaf.goBack}
              </button>
              <button
                type="button"
                className="rf-btn rf-btn--primary"
                onClick={() => void save(oldest.id)}
              >
                {t.mushaf.replaceOldest}
              </button>
            </>
          }
        >
          {t.mushaf.fullBody(
            rangeLabel(oldest.from, oldest.to, lang),
            dayLabel(oldest.recordedAt, lang),
          )}
        </ReciteCard>
      )}
    </>
  );
};

export default SaveQuestion;
