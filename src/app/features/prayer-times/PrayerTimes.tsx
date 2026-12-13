/**
 * PRAYER TIMES PAGE
 * Reached from More by either the qibla card or the times card — one page
 * holding both. The compass header sits on top, then the daily times with the
 * next prayer highlighted and a live countdown. There is no view switch:
 * nothing is hidden behind a tab.
 *
 * Settings do not live on the page. The ⋮ opens a menu sheet, and each of its
 * rows opens a sheet of its own — shown times, widget, calculation. They are
 * set once and rarely revisited, so a permanent place here cost more
 * attention than they earned, and the timetable is what the page is for.
 *
 * A missing location is a designed state, not an error: `hasLocation: false`
 * is the normal first-run condition until the user grants a fix, so it gets
 * an explanation and a button rather than a spinner or a toast.
 *
 * `times` may omit individual keys and `next` may be null even when times
 * exist — both happen inside the midnight-sun window at high latitude
 * (see PrayerTimesEngine.kt / prayer-times.service.ts). Rows for absent keys
 * are skipped, and a null `next` simply renders without a countdown.
 */

import React, { useCallback, useEffect, useRef, useState } from "react";
import { IonPage, IonContent, useIonViewWillEnter } from "@ionic/react";
import { useLang } from "../../core/context/LanguageContext";
import BottomNavBar from "../../shared/components/bottom-nav/BottomNavBar";
import QiblaHeader from "./QiblaHeader";
import ShowTimesSheet from "./ShowTimesSheet";
import PrayerMenuSheet, { AlarmIcon, type PrayerMenuTarget } from "./PrayerMenuSheet";
import AlarmsSheet from "./AlarmsSheet";
import WidgetSettingsSheet from "./WidgetSettingsSheet";
import CalculationSheet, { METHOD_LABEL_KEY, MADHABS } from "./CalculationSheet";
import HijriCalendarSheet from "./HijriCalendarSheet";
import {
  loadPrayerDay,
  requestLocation,
  getPrayerConfig,
  setPrayerConfig,
  getVisibleTimes,
  getPlace,
  onPlaceChanged,
  getWidgetInfo,
} from "../../core/services/prayer/prayer-times.service";
import {
  ADDITIONAL_KEYS,
  PRAYER_KEYS,
  PRAYER_METHODS,
  type PrayerKey,
  type PrayerMadhab,
  type PrayerMethod,
  type PrayerDay,
} from "../../core/services/prayer/prayer-times.types";
import {
  alarmsSupported,
  loadAlarms,
} from "../../core/services/prayer/prayer-alarms.service";
import type {
  AlarmPrayer,
  AlarmSettings,
  PrayerAlarmWithNext,
} from "../../core/services/prayer/prayer-alarms.types";
import { toHindiNumbers } from "../../core/utils/arabic.util";
import { usePageTour } from "../onboarding/usePageTour";
import { tourAttr } from "../onboarding/tourCatalog";
import "./PrayerTimes.css";

const ALL_ROW_KEYS: PrayerKey[] = [...PRAYER_KEYS, ...ADDITIONAL_KEYS];

