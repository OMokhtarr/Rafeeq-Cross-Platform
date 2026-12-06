/**
 * MUSHAF TYPE
 * Opened from Settings → Quran. Each mushaf is a card with a preview of the
 * same page (597) so the line differences are visible before choosing; the
 * tajweed switch here changes the previews too.
 */

import React, { useEffect, useRef, useState } from "react";
import { IonPage, IonContent, useIonViewDidEnter } from "@ionic/react";
import { useHistory } from "react-router-dom";
import { useTheme } from "../../core/context/ThemeContext";
import { useLang } from "../../core/context/LanguageContext";
import { useSyncRefresh } from "../../core/hooks/useSyncRefresh";
import BottomNavBar from "../../shared/components/bottom-nav/BottomNavBar";
import { Switch } from "../../shared/components/controls/Switch";
import type { MushafKind } from "../../core/services/api/mushaf.config";
import { reconcileMushafSelection } from "../../core/services/data/quran.service";
import { MUSHAF_OPTIONS, loadSettings, updateSettings } from "./settings-store";
import { mushafPreviewSrc, PREVIEW_PAGE } from "./mushaf-preview";
import TajweedInfoModal from "./TajweedInfoModal";
import { usePageTour } from "../onboarding/usePageTour";
import { tourAttr } from "../onboarding/tourCatalog";
import "./Settings.css";
import "./MushafSettings.css";

const icon = (children: React.ReactNode) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const PALETTE = icon(
  <>
    <circle cx="13.5" cy="6.5" r="1" />
    <circle cx="17.5" cy="10.5" r="1" />
    <circle cx="8.5" cy="7.5" r="1" />
    <circle cx="6.5" cy="12.5" r="1" />
    <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-5.52-4.48-10-10-10z" />
  </>,
);
const INFO = icon(
  <>
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="16" x2="12" y2="12" />
    <line x1="12" y1="8" x2="12.01" y2="8" />
  </>,
);

