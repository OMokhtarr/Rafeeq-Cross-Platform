import React, { useCallback, useEffect, useState } from "react";
import { IonContent, IonPage, useIonToast, useIonViewWillEnter } from "@ionic/react";
import { useHistory } from "react-router-dom";
import { useLang } from "../../../core/context/LanguageContext";
import { countKinds } from "../../../core/hooks/recite/shared/slipCounts";
import {
  deleteRecitation,
  listRecitations,
  MAX_SAVED,
  type SavedRecitation,
} from "../../../core/services/audio/recitations.service";
import { logText } from "../../../core/services/audio/stt/log-text";
import BottomNavBar from "../../../shared/components/bottom-nav/BottomNavBar";
import { SlipCount } from "../ReciteCountersPill";
import { clock, dayLabel, rangeLabel } from "../recite/format";
import ReciteCard from "../recite/ReciteCard";
import "./SavedRecitations.css";

const ICON = {
  viewBox: "0 0 24 24",
  width: 20,
  height: 20,
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

/** The recitations kept on this phone. Tapping one opens its review in the viewer. */
const SavedRecitations: React.FC = () => {
  const { t, lang, isRTL } = useLang();
  const history = useHistory();
  const [presentToast] = useIonToast();
  // Null until they are read.
  const [saved, setSaved] = useState<SavedRecitation[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [deleting, setDeleting] = useState<SavedRecitation | null>(null);

  const reload = useCallback(() => {
    listRecitations()
      .then((all) => {
        setSaved(all);
        setFailed(false);
      })
      .catch((err) => {
        console.log("[recitations] list failed", logText(err));
        setFailed(true);
      });
  }, []);
  useEffect(reload, [reload]);
  useIonViewWillEnter(reload, [reload]);

  // In place of this page, not on top of it: Ionic throws away a page that is
  // gone back from, and the viewer has to keep its Recite Mode.
  const open = ({ id }: SavedRecitation) =>
    history.replace(`/viewer?recitation=${encodeURIComponent(id)}`);

  const remove = async ({ id }: SavedRecitation) => {
    setDeleting(null);
    try {
      await deleteRecitation(id);
      setSaved((before) => before?.filter((it) => it.id !== id) ?? null);
    } catch (err) {
      console.log("[recitations] delete failed", logText(err));
      presentToast({ message: t.mushaf.deleteFailed, duration: 2500, position: "bottom" });
    }
  };

  return (
    <IonPage>
      <IonContent>
        <div className="sr-page" dir={isRTL ? "rtl" : "ltr"}>
          <header className="sr-header">
            <button
              type="button"
              className="sr-back"
              onClick={() =>
                history.length > 1 ? history.goBack() : history.replace("/viewer")
              }
              aria-label={t.mushaf.goBack}
            >
              <svg {...ICON} strokeWidth="2">
                <path d={isRTL ? "M5 12h14M13 5l7 7-7 7" : "M19 12H5M12 5l-7 7 7 7"} />
              </svg>
            </button>
            <div className="sr-titles">
              <h1>{t.mushaf.savedRecitations}</h1>
              {!!saved?.length && <p>{t.mushaf.savedOf(saved.length, MAX_SAVED)}</p>}
            </div>
          </header>

          {failed && !saved && <p className="sr-empty">{t.mushaf.listFailed}</p>}
          {saved?.length === 0 && <p className="sr-empty">{t.mushaf.savedEmpty}</p>}
          <ul className="sr-list">
            {saved?.map((it) => {
              const name = rangeLabel(it.from, it.to, lang);
              const counts = countKinds(it.slips);
              return (
                <li key={it.id} className="sr-row">
                  <button
                    type="button"
                    className="sr-open"
                    onClick={() => open(it)}
                  >
                    <span className="sr-what">
                      <span className="sr-name">{name}</span>
                      <span className="sr-when">
                        {dayLabel(it.recordedAt, lang)}
                        {lang === "ar" ? "، " : ", "}
                        {clock(it.durationMs)}
                      </span>
                    </span>
                    <span className="rec-counts">
                      <SlipCount kind="mistake" count={counts.mistakes} />
                      <SlipCount kind="tajweed" count={counts.tajweed} />
                    </span>
                  </button>
                  <button
                    type="button"
                    className="sr-delete"
                    onClick={() => setDeleting(it)}
                    aria-label={`${t.mushaf.deleteLabel}: ${name}`}
                  >
                    <svg {...ICON} strokeWidth="1.8">
                      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
                    </svg>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </IonContent>
      <BottomNavBar active="quran" fixed />
      {deleting && (
        <ReciteCard
          title={t.mushaf.deleteRecitation}
          onCancel={() => setDeleting(null)}
          actions={
            <>
              <button
                type="button"
                className="rf-btn rf-btn--secondary"
                onClick={() => setDeleting(null)}
              >
                {t.mushaf.goBack}
              </button>
              <button
                type="button"
                className="rf-btn rf-btn--primary"
                onClick={() => void remove(deleting)}
              >
                {t.mushaf.deleteLabel}
              </button>
            </>
          }
        >
          {rangeLabel(deleting.from, deleting.to, lang)}
          {lang === "ar" ? "، " : ", "}
          {dayLabel(deleting.recordedAt, lang)}
        </ReciteCard>
      )}
    </IonPage>
  );
};

export default SavedRecitations;