function formatCountdown(msRemaining: number, lang: string): string {
  const totalSeconds = Math.max(0, Math.floor(msRemaining / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (lang === "ar") {
    if (hours > 0) {
      return `${toHindiNumbers(hours)}س ${toHindiNumbers(minutes)}د`;
    }
    if (minutes > 0) {
      return `${toHindiNumbers(minutes)}د ${toHindiNumbers(seconds)}ث`;
    }
    return `${toHindiNumbers(seconds)}ث`;
  }

  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

const PrayerTimes: React.FC = () => {
  const { t, lang, isRTL } = useLang();
  const tp = t.prayerTimes;

  const [day, setDay] = useState<PrayerDay | null>(null);
  usePageTour(["prayerTimes.setup"], { ready: day !== null && !day.hasLocation });
  usePageTour(["prayerTimes"], { ready: !!day?.hasLocation });
  usePageTour(["prayerTimes.alarms"], { ready: !!day?.hasLocation && alarmsSupported() });
  usePageTour(["prayerTimes.calendar"], { ready: !!day?.hasLocation });
  const [config, setConfig] = useState<{
    method: PrayerMethod;
    madhab: PrayerMadhab;
  } | null>(null);
  const [visible, setVisible] = useState<PrayerKey[] | null>(null);
  const [place, setPlace] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<
    "denied" | "services-off" | "failed" | null
  >(null);
  // A refresh while times are already on screen reports back briefly as a
  // pop-up rather than a standing note: the page is still correct, so the
  // message only needs to be seen, not kept. Success is reported too — a
  // re-fix in the same place changes nothing visible, and without it a tap
  // looks like it did nothing.
  const [toastVisible, setToastVisible] = useState(false);
  const [locationUpdated, setLocationUpdated] = useState(false);
  useEffect(() => {
    if (!toastVisible) return;
    const id = setTimeout(() => setToastVisible(false), 4000);
    return () => clearTimeout(id);
  }, [toastVisible]);
  // Which sheet is on screen, if any. One value rather than a flag per
  // sheet: they are steps in a single stack, never open at once, and a flag
  // each would let two of them be true.
  const [sheet, setSheet] = useState<"menu" | "calendar" | PrayerMenuTarget | null>(null);
  const [widget, setWidget] = useState<{
    supported: boolean;
    placed: number;
  } | null>(null);
  const [alarmData, setAlarmData] = useState<{
    alarms: PrayerAlarmWithNext[];
    settings: AlarmSettings;
  } | null>(null);
  // Where the Alarms sheet was opened from decides where its back arrow
  // goes: the menu, or straight off the page from a row's alarm icon.
  const [alarmsFrom, setAlarmsFrom] = useState<{
    via: "menu" | "row";
    prayer: AlarmPrayer | null;
  }>({ via: "menu", prayer: null });
  const [now, setNow] = useState(() => Date.now());
  const requestingRef = useRef(false);

  // Android only; elsewhere alarms cannot ring and the feature stays hidden.
  const loadAlarmData = useCallback(async () => {
    if (!alarmsSupported()) return;
    try {
      setAlarmData(await loadAlarms());
    } catch {
      // Keeps the last list rather than blanking the menu row.
    }
  }, []);

  const load = useCallback(async () => {
    const [cfg, d, v, p, w] = await Promise.all([
      getPrayerConfig(),
      loadPrayerDay(),
      getVisibleTimes(),
      getPlace(),
      // Re-read on every load, not once on mount: the widget is added and
      // removed on the home screen, outside this page entirely, so the count
      // is only ever right as of the moment the page is entered.
      getWidgetInfo(),
    ]);
    setConfig({ method: cfg.method, madhab: cfg.madhab });
    setDay(d);
    setVisible(v);
    setPlace(p);
    setWidget(w);
    // Next ring times depend on today's prayer times, so they are re-read
    // with them.
    loadAlarmData();
  }, [loadAlarmData]);

  useEffect(() => {
    load();
  }, [load]);

  useIonViewWillEnter(() => {
    load();
  });

  // The place name resolves on the network after a fix has been stored and
  // the page has reloaded, so it arrives on its own.
  useEffect(
    () =>
      onPlaceChanged(() => {
        getPlace().then(setPlace);
      }),
    []
  );

  const nextAt = day?.next?.at.getTime();

  // Tick once a second while a next prayer is known; reload when it elapses
  // so `next` advances to the following prayer.
  useEffect(() => {
    if (nextAt === undefined) return;
    const id = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= nextAt) {
        clearInterval(id);
        load();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [nextAt, load]);

  const hadTimes = !!day?.times;
  const handleUpdateLocation = useCallback(async () => {
    if (requestingRef.current) return;
    requestingRef.current = true;
    setLocating(true);
    setLocationError(null);
    setLocationUpdated(false);
    // Hidden first so a tap during a showing toast restarts its timer.
    setToastVisible(false);
    try {
      const outcome = await requestLocation();
      if (outcome !== "granted") {
        setLocationError(outcome);
        setToastVisible(true);
        return;
      }
      await load();
      // A first grant needs no confirmation: the times appearing is it.
      if (hadTimes) {
        setLocationUpdated(true);
        setToastVisible(true);
      }
    } finally {
      requestingRef.current = false;
      setLocating(false);
    }
  }, [load, hadTimes]);

  const handleMethodChange = useCallback(
    async (value: string) => {
      await setPrayerConfig({ method: value as PrayerMethod });
      await load();
    },
    [load]
  );

  const handleMadhabChange = useCallback(
    async (value: string) => {
      await setPrayerConfig({ madhab: value as PrayerMadhab });
      await load();
    },
    [load]
  );

  const closeSheet = useCallback(() => setSheet(null), []);
  const backToMenu = useCallback(() => setSheet("menu"), []);

  // The menu shows each destination's current value under its label, so the
  // common question is answered without opening anything.
  const methodLabel = config
    ? (tp[METHOD_LABEL_KEY[config.method] as keyof typeof tp] as string)
    : "";

  // Null where the platform has no widget — that keeps the row out of the
  // menu entirely rather than showing one that leads nowhere.
  const widgetStatus = !widget?.supported
    ? null
    : widget.placed > 0
    ? tp.widgetPlacedStatus
    : tp.widgetNotPlacedStatus;

  const enabledAlarmPrayers = new Set(
    (alarmData?.alarms ?? []).filter((a) => a.enabled).map((a) => a.prayer)
  );
  const alarmsOn = (alarmData?.alarms ?? []).filter((a) => a.enabled).length;
  const alarmsStatus = !alarmData
    ? null
    : alarmsOn > 0
    ? t.prayerAlarms.menuOn.replace(
        "{n}",
        lang === "ar" ? toHindiNumbers(alarmsOn) : String(alarmsOn)
      )
    : t.prayerAlarms.menuNone;

  const openAlarms = (via: "menu" | "row", prayer: AlarmPrayer | null) => {
    setAlarmsFrom({ via, prayer });
    setSheet("alarms");
  };

  const selectFromMenu = (target: PrayerMenuTarget) =>
    target === "alarms" ? openAlarms("menu", null) : setSheet(target);

  const formatTime = (date: Date) =>
    date.toLocaleTimeString(lang === "ar" ? "ar-SA" : "en-GB", {
      hour: "2-digit",
      minute: "2-digit",
    });

  // Dhuhr on a Friday is Jumu'ah.
  const rowLabel = (key: PrayerKey): string =>
    key === "dhuhr" && new Date(now).getDay() === 5 ? tp.jumuah : tp[key];

  // Moved here from the header: the dates label the timetable, so they head
  // its card.
  const today = new Date(now);
  const gregorianDate = new Intl.DateTimeFormat(
    lang === "ar" ? "ar-EG" : "en-GB",
    { weekday: "long", day: "numeric", month: "long", year: "numeric" },
  ).format(today);
  const hijriDate = new Intl.DateTimeFormat(
    lang === "ar" ? "ar-SA-u-ca-islamic-umalqura" : "en-GB-u-ca-islamic-umalqura",
    { day: "numeric", month: "long", year: "numeric" },
  ).format(today);

  // One ordered list, filtered to keys that are both user-visible and
  // actually present in today's times — the visible-set preference no longer
  // has a separate collapsible section to defer to.
  const rowKeys =
    day?.times && visible
      ? ALL_ROW_KEYS.filter(
          (key) => visible.includes(key) && Boolean(day.times?.[key])
        )
      : [];
  const firstAdditionalKey = rowKeys.find((key) =>
    (ADDITIONAL_KEYS as PrayerKey[]).includes(key)
  );

  return (
    <IonPage>
      <IonContent fullscreen>
        <div className="pt-page-wrapper">
          <div className="pt-container" dir={isRTL ? "rtl" : "ltr"}>
            {day === null ? null : !day.hasLocation ? (
              <>
                <h1 className="pt-title">{tp.title}</h1>
                <div className="pt-permission">
                  <h2 className="pt-permission-title">
                    {locationError === "services-off"
                      ? tp.locationServicesOff
                      : tp.locationNeeded}
                  </h2>
                  <p className="pt-permission-desc">
                    {locationError === "services-off"
                      ? tp.locationServicesOffDesc
                      : tp.locationNeededDesc}
                  </p>
                  <button
                    type="button"
                    {...tourAttr("prayerTimes.setup.grant")}
                    className="rf-btn rf-btn--primary pt-grant-btn"
                    onClick={handleUpdateLocation}
                    disabled={locating}
                  >
                    {locating ? tp.locating : tp.grantLocation}
                  </button>
                  {locationError === "denied" && (
                    <p className="pt-denied">{tp.locationDenied}</p>
                  )}
                </div>
              </>
            ) : (
              <>
                <QiblaHeader
                  placeName={place}
                  onUpdateLocation={handleUpdateLocation}
                  locating={locating}
                  next={
                    day.next && nextAt !== undefined
                      ? {
                          key: day.next.name,
                          label: rowLabel(day.next.name),
                          time: formatTime(day.next.at),
                          countdown: formatCountdown(nextAt - now, lang),
                        }
                      : null
                  }
                  times={rowKeys.map((key) => ({
                    key,
                    at: day.times![key]!,
                  }))}
                  sunrise={day.times?.sunrise}
                  maghrib={day.times?.maghrib}
                  now={now}
                />

                <div className="pt-card">
                  {/* The dates head the timetable they label. The Hijri
                      calendar leads them, and the options menu sits at the
                      row's end — the conventional place for it, so a bare ⋮
                      is enough here. */}
                  <div className="pt-card-header">
                    <button
                      type="button"
                      {...tourAttr("prayerTimes.calendar.button")}
                      className="pt-menu-btn pt-cal-btn"
                      onClick={() => setSheet("calendar")}
                      aria-haspopup="dialog"
                      aria-label={tp.hijriCalendar}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                        <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
                        <path d="M3.5 10h17M8 3v4M16 3v4" />
                      </svg>
                    </button>
                    <div className="pt-dates">
                      <p className="pt-date-greg">{gregorianDate}</p>
                      <p className="pt-date-hijri">{hijriDate}</p>
                    </div>
                    <button
                      type="button"
                      {...tourAttr("prayerTimes.menu", "prayerTimes.options", "prayerTimes.alarms.menu")}
                      className="pt-menu-btn"
                      onClick={() => setSheet("menu")}
                      aria-haspopup="dialog"
                      aria-label={tp.menuLabel}
                    >
                      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <circle cx="12" cy="5" r="2" />
                        <circle cx="12" cy="12" r="2" />
                        <circle cx="12" cy="19" r="2" />
                      </svg>
                    </button>
                  </div>

                  {/* ── Daily timetable ── */}
                  <div className="pt-rows">
                    {rowKeys.map((key) => {
                      const time = day.times![key];
                      const isNext = day.next?.name === key;
                      const isSunrise = key === "sunrise";
                      return (
                        <React.Fragment key={key}>
                          {key === firstAdditionalKey && (
                            <div className="pt-separator" aria-hidden="true">
                              <span className="pt-separator-label">
                                {tp.additionalTimes}
                              </span>
                            </div>
                          )}
                          <div
                            className={
                              "pt-row" +
                              (isNext ? " pt-row--next" : "") +
                              (isSunrise ? " pt-row--sunrise" : "")
                            }
                          >
                            <span className="pt-row-label">
                              {rowLabel(key)}
                              {enabledAlarmPrayers.has(key as AlarmPrayer) && (
                                <button
                                  type="button"
                                  className="pt-row-alarm"
                                  aria-label={t.prayerAlarms.rowAlarms.replace(
                                    "{prayer}",
                                    rowLabel(key)
                                  )}
                                  onClick={() => openAlarms("row", key as AlarmPrayer)}
                                >
                                  <AlarmIcon className="pt-row-alarm-icon" />
                                </button>
                              )}
                            </span>
                            <span className="pt-row-time">
                              {formatTime(time)}
                            </span>
                          </div>
                        </React.Fragment>
                      );
                    })}
                  </div>
                </div>

                <PrayerMenuSheet
                  open={sheet === "menu"}
                  onClose={closeSheet}
                  onSelect={selectFromMenu}
                  methodLabel={methodLabel}
                  widgetStatus={widgetStatus}
                  alarmsStatus={alarmsStatus}
                />

                <HijriCalendarSheet
                  open={sheet === "calendar"}
                  onClose={closeSheet}
                  today={today}
                />

                <ShowTimesSheet
                  open={sheet === "shown"}
                  onClose={closeSheet}
                  onBack={backToMenu}
                  onChanged={load}
                />

                {/* Mounted only where the platform has a widget at all, which
                    is the same condition that puts its row in the menu. */}
                {widget?.supported && (
                  <WidgetSettingsSheet
                    open={sheet === "widget"}
                    onClose={closeSheet}
                    onBack={backToMenu}
                    placed={widget.placed}
                    onChanged={load}
                  />
                )}

                {alarmData && (
                  <AlarmsSheet
                    open={sheet === "alarms"}
                    onClose={closeSheet}
                    onBack={alarmsFrom.via === "menu" ? backToMenu : closeSheet}
                    times={day.times}
                    alarms={alarmData.alarms}
                    settings={alarmData.settings}
                    focusPrayer={alarmsFrom.prayer}
                    onChanged={loadAlarmData}
                  />
                )}

                <CalculationSheet
                  open={sheet === "calculation"}
                  onClose={closeSheet}
                  onBack={backToMenu}
                  method={config?.method ?? PRAYER_METHODS[0]}
                  madhab={config?.madhab ?? MADHABS[0]}
                  onMethodChange={handleMethodChange}
                  onMadhabChange={handleMadhabChange}
                />
              </>
            )}
          </div>
        </div>
      </IonContent>
      {/* Only over a page that already has times — the no-location state
          explains the failure in place. */}
      {toastVisible && day?.times && (locationError !== null || locationUpdated) && (
        <div className="pt-toast" role="status" onClick={() => setToastVisible(false)}>
          {locationError === "services-off"
            ? tp.locationServicesOffDesc
            : locationError === "denied"
            ? tp.locationDenied
            : locationError === "failed"
            ? tp.locationFailed
            : place
            ? tp.locationUpdatedTo(place)
            : tp.locationUpdated}
        </div>
      )}
      <BottomNavBar active="more" fixed />
    </IonPage>
  );
};

export default PrayerTimes;