const MushafSettings: React.FC = () => {
  const history = useHistory();
  const { isNight } = useTheme();
  const { lang, t, isRTL } = useLang();
  const ts = t.settings;
  const ms = ts.mushafScreen;

  const [mushaf, setMushaf] = useState<MushafKind>(() => loadSettings().mushaf);
  const [tajweed, setTajweed] = useState(() => loadSettings().showTajweedColors);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [active, setActive] = useState(0);
  usePageTour(["mushafType"]);

  const railRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useSyncRefresh(["settings"], () => {
    const s = loadSettings();
    setMushaf(s.mushaf);
    setTajweed(s.showTajweedColors);
  });

  // The page dot follows whichever card is mostly in view. Observed rather
  // than computed from scrollLeft, which runs negative in RTL.
  useEffect(() => {
    const rail = railRef.current;
    if (!rail || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const i = cardRefs.current.indexOf(e.target as HTMLButtonElement);
          if (i >= 0) setActive(i);
        }
      },
      { root: rail, threshold: 0.6 },
    );
    cardRefs.current.forEach((c) => c && io.observe(c));
    return () => io.disconnect();
  }, []);

  // Open on the chosen mushaf. Once the page is on screen: while Ionic is
  // still bringing it in, the rail has no size and a scroll is ignored.
  useIonViewDidEnter(() => {
    const i = MUSHAF_OPTIONS.findIndex((m) => m.kind === mushaf);
    showCard(i, "auto");
  });

  const showCard = (i: number, behavior: ScrollBehavior = "smooth") => {
    const rail = railRef.current;
    const card = cardRefs.current[i];
    if (!rail || !card) return;
    const left = card.offsetLeft - (rail.clientWidth - card.offsetWidth) / 2;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (typeof rail.scrollTo === "function") rail.scrollTo({ left, behavior: still ? "auto" : behavior });
  };

  const pick = (kind: MushafKind) => {
    if (kind === mushaf) return;
    setMushaf(kind);
    updateSettings({ mushaf: kind });
    // After the save, so page fetches that read the stored mushaf agree.
    reconcileMushafSelection();
  };

  const setTajweedOn = (on: boolean) => {
    setTajweed(on);
    updateSettings({ showTajweedColors: on });
  };

  const goBack = () => (history.length > 1 ? history.goBack() : history.replace("/settings"));

  return (
    <IonPage>
      <IonContent>
        <div className="mts-wrapper" dir={isRTL ? "rtl" : "ltr"}>
        <div className="mts-page">
          <header className="mts-header">
            <button type="button" className="mts-back" onClick={goBack} aria-label={ms.back}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {isRTL ? <path d="M5 12h14M12 5l7 7-7 7" /> : <path d="M19 12H5M12 19l-7-7 7-7" />}
              </svg>
            </button>
            <h1 className="mts-title">{ms.title}</h1>
          </header>

          <p className="mts-subtitle">{ms.subtitle}</p>

          <div
            className="mts-rail"
            ref={railRef}
            role="radiogroup"
            aria-label={ms.title}
            {...tourAttr("mushafType.cards")}
          >
            {MUSHAF_OPTIONS.map((m, i) => {
              const selected = m.kind === mushaf;
              const name = lang === "ar" ? m.labelAr : m.labelEn;
              return (
                <button
                  key={m.kind}
                  ref={(el) => {
                    cardRefs.current[i] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={"mts-card" + (selected ? " is-selected" : "")}
                  onClick={() => {
                    pick(m.kind);
                    showCard(i);
                  }}
                >
                  <span className="mts-card-name">{name}</span>
                  <span className="mts-frame">
                    <img
                      className="mts-preview"
                      src={mushafPreviewSrc(m.kind, isNight, tajweed)}
                      alt={`${name}, ${PREVIEW_PAGE}`}
                      width={600}
                      height={1045}
                      draggable={false}
                    />
                    {selected && (
                      <span className="mts-tick" aria-hidden="true">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </span>
                    )}
                  </span>
                  <span className="mts-card-desc">
                    {m.kind === "madani_1405_tajweed" ? ms.desc1405 : ms.desc1421}
                  </span>
                  <span className="mts-card-meta">{ms.pages}</span>
                </button>
              );
            })}
          </div>

          <div className="mts-dots" aria-hidden="true">
            {MUSHAF_OPTIONS.map((m, i) => (
              <span key={m.kind} className={"mts-dot" + (i === active ? " is-active" : "")} />
            ))}
          </div>

          <div className="settings-card mts-options">
            <div className="settings-row">
              <div className="settings-row-info">
                <span className="settings-row-icon">{PALETTE}</span>
                <div className="settings-row-text">
                  <p className="settings-row-label">{ts.tajweed}</p>
                  <p className="settings-row-desc">{ts.tajweedDesc}</p>
                </div>
              </div>
              <div className="settings-row-controls">
                <Switch checked={tajweed} onChange={setTajweedOn} label={ts.tajweed} />
              </div>
            </div>
            <button type="button" className="settings-row mts-row-btn" onClick={() => setRulesOpen(true)}>
              <div className="settings-row-info">
                <span className="settings-row-icon">{INFO}</span>
                <div className="settings-row-text">
                  <p className="settings-row-label">{ms.tajweedRules}</p>
                  <p className="settings-row-desc">{ms.tajweedRulesDesc}</p>
                </div>
              </div>
              <span className="mts-chevron" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  {isRTL ? <polyline points="15 18 9 12 15 6" /> : <polyline points="9 18 15 12 9 6" />}
                </svg>
              </span>
            </button>
          </div>
        </div>
        </div>
      </IonContent>
      <TajweedInfoModal
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        isNight={isNight}
        lang={lang}
        isRTL={isRTL}
      />
      <BottomNavBar active="more" fixed />
    </IonPage>
  );
};

export default MushafSettings;
