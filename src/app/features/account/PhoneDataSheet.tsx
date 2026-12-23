/**
 * PHONE DATA SHEET
 *
 * Asked when someone signs in on a phone that still holds another account's
 * data: merge it into their account, or remove it and load their own. Sync
 * waits for the answer (SyncContext). Both answers are hard to undo, so
 * nothing is preselected and picking one only arms the button that does it.
 * Either answer also turns on sync (sync.service.ts records the consent), so
 * the sheet says so and lists what is copied, as SyncConsentSheet does.
 *
 * Rendered once at the app root. "Decide later", the backdrop and Back close
 * it without choosing; the sync line on the Account page opens it again.
 */

import React, { useEffect, useState } from "react";
import { useLang } from "../../core/context/LanguageContext";
import { useSync, type PhoneDataChoice } from "../../core/context/SyncContext";
import { registerOverlay } from "../../core/utils/overlay-registry";
import "./PhoneDataSheet.css";

const PhoneDataSheet: React.FC = () => {
  const { choiceOpen, closeChoice, choosePhoneData } = useSync();
  const { t } = useLang();
  const [picked, setPicked] = useState<PhoneDataChoice | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // While the answer is being carried out Back is taken but closes nothing.
  useEffect(
    () => (choiceOpen ? registerOverlay(busy ? () => {} : closeChoice) : undefined),
    [choiceOpen, busy, closeChoice],
  );

  useEffect(() => {
    if (choiceOpen) return;
    setPicked(null);
    setFailed(false);
  }, [choiceOpen]);

  if (!choiceOpen) return null;
  const ta = t.account;

  const options: { id: PhoneDataChoice; label: string; note: string; action: string }[] = [
    { id: "add", label: ta.phoneDataAdd, note: ta.phoneDataAddNote, action: ta.phoneDataAddDo },
    { id: "replace", label: ta.phoneDataReplace, note: ta.phoneDataReplaceNote, action: ta.phoneDataReplaceDo },
  ];
  const action = options.find((o) => o.id === picked)?.action ?? ta.phoneDataPick;

  const confirm = async () => {
    if (!picked || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      if (!(await choosePhoneData(picked))) setFailed(true);
    } catch (err) {
      console.error("[sync] could not carry out the phone data choice", err);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="phonedata-layer" dir={t.dir}>
      <div className="phonedata-backdrop" onClick={busy ? undefined : closeChoice} />
      <div className="phonedata-sheet" role="dialog" aria-modal="true" aria-labelledby="phonedata-title">
        <h2 id="phonedata-title" className="phonedata-title">
          {ta.phoneDataTitle}
        </h2>
        <p className="phonedata-lede">{ta.phoneDataLede}</p>
        <div className="phonedata-options" role="radiogroup" aria-labelledby="phonedata-title">
          {options.map((o) => (
            <label key={o.id} className={`phonedata-option${picked === o.id ? " is-picked" : ""}`}>
              <input
                type="radio"
                name="phonedata"
                value={o.id}
                checked={picked === o.id}
                disabled={busy}
                onChange={() => setPicked(o.id)}
                aria-describedby={`phonedata-note-${o.id}`}
              />
              <span className="phonedata-mark" aria-hidden="true" />
              <span className="phonedata-text">
                <span className="phonedata-label">{o.label}</span>
                <span id={`phonedata-note-${o.id}`} className="phonedata-note">
                  {o.note}
                </span>
              </span>
            </label>
          ))}
        </div>
        <p className="phonedata-lede">{ta.phoneDataSync}</p>
        <ul className="phonedata-list">
          {ta.consentWhat.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="phonedata-lede">{ta.consentNote}</p>
        {failed && (
          <p className="phonedata-error" role="alert">
            {ta.phoneDataFailed}
          </p>
        )}
        <button
          type="button"
          className={`rf-btn rf-btn--block ${picked === "replace" ? "phonedata-remove" : "rf-btn--primary"}`}
          disabled={!picked || busy}
          onClick={() => void confirm()}
        >
          {busy ? ta.phoneDataBusy : action}
        </button>
        <button type="button" className="phonedata-later" disabled={busy} onClick={closeChoice}>
          {ta.phoneDataLater}
        </button>
      </div>
    </div>
  );
};

export default PhoneDataSheet;
