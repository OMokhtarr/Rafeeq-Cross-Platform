/**
 * HIJRI CALENDAR SHEET
 * Opened from the button beside the dates on the prayer page. The Hijri month
 * leads: each cell's large number is the Hijri day and the small one beneath
 * it is the Gregorian day, so both calendars read off the same grid.
 *
 * It is for seeing what is coming, so the next occasion heads the sheet with
 * a countdown (tap it to jump to its month), the grid marks every day an
 * occasion covers — the two Eids as filled discs — and the month's occasions
 * are listed under the grid with both dates.
 */

import React, { useEffect, useMemo, useState } from "react";
import { useLang } from "../../core/context/LanguageContext";
import { registerOverlay } from "../../core/utils/overlay-registry";
import {
  daysBetween,
  hijriMonthOf,
  monthDays,
  monthOccasions,
  nextOccasion,
  occasionDays,
  shiftHijriMonth,
  type HijriMonth,
} from "./hijriCalendar";
import "./PrayerSheet.css";
import "./HijriCalendarSheet.css";

interface Props {
  open: boolean;
  onClose: () => void;
  /** The page's clock, so "today" matches the dates the sheet was opened from. */
  today: Date;
}

const sameMonth = (a: HijriMonth, b: HijriMonth) => a.year === b.year && a.month === b.month;

