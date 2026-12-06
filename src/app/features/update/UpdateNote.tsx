/**
 * UPDATE NOTE
 *
 * The "A new version of Rafeeq is ready" card. Rendered once at the app root,
 * inside TourProvider. It asks Google Play on launch and each time the app
 * returns to the foreground; when Play offers a version the user hasn't seen
 * the card for, it shows — once onboarding has nothing on screen. "Update"
 * opens the Play Store page; "Later", the backdrop and Back close it. Either
 * way that version is not offered again.
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import { App as CapApp } from "@capacitor/app";
import { useLang } from "../../core/context/LanguageContext";
import { registerOverlay } from "../../core/utils/overlay-registry";
import {
  checkForUpdate,
  markOffered,
  openStore,
  shouldOffer,
} from "../../core/services/native/app-update.service";
import { useOnboardingIdle } from "../onboarding/TourProvider";
import "./UpdateNote.css";

const UpdateNote: React.FC = () => {
  const { t } = useLang();
  const idle = useOnboardingIdle();
  const [offered, setOffered] = useState<number | null>(null);
  const offeredRef = useRef(offered);
  offeredRef.current = offered;

  useEffect(() => {
    let live = true;
    let checking = false;
    const run = async () => {
      if (checking || offeredRef.current !== null) return;
      checking = true;
      const code = await checkForUpdate();
      checking = false;
      if (live && shouldOffer(code)) setOffered(code);
    };
    void run();
    const resume = CapApp.addListener("resume", () => void run());
    return () => {
      live = false;
      void resume.then((h) => h.remove());
    };
  }, []);

  const close = useCallback(() => {
    const code = offeredRef.current;
    if (code === null) return;
    markOffered(code);
    setOffered(null);
  }, []);

  const visible = offered !== null && idle;

  // Android Back and the edge swipe close the topmost registered overlay
  // first (App.tsx), and page tours wait while one is open.
  useEffect(() => (visible ? registerOverlay(close) : undefined), [visible, close]);

  if (!visible) return null;
  const tu = t.update;

  const update = () => {
    close();
    void openStore();
  };

  return (
    <div className="update-note-layer" dir={t.dir}>
      <div className="update-note-backdrop" onClick={close} />
      <div className="update-note" role="dialog" aria-modal="true" aria-labelledby="update-note-title">
        <h2 id="update-note-title" className="update-note-title">
          {tu.noteTitle}
        </h2>
        <p className="update-note-line">{tu.noteLine}</p>
        <button type="button" className="update-note-cta" onClick={update}>
          {tu.noteCta}
        </button>
        <button type="button" className="update-note-dismiss" onClick={close}>
          {tu.noteDismiss}
        </button>
      </div>
    </div>
  );
};

export default UpdateNote;
