/**
 * WIDGETS
 * Opened from Settings: every home-screen widget the app has, in one place.
 * Each can be added from here and, once it is on the home screen, restyled
 * through its gear (a native screen, PrayerWidgetConfigActivity).
 *
 * Android only. An iPhone app can neither add its widgets nor restyle them,
 * so there the page says how to add one by hand.
 *
 * The launcher's "add widget" dialog opens over the app and never reports
 * back, so placement is re-read whenever the app resumes. That also covers a
 * widget added or removed by hand: it can only happen outside the app.
 */
import React, { useCallback, useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { IonPage, IonContent } from "@ionic/react";
import { useHistory } from "react-router-dom";
import { usePageTour } from "../onboarding/usePageTour";
import { tourAttr } from "../onboarding/tourCatalog";
import { useLang } from "../../core/context/LanguageContext";
import { useTheme } from "../../core/context/ThemeContext";
import {
  getWidgetInfo,
  openAppSettings,
  openHomeScreen,
  openWidgetSettings,
  requestPinWidget,
  syncAppTheme,
  type WidgetKind,
} from "../../core/services/prayer/prayer-times.service";
import BottomNavBar from "../../shared/components/bottom-nav/BottomNavBar";
import "./Settings.css";
import "./MushafSettings.css";
import "./Widgets.css";

const KINDS: readonly WidgetKind[] = [
  "verse",
  "hifz",
  "tracker",
  "azkar",
  "prayer",
  "prayerList",
  "prayerWide",
];

/** Makers whose phones keep the permission under "Other permissions". */
const XIAOMI = ["xiaomi", "redmi", "poco"];

const GearIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-2.8 1.17V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-2.8-1.17l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 3.09 14H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.17-2.8l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 2.8 1.17l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 20.91 10H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
);

/** How to let the app add widgets, where the phone asks for permission first. */
const PermissionSteps: React.FC<{ maker: string }> = ({ maker }) => {
  const { t } = useLang();
  const w = t.settings.widgets;
  const steps = XIAOMI.includes(maker) ? w.stepsXiaomi : w.steps;
  return (
    <div className="wdg-steps">
      <ol className="wdg-steps-list">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <button type="button" className="rf-btn rf-btn--primary rf-btn--block" onClick={() => void openAppSettings()}>
        {w.openAppSettings}
      </button>
      <p className="wdg-steps-note">{w.stepsFallback}</p>
    </div>
  );
};

const Widgets: React.FC = () => {
  const history = useHistory();
  const { t, isRTL } = useLang();
  const { isNight } = useTheme();
  const w = t.settings.widgets;
  const android = Capacitor.getPlatform() === "android";

  // Null until the phone has answered, so no button shows that then goes.
  const [supported, setSupported] = useState<boolean | null>(null);
  const [maker, setMaker] = useState("");
  const [placed, setPlaced] = useState<Partial<Record<WidgetKind, number>>>({});
  const [blocked, setBlocked] = useState<WidgetKind | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);

  usePageTour(["widgets"], { ready: supported === true });

  const refresh = useCallback(async () => {
    const infos = await Promise.all(KINDS.map((k) => getWidgetInfo(k)));
    setSupported(infos.some((i) => i.supported));
    setMaker(infos[0].maker ?? "");
    setPlaced(Object.fromEntries(KINDS.map((k, i) => [k, infos[i].placed])));
  }, []);

  useEffect(() => {
    if (!android) return;
    void refresh();
    const handle = CapApp.addListener("resume", () => void refresh());
    return () => {
      handle.then((h) => h.remove());
    };
  }, [android, refresh]);

  // A widget placed since the warning was raised settles it.
  useEffect(() => {
    if (blocked && (placed[blocked] ?? 0) > 0) setBlocked(null);
  }, [blocked, placed]);

  const add = async (kind: WidgetKind) => {
    setBlocked(null);
    const { blocked: refused, alreadyPlaced } = await requestPinWidget(kind);
    if (alreadyPlaced) {
      await openHomeScreen();
      return;
    }
    if (refused) setBlocked(kind);
  };

  // The settings screen is native and cannot read the app's stored theme, so
  // it is sent across first; without it the screen can open in the wrong one.
  const customise = async (kind: WidgetKind) => {
    await syncAppTheme(isNight);
    await openWidgetSettings(kind);
  };

  const goBack = () => (history.length > 1 ? history.goBack() : history.replace("/settings"));

  const howTo = (
    <div className="settings-card">
      <div className="settings-row">
        <div className="settings-row-text">
          <p className="settings-row-label">{w.howTo}</p>
          <p className="settings-row-desc">{w.howToDesc}</p>
        </div>
      </div>
    </div>
  );

  return (
    <IonPage>
      <IonContent>
        <div className="mts-wrapper" dir={isRTL ? "rtl" : "ltr"}>
          <div className="mts-page">
            <header className="mts-header">
              <button type="button" className="mts-back" onClick={goBack} aria-label={w.back}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {isRTL ? <path d="M5 12h14M12 5l7 7-7 7" /> : <path d="M19 12H5M12 19l-7-7 7-7" />}
                </svg>
              </button>
              <h1 className="mts-title">{w.title}</h1>
            </header>

            <div className="wdg-body">
              {(!android || supported === false) && howTo}

              {android && supported !== null && (
                <div className="settings-card" {...tourAttr("widgets.list")}>
                  {KINDS.map((kind) => {
                    const isPlaced = (placed[kind] ?? 0) > 0;
                    const { label, desc } = w.kinds[kind];
                    return (
                      <React.Fragment key={kind}>
                        <div className="settings-row">
                          <div className="settings-row-text">
                            <p className="settings-row-label">{label}</p>
                            <p className="settings-row-desc">{isPlaced ? w.placed : desc}</p>
                          </div>
                          {isPlaced ? (
                            <div className="wdg-actions">
                              <button type="button" className="settings-sync-btn" onClick={() => void openHomeScreen()}>
                                {w.show}
                              </button>
                              <button
                                type="button"
                                className="wdg-gear"
                                onClick={() => void customise(kind)}
                                aria-label={`${w.customise}: ${label}`}
                              >
                                <GearIcon />
                              </button>
                            </div>
                          ) : (
                            supported && (
                              <button type="button" className="settings-sync-btn" onClick={() => void add(kind)}>
                                {w.add}
                              </button>
                            )
                          )}
                        </div>
                        {blocked === kind && (
                          <div className="settings-row wdg-blocked" role="status">
                            <p className="settings-sync-note settings-sync-note--error">{w.blocked}</p>
                            <PermissionSteps maker={maker} />
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              )}

              {/* Some phones drop the request without telling the app, so the
                  steps are always here and not only after a refusal. */}
              {android && supported && !blocked && (
                <div className="settings-card">
                  <button
                    type="button"
                    className="settings-row settings-row--nav"
                    aria-expanded={helpOpen}
                    onClick={() => setHelpOpen((o) => !o)}
                  >
                    <div className="settings-row-text">
                      <p className="settings-row-label">{w.helpTitle}</p>
                      <p className="settings-row-desc">{w.helpDesc}</p>
                    </div>
                    <span className={"settings-row-chevron wdg-chevron" + (helpOpen ? " is-open" : "")} aria-hidden="true">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </span>
                  </button>
                  {helpOpen && (
                    <div className="settings-row wdg-blocked">
                      <PermissionSteps maker={maker} />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </IonContent>
      <BottomNavBar active="more" fixed />
    </IonPage>
  );
};

export default Widgets;