const HijriCalendarSheet: React.FC<Props> = ({ open, onClose, today }) => {
  const { t, lang, isRTL } = useLang();
  const tp = t.prayerTimes;
  const ar = lang === "ar";

  const todayKey = today.toDateString();
  const current = useMemo(() => hijriMonthOf(today), [todayKey]);
  const [month, setMonth] = useState(current);

  // Every opening starts on today's month, not wherever it was left.
  useEffect(() => {
    if (open) setMonth(current);
  }, [open, current]);

  useEffect(() => {
    if (!open) return;
    return registerOverlay(onClose);
  }, [open, onClose]);

  const next = useMemo(() => nextOccasion(today), [todayKey]);

  if (!open) return null;

  const gregLocale = ar ? "ar-EG" : "en-GB";
  const hijriLocale = ar ? "ar-SA-u-ca-islamic-umalqura" : "en-GB-u-ca-islamic-umalqura";
  const num = (n: number) => n.toLocaleString(gregLocale);

  const days = monthDays(month);
  const marked = occasionDays(month);
  const occasions = monthOccasions(month);
  const eidDays = new Set(
    occasions.filter((o) => o.key === "eidFitr" || o.key === "eidAdha").map((o) => o.fromDay),
  );
  const isCurrent = sameMonth(month, current);
  const todayDay = isCurrent ? daysBetween(month.start, today) + 1 : 0;

  const monthName = new Intl.DateTimeFormat(hijriLocale, { month: "long" }).format(month.start);
  const title = new Intl.DateTimeFormat(hijriLocale, { month: "long", year: "numeric" }).format(
    month.start,
  );
  const gregSpan = new Intl.DateTimeFormat(gregLocale, { month: "long", year: "numeric" }).formatRange(
    month.start,
    days[days.length - 1],
  );

  // Saturday-first in Arabic, Sunday-first in English, as in the tracker's calendar.
  const weekStart = ar ? 6 : 0;
  const leadingBlanks = (month.start.getDay() - weekStart + 7) % 7;
  // The grid is ruled, so the last row is padded out to a full week rather
  // than leaving its lines hanging.
  const trailingBlanks = (7 - ((leadingBlanks + month.length) % 7)) % 7;
  // 4 Jan 2026 is a Sunday, so 4 + weekday offset lands on that weekday.
  const dayNames = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(gregLocale, { weekday: "narrow" }).format(
      new Date(2026, 0, 4 + ((weekStart + i) % 7)),
    ),
  );
  const gregDay = new Intl.DateTimeFormat(gregLocale, { day: "numeric", month: "short" });
  const fullDate = new Intl.DateTimeFormat(gregLocale, { dateStyle: "full" });
  const fullHijri = new Intl.DateTimeFormat(hijriLocale, { day: "numeric", month: "long", year: "numeric" });
  const listDate = new Intl.DateTimeFormat(gregLocale, { weekday: "short", day: "numeric", month: "short" });

  const when = (daysAway: number) =>
    daysAway === 0 ? tp.occasionToday : daysAway === 1 ? tp.occasionTomorrow : tp.occasionInDays(daysAway);

  const chevron = (back: boolean) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d={back !== isRTL ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );

  return (
    <>
      <div className="sts-backdrop" onClick={onClose} aria-hidden="true" />
      <aside className="sts-sheet" role="dialog" aria-label={tp.hijriCalendar} dir={isRTL ? "rtl" : "ltr"}>
        <div className="sts-handle" aria-hidden="true" />

        <header className="sts-header">
          <div className="sts-header-text">
            <h3 className="sts-title">{tp.hijriCalendar}</h3>
            <p className="sts-desc">{tp.hijriCalendarDesc}</p>
          </div>
          <button className="sts-close" onClick={onClose} aria-label={t.mushaf.closeLabel}>
            ✕
          </button>
        </header>

        <div className="sts-body hc-body">
          {next && (
            <button
              type="button"
              className="hc-next"
              onClick={() => setMonth(hijriMonthOf(next.start))}
            >
              <span className="hc-next-text">
                <span className="hc-next-label">{tp.nextOccasion}</span>
                <span className="hc-next-name">{tp.occasions[next.key]}</span>
                <span className="hc-next-date">{fullHijri.format(next.start)}</span>
                <span className="hc-next-date">{fullDate.format(next.start)}</span>
              </span>
              <span className="hc-next-when">{when(next.daysAway)}</span>
            </button>
          )}

          <div className="hc-head">
            <button
              type="button"
              className="hc-nav"
              onClick={() => setMonth(shiftHijriMonth(month, -1))}
              aria-label={tp.prevMonth}
            >
              {chevron(true)}
            </button>
            <div className="hc-title-block">
              <p className="hc-title" aria-live="polite">{title}</p>
              <p className="hc-subtitle">
                {gregSpan}
                {!isCurrent && (
                  <button type="button" className="hc-today" onClick={() => setMonth(current)}>
                    {tp.backToToday}
                  </button>
                )}
              </p>
            </div>
            <button
              type="button"
              className="hc-nav"
              onClick={() => setMonth(shiftHijriMonth(month, 1))}
              aria-label={tp.nextMonth}
            >
              {chevron(false)}
            </button>
          </div>

          <div className="hc-grid" role="grid" aria-label={title}>
            {dayNames.map((n, i) => (
              <span key={`wd-${i}`} className="hc-wd" aria-hidden="true">
                {n}
              </span>
            ))}
            {Array.from({ length: leadingBlanks }, (_, i) => (
              <span key={`blank-${i}`} aria-hidden="true" />
            ))}
            {days.map((d, i) => {
              const hDay = i + 1;
              // Every cell names its Gregorian month, so a day can be read
              // off on its own without tracing back to where the month began.
              const gregLabel = gregDay.format(d);
              const cls = [
                "hc-day",
                hDay === todayDay ? "is-today" : "",
                eidDays.has(hDay) ? "is-eid" : marked.has(hDay) ? "is-marked" : "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <span
                  key={hDay}
                  className={cls}
                  role="gridcell"
                  aria-label={`${num(hDay)} ${monthName}${ar ? "، " : ", "}${fullDate.format(d)}`}
                  aria-current={hDay === todayDay ? "date" : undefined}
                >
                  <span className="hc-day-h">{num(hDay)}</span>
                  <span className="hc-day-g">{gregLabel}</span>
                </span>
              );
            })}
            {Array.from({ length: trailingBlanks }, (_, i) => (
              <span key={`tail-${i}`} aria-hidden="true" />
            ))}
          </div>

          {occasions.length > 0 && (
            <ul className="hc-list">
              {occasions.map((o) => {
                const range = o.fromDay !== o.toDay;
                const hijriText = range
                  ? `${num(o.fromDay)}–${num(o.toDay)} ${monthName}`
                  : `${num(o.fromDay)} ${monthName}`;
                const gregText = range ? listDate.formatRange(o.start, o.end) : listDate.format(o.start);
                const startsIn = daysBetween(today, o.start);
                const past = daysBetween(today, o.end) < 0;
                return (
                  <li key={o.key} className={"hc-item" + (past ? " is-past" : "")}>
                    <span className="hc-item-text">
                      <span className="hc-item-name">{tp.occasions[o.key]}</span>
                      <span className="hc-item-date">{hijriText}</span>
                      <span className="hc-item-date">{gregText}</span>
                    </span>
                    {!past && <span className="hc-item-when">{when(Math.max(0, startsIn))}</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </>
  );
};

export default HijriCalendarSheet;
