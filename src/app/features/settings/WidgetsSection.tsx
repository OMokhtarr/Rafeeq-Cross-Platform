/**
 * WIDGETS SECTION (Settings)
 * Every home-screen widget the app has, each with a button that asks the
 * launcher to add it, or that shows it once it is there.
 *
 * The buttons are Android only, and only where the launcher accepts pin
 * requests: the section is absent rather than full of buttons that cannot
 * work. People can still add any widget the usual way, by long-pressing the
 * home screen, and on an iPhone that is the only way, so there the section
 * says how.
 *
 * The launcher's "add widget" dialog opens over the app and never reports
 * back, so placement is re-read whenever the app resumes. That also covers a
 * widget added or removed by hand: it can only happen outside the app.
 */
import React, { useCallback, useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { useLang } from "../../core/context/LanguageContext";
import {
  getWidgetInfo,
  openAppSettings,
  openHomeScreen,
  requestPinWidget,
  type WidgetKind,
} from "../../core/services/prayer/prayer-times.service";
import type { TourRef } from "../onboarding/tourCatalog";

const KINDS: readonly WidgetKind[] = ["verse", "hifz", "tracker", "azkar", "prayer"];

interface Props {
  /** The onboarding step that points at this section. */
  tour?: TourRef;
}

const WidgetsSection: React.FC<Props> = ({ tour }) => {
  const { t } = useLang();
  const ts = t.settings;
  const tp = t.prayerTimes;

  const [supported, setSupported] = useState(false);
  const [placed, setPlaced] = useState<Partial<Record<WidgetKind, number>>>({});
  const [blocked, setBlocked] = useState<WidgetKind | null>(null);

  const refresh = useCallback(async () => {
    if (Capacitor.getPlatform() !== "android") return;
    const infos = await Promise.all(KINDS.map((k) => getWidgetInfo(k)));
    setSupported(infos.some((i) => i.supported));
    const next: Partial<Record<WidgetKind, number>> = {};
    KINDS.forEach((k, i) => {
      next[k] = infos[i].placed;
    });
    setPlaced(next);
  }, []);

  useEffect(() => {
    void refresh();
    if (Capacitor.getPlatform() !== "android") return;
    const handle = CapApp.addListener("resume", () => void refresh());
    return () => {
      handle.then((h) => h.remove());
    };
  }, [refresh]);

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

  if (Capacitor.getPlatform() === "ios") {
    return (
      <div className="settings-section" data-tour={tour}>
        <p className="settings-section-title">{ts.sectionWidgets}</p>
        <div className="settings-card">
          <div className="settings-row">
            <div className="settings-row-info">
              <div className="settings-row-text">
                <p className="settings-row-label">{ts.widgetHowTo}</p>
                <p className="settings-row-desc">{ts.widgetHowToDesc}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!supported) return null;

  const copy: Record<WidgetKind, { label: string; desc: string }> = {
    prayer: { label: ts.widgetPrayer, desc: ts.widgetPrayerDesc },
    verse: { label: ts.widgetVerse, desc: ts.widgetVerseDesc },
    hifz: { label: ts.widgetHifz, desc: ts.widgetHifzDesc },
    azkar: { label: ts.widgetAzkar, desc: ts.widgetAzkarDesc },
    tracker: { label: ts.widgetTracker, desc: ts.widgetTrackerDesc },
  };

  return (
    <div className="settings-section" data-tour={tour}>
      <p className="settings-section-title">{ts.sectionWidgets}</p>
      <div className="settings-card">
        {KINDS.map((kind) => {
          const isPlaced = (placed[kind] ?? 0) > 0;
          return (
            <React.Fragment key={kind}>
              <div className="settings-row">
                <div className="settings-row-info">
                  <div className="settings-row-text">
                    <p className="settings-row-label">{copy[kind].label}</p>
                    <p className="settings-row-desc">
                      {isPlaced ? tp.widgetPlacedStatus : copy[kind].desc}
                    </p>
                  </div>
                </div>
                <button
                  className="settings-sync-btn"
                  onClick={() => void (isPlaced ? openHomeScreen() : add(kind))}
                >
                  {isPlaced ? ts.widgetShow : ts.widgetAdd}
                </button>
              </div>
              {blocked === kind && (
                <div className="settings-row">
                  <p className="settings-sync-note settings-sync-note--error" role="status">
                    {tp.widgetBlocked}
                  </p>
                  <button className="settings-sync-btn" onClick={() => void openAppSettings()}>
                    {tp.widgetOpenSettings}
                  </button>
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
};

export default WidgetsSection;
