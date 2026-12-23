/**
 * SYNC CONSENT SHEET
 *
 * Asked before an account's first sync on this phone: what is copied to the
 * account, and whether to do it. Nothing is sent until "Turn on sync"
 * (SyncContext). "Not now", the backdrop and Back all mean no; the sync line on
 * the Account page opens it again. Rendered once at the app root.
 */

import React, { useEffect } from "react";
import { useLang } from "../../core/context/LanguageContext";
import { useSync } from "../../core/context/SyncContext";
import { registerOverlay } from "../../core/utils/overlay-registry";
import "./PhoneDataSheet.css";

const SyncConsentSheet: React.FC = () => {
  const { consentOpen, answerConsent } = useSync();
  const { t } = useLang();

  useEffect(
    () => (consentOpen ? registerOverlay(() => answerConsent("no")) : undefined),
    [consentOpen, answerConsent],
  );

  if (!consentOpen) return null;
  const ta = t.account;

  return (
    <div className="phonedata-layer" dir={t.dir}>
      <div className="phonedata-backdrop" onClick={() => answerConsent("no")} />
      <div className="phonedata-sheet" role="dialog" aria-modal="true" aria-labelledby="syncconsent-title">
        <h2 id="syncconsent-title" className="phonedata-title">
          {ta.consentTitle}
        </h2>
        <p className="phonedata-lede">{ta.consentLede}</p>
        <ul className="phonedata-list">
          {ta.consentWhat.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="phonedata-lede">{ta.consentNote}</p>
        <button type="button" className="rf-btn rf-btn--block rf-btn--primary" onClick={() => answerConsent("yes")}>
          {ta.consentYes}
        </button>
        <button type="button" className="phonedata-later" onClick={() => answerConsent("no")}>
          {ta.consentNo}
        </button>
      </div>
    </div>
  );
};

export default SyncConsentSheet;
