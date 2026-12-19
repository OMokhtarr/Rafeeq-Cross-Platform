import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useHistory } from "react-router-dom";
import { IonPage, IonContent, useIonViewDidEnter, useIonToast } from "@ionic/react";
import { useLang } from "../../core/context/LanguageContext";
import { useTheme } from "../../core/context/ThemeContext";
import InlineSelect from "../../shared/components/inline-select/InlineSelect";
import BottomNavBar from "../../shared/components/bottom-nav/BottomNavBar";
import { registerOverlay } from "../../core/utils/overlay-registry";
import { useSheetDrag } from "../../core/hooks/useSheetDrag";
import AccountModal from "../account/AccountModal";
import StreakPanel from "../account/StreakPanel";
import StreakReminderRow from "./StreakReminderRow";
import {
  loadPlan,
  loadPlanAsync,
  savePlan,
  savePlanAsync,
  clearPlan,
  clearPlanAsync,
  generateSessions,
  juzToPages,
  countMemorizedPages,
  computeStreakPersistent,
  streakRecoveryInfo,
  checkStreakRestore,
  STREAK_RECOVERY_THRESHOLD,
  recordStreakDay,
  recordHifzSession,
  settleHifzFreezes,
  sessionsDoneToday,
  countActiveDays,
  computeMaxSessionsPerDay,
  loadBestPlan,
  loadBestPlanAsync,
  saveBestPlan,
  saveBestPlanAsync,
  loadLatestPlanAsync,
  saveLatestPlan,
  saveLatestPlanAsync,
  saveHifzReadingSession,
  saveHifzReadingSessionAsync,
  loadHifzReadingSession,
  loadHifzReadingSessionAsync,
  loadPlanStrict,
  loadBestPlanStrict,
  loadLatestPlanStrict,
  loadHifzReadingSessionStrict,
  clearHifzReadingSession,
  clearHifzReadingSessionAsync,
  sessionReadProgress,
  isSessionFullyRead,
  planReadProgress,
  HifzPlan,
  HifzGoal,
  BestPlanRecord,
  MemorizedUnit,
  PlanSession,
  PageRange,
  SessionUnit,
  unitToPageCount,
} from "./hifz.service";
import {
  getChapters,
  getSurahNameArabic,
  getSurahNameEnglish,
  getSurahStartPage,
  getSurahEndPage,
  getPageStart,
  initMetadata,
} from "../../core/services/data/metadata.service";
import { todayStr } from "../../core/utils/local-date.util";
import { useFreezeToast } from "../../core/hooks/useFreezeToast";
import { useStreakRefresh, useSyncRefresh } from "../../core/hooks/useSyncRefresh";
import { usePageTour } from "../onboarding/usePageTour";
import { tourAttr } from "../onboarding/tourCatalog";
import { addMemorized, editMemorizedRange, pagesUnitSurah, SurahBounds } from "./memorized";
import { NO_RESTORE } from "./streak-restore";
import type { RestoreState } from "./streak-restore";
import { useProGate } from "../subscription/useProGate";
import { useSubscription } from "../../core/context/SubscriptionContext";
import "./Hifz.css";

const surahBounds: SurahBounds = (s) => ({ from: getSurahStartPage(s), to: getSurahEndPage(s) });

// ─── helpers ─────────────────────────────────────────────────────────────────

// Persist to both localStorage (immediate UI update) and native storage (background)
function persistPlan(plan: HifzPlan): void {
  savePlan(plan);
  savePlanAsync(plan).catch(() => {}); // Fire and forget for native
}

function persistBestPlan(record: BestPlanRecord): void {
  saveBestPlan(record);
  saveBestPlanAsync(record).catch(() => {}); // Fire and forget for native
}

function persistLatestPlan(record: BestPlanRecord): void {
  saveLatestPlan(record);
  saveLatestPlanAsync(record).catch(() => {}); // Fire and forget for native
}

function persistHifzReadingSession(session: any): void {
  saveHifzReadingSession(session);
  saveHifzReadingSessionAsync(session).catch(() => {}); // Fire and forget for native
}

// ─── Sub-component: AddMemorizedSheet ────────────────────────────────────────

interface AddSheetProps {
  onAddMany: (units: MemorizedUnit[]) => void;
  onClose: () => void;
  memorized: MemorizedUnit[];
  lang: "ar" | "en";
  t: any;
  night: boolean;
}

const AddMemorizedSheet: React.FC<AddSheetProps> = ({
  onAddMany,
  onClose,
  memorized,
  lang,
  t,
  night,
}) => {
  const [mode, setMode] = useState<"juz" | "surah" | "pages">("juz");

  // Drag-to-dismiss, restricted to the grab area at the sheet's top edge. The
  // hand-rolled version this replaces listened on the whole sheet, so scrolling
  // the surah grid or an open page dropdown read as a dismiss drag.
  const { ref: sheetRef, dragHandlers } = useSheetDrag<HTMLDivElement>({
    onDismiss: onClose,
  });

  // An edge swipe / system Back should close this sheet rather than navigate
  // away. Mounted only while open, so registering on mount is enough.
  useEffect(() => registerOverlay(onClose), [onClose]);

  // multi-select sets for juz and surah
  const [selectedJuzs, setSelectedJuzs] = useState<Set<number>>(new Set());
  const [selectedSurahs, setSelectedSurahs] = useState<Set<number>>(new Set());

  // pages mode: pick a surah first, then constrained from/to
  const [pagesSurahId, setPagesSurahId] = useState<number | null>(null);
  const [fromPage, setFromPage] = useState(1);
  const [toPage, setToPage] = useState(1);

  const h = t.hifz;

  // Pages covered by currently selected juzs (pending, not yet saved)
  const selectedJuzPageSet = useMemo(() => {
    const pages = new Set<number>();
    selectedJuzs.forEach((j) => {
      const { from, to } = juzToPages(j);
      for (let p = from; p <= to; p++) pages.add(p);
    });
    return pages;
  }, [selectedJuzs]);

  // Pages covered by currently selected surahs (pending, not yet saved)
  const selectedSurahPageSet = useMemo(() => {
    const pages = new Set<number>();
    selectedSurahs.forEach((s) => {
      for (let p = getSurahStartPage(s); p <= getSurahEndPage(s); p++) pages.add(p);
    });
    return pages;
  }, [selectedSurahs]);

  // Juzs cross-disabled by pending surah selections (fully covered → can't select again)
  // Does NOT include selectedJuzs themselves so they remain tappable to deselect
  const takenJuzSet = useMemo(() => {
    const taken = new Set<number>();
    for (let j = 1; j <= 30; j++) {
      if (selectedJuzs.has(j)) continue; // active, not disabled
      const { from, to } = juzToPages(j);
      let fullyCovered = true;
      for (let p = from; p <= to; p++) {
        if (!selectedSurahPageSet.has(p)) { fullyCovered = false; break; }
      }
      if (fullyCovered) taken.add(j);
    }
    return taken;
  }, [selectedJuzs, selectedSurahPageSet]);

  // Surahs cross-disabled by pending juz selections (fully covered → can't select again)
  // Does NOT include selectedSurahs themselves so they remain tappable to deselect
  // pagesDisabledSurahSet (used in Pages tab) also includes selectedSurahs for cross-tab awareness
  const takenSurahSet = useMemo(() => {
    const taken = new Set<number>();
    for (let s = 1; s <= 114; s++) {
      if (selectedSurahs.has(s)) continue; // active, not disabled
      const sf = getSurahStartPage(s);
      const se = getSurahEndPage(s);
      let coveredBySelectedJuz = true;
      for (let p = sf; p <= se; p++) {
        if (!selectedJuzPageSet.has(p)) { coveredBySelectedJuz = false; break; }
      }
      if (coveredBySelectedJuz) taken.add(s);
    }
    return taken;
  }, [selectedSurahs, selectedJuzPageSet]);

  // Pages tab surah picker: disabled = juz-covered OR already selected in Surah tab
  const pagesDisabledSurahSet = useMemo(() => {
    const taken = new Set(takenSurahSet);
    selectedSurahs.forEach((s) => taken.add(s));
    return taken;
  }, [takenSurahSet, selectedSurahs]);

  const toggleJuz = (j: number) => {
    setSelectedJuzs((prev) => {
      const next = new Set(prev);
      next.has(j) ? next.delete(j) : next.add(j);
      return next;
    });
  };

  const toggleSurah = (s: number) => {
    setSelectedSurahs((prev) => {
      const next = new Set(prev);
      next.has(s) ? next.delete(s) : next.add(s);
      return next;
    });
  };

  const handlePagesSurahChange = (s: number) => {
    if (pagesSurahId === s) {
      setPagesSurahId(null);
      return;
    }
    const sf = getSurahStartPage(s);
    const se = getSurahEndPage(s);
    setPagesSurahId(s);
    setFromPage(sf);
    setToPage(se);
  };

  const pagesSurahStart = pagesSurahId != null ? getSurahStartPage(pagesSurahId) : 1;
  const pagesSurahEnd = pagesSurahId != null ? getSurahEndPage(pagesSurahId) : 1;

  const fromPageOptions = useMemo(
    () =>
      Array.from({ length: pagesSurahEnd - pagesSurahStart + 1 }, (_, i) => ({
        value: String(pagesSurahStart + i),
        label: String(pagesSurahStart + i),
      })),
    [pagesSurahStart, pagesSurahEnd]
  );

  const toPageOptions = useMemo(
    () =>
      fromPageOptions.filter((o) => Number(o.value) >= fromPage),
    [fromPageOptions, fromPage]
  );

  const handleAdd = () => {
    const units: MemorizedUnit[] = [];
    if (mode === "juz") {
      selectedJuzs.forEach((j) => units.push({ type: "juz", juz: j }));
    } else if (mode === "surah") {
      selectedSurahs.forEach((s) => units.push({ type: "surah", surah: s }));
    } else if (mode === "pages") {
      units.push({
        type: "pages",
        surah: pagesSurahId ?? undefined,
        from: Math.min(fromPage, toPage),
        to: Math.max(fromPage, toPage),
      });
    }
    if (units.length > 0) {
      onAddMany(units);
      onClose();
    }
  };

  const canAdd =
    (mode === "juz" && selectedJuzs.size > 0) ||
    (mode === "surah" && selectedSurahs.size > 0) ||
    (mode === "pages" && pagesSurahId != null);

  const surahChipGrid = (
    onToggle: (s: number) => void,
    activeSet: Set<number>,
    disabledSet: Set<number>,
    showPages = false
  ) => (
    <div className="hifz-surah-grid">
      {Array.from({ length: 114 }, (_, i) => {
        const s = i + 1;
        const isActive = activeSet.has(s);
        const isDisabled = disabledSet.has(s);
        const sf = showPages ? getSurahStartPage(s) : 0;
        const se = showPages ? getSurahEndPage(s) : 0;
        return (
          <button
            key={s}
            className={`hifz-surah-chip${isActive ? " active" : ""}${isDisabled ? " taken" : ""}`}
            onClick={() => !isDisabled && onToggle(s)}
            disabled={isDisabled}
          >
            <span className="hifz-chip-text">
              <span className="hifz-chip-name" lang="ar" dir="rtl">
                {getSurahNameArabic(s)}
              </span>
              {lang === "en" && (
                <span className="hifz-chip-en">{getSurahNameEnglish(s)}</span>
              )}
              {showPages && (
                <span className="hifz-chip-pages">{sf}–{se}</span>
              )}
            </span>
            <span className="hifz-chip-badge">{s}</span>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="hifz-sheet-backdrop" onClick={onClose}>
      <div
        className="hifz-sheet"
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
        dir={lang === "ar" ? "rtl" : "ltr"}
        {...dragHandlers}
      >
        <div className="hifz-sheet-handle" />
        <p className="hifz-sheet-title">{h.addMemorized}</p>

        {/* Mode tabs — always visible */}
        <div className="hifz-mode-tabs">
          <button
            className={`hifz-mode-tab${mode === "juz" ? " active" : ""}`}
            onClick={() => setMode("juz")}
          >
            <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16">
              <path d="M4 6h16v2H4zm0 5h16v2H4zm0 5h10v2H4z" />
            </svg>
            {h.addByJuz}
          </button>
          <button
            className={`hifz-mode-tab${mode === "surah" ? " active" : ""}`}
            onClick={() => setMode("surah")}
          >
            <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16">
              <path d="M12 2C8.13 2 5 5.13 5 9c0 2.61 1.4 4.9 3.5 6.19V17h7v-1.81C17.6 13.9 19 11.61 19 9c0-3.87-3.13-7-7-7z" />
              <rect x="8" y="17" width="8" height="2" rx="1" />
              <rect x="9" y="19" width="6" height="2" rx="1" />
            </svg>
            {h.addBySurah}
          </button>
          <button
            className={`hifz-mode-tab${mode === "pages" ? " active" : ""}`}
            onClick={() => setMode("pages")}
          >
            <svg viewBox="0 0 24 24" fill="currentColor" width="16" height="16">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6z" />
              <polyline points="14 2 14 8 20 8" fill="none" stroke="currentColor" strokeWidth="1.5" />
            </svg>
            {h.addByPages}
          </button>
        </div>

        {/* Juz multi-select grid */}
        {mode === "juz" && (
          <div className="hifz-chip-section">
            <div className="hifz-juz-grid">
              {Array.from({ length: 30 }, (_, i) => {
                const j = i + 1;
                const taken = takenJuzSet.has(j);
                const active = selectedJuzs.has(j);
                return (
                  <button
                    key={j}
                    className={`hifz-juz-chip${active ? " active" : ""}${taken ? " taken" : ""}`}
                    onClick={() => !taken && toggleJuz(j)}
                    disabled={taken}
                  >
                    <span className="hifz-chip-word">
                      {lang === "ar" ? "جزء" : "Juz"}
                    </span>
                    <span className="hifz-chip-num">{j}</span>
                  </button>
                );
              })}
            </div>
            {selectedJuzs.size > 0 && (
              <p className="hifz-hint hifz-hint-center">
                {Array.from(selectedJuzs).sort((a, b) => a - b).map((j) => {
                  const { from, to } = juzToPages(j);
                  return lang === "ar" ? `جزء ${j} (ص ${from}–${to})` : `Juz ${j} (Pg. ${from}–${to})`;
                }).join(" · ")}
              </p>
            )}
          </div>
        )}

        {/* Surah multi-select grid */}
        {mode === "surah" && (
          <div className="hifz-chip-section">
            {surahChipGrid(toggleSurah, selectedSurahs, takenSurahSet)}
            {selectedSurahs.size > 0 && (
              <p className="hifz-hint hifz-hint-center">
                {Array.from(selectedSurahs).sort((a, b) => a - b).map((s) => {
                  const name = lang === "ar" ? getSurahNameArabic(s) : getSurahNameEnglish(s);
                  const sf = getSurahStartPage(s);
                  const se = getSurahEndPage(s);
                  return `${name} (${lang === "ar" ? `ص ${sf}–${se}` : `Pg. ${sf}–${se}`})`;
                }).join(" · ")}
              </p>
            )}
          </div>
        )}

        {/* Pages mode: pick surah → constrained from/to dropdowns */}
        {mode === "pages" && (
          <div className="hifz-pages-panel">
            <label className="hifz-label">{lang === "ar" ? "السورة" : "Surah"}</label>
            <div className="hifz-chip-section hifz-chip-section-pages">
              {surahChipGrid(handlePagesSurahChange, pagesSurahId != null ? new Set([pagesSurahId]) : new Set(), pagesDisabledSurahSet, true)}
            </div>
            {pagesSurahId != null && (
              <div className="hifz-pages-row">
                <div className="hifz-pages-col">
                  <label className="hifz-label">{h.fromPage}</label>
                  <InlineSelect
                    value={String(fromPage)}
                    options={fromPageOptions}
                    onChange={(v) => {
                      const n = Number(v);
                      setFromPage(n);
                      if (toPage < n) setToPage(n);
                    }}
                    night={night}
                    fullWidth
                  />
                </div>
                <div className="hifz-pages-col">
                  <label className="hifz-label">{h.toPage}</label>
                  <InlineSelect
                    value={String(toPage)}
                    options={toPageOptions}
                    onChange={(v) => setToPage(Number(v))}
                    night={night}
                    fullWidth
                  />
                </div>
              </div>
            )}
          </div>
        )}

        <button
          className="hifz-add-confirm-btn"
          onClick={handleAdd}
          disabled={!canAdd}
        >
          {h.addMemorized}
          {(mode === "juz" && selectedJuzs.size > 1) ||
          (mode === "surah" && selectedSurahs.size > 1)
            ? ` (${mode === "juz" ? selectedJuzs.size : selectedSurahs.size})`
            : ""}
        </button>
      </div>
    </div>
  );
};

// ─── Sub-component: DonutChart ────────────────────────────────────────────────

interface DonutChartProps {
  percent: number;
  color: string;
  label: string;
  sublabel?: string;
  size?: number;
}

const DonutChart: React.FC<DonutChartProps> = ({
  percent,
  color,
  label,
  sublabel,
  size = 118,
}) => {
  const r = 40;
  const circumference = 2 * Math.PI * r;
  const [animated, setAnimated] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setAnimated(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const clamped = Math.min(Math.max(percent, 0), 100);
  const offset = circumference * (1 - (animated ? clamped : 0) / 100);

  return (
    <div className="hifz-donut-col">
      <div className="hifz-donut-wrap" style={{ width: size, height: size }}>
        <svg
          viewBox="0 0 100 100"
          width={size}
          height={size}
          style={{ transform: "rotate(-90deg)" }}
        >
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke="var(--color-progress-track)"
            strokeWidth="11"
          />
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            stroke={color}
            strokeWidth="11"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{
              transition: animated
                ? "stroke-dashoffset 1.1s cubic-bezier(.25,.8,.25,1)"
                : "none",
            }}
          />
        </svg>
        <div className="hifz-donut-center">
          <span className="hifz-donut-pct">{Math.round(clamped)}%</span>
        </div>
      </div>
      <span className="hifz-donut-label">{label}</span>
      {sublabel && <span className="hifz-donut-sub">{sublabel}</span>}
    </div>
  );
};

// ─── Sub-component: SetupView ─────────────────────────────────────────────────

interface SetupViewProps {
  memorized: MemorizedUnit[];
  goal: HifzGoal;
  onUpdateMemorized: (m: MemorizedUnit[]) => void;
  onUpdateGoal: (g: HifzGoal) => void;
  onGenerate: () => void;
  onOpenAddSheet: () => void;
  lang: "ar" | "en";
  t: any;
  chapters: any[];
  isEditing: boolean;
}

const SetupView: React.FC<SetupViewProps> = ({
  memorized,
  goal,
  onUpdateMemorized,
  onUpdateGoal,
  onGenerate,
  onOpenAddSheet,
  lang,
  t,
  chapters,
  isEditing,
}) => {
  const h = t.hifz;

  // Local mirror of the quantity field so it can be cleared/edited freely.
  // We only clamp to a valid number on blur, not on every keystroke — otherwise
  // clearing the box snaps it straight back to 1 and you can't type a new value.
  const [quantityInput, setQuantityInput] = useState(String(goal.quantity));
  useEffect(() => {
    setQuantityInput(String(goal.quantity));
  }, [goal.quantity]);

  const labelForUnit = (u: MemorizedUnit): { primary: string; secondary: string } => {
    if (u.type === "juz") {
      const { from, to } = juzToPages(u.juz);
      return {
        primary: lang === "ar" ? `الجزء ${u.juz}` : `Juz ${u.juz}`,
        secondary: lang === "ar" ? `ص ${from} – ${to}` : `Pg. ${from}–${to}`,
      };
    }
    if (u.type === "surah") {
      const name = lang === "ar" ? getSurahNameArabic(u.surah) : getSurahNameEnglish(u.surah);
      const from = getSurahStartPage(u.surah);
      const to = getSurahEndPage(u.surah);
      return {
        primary: `${lang === "ar" ? "سورة" : "Surah"} ${name}`,
        secondary: lang === "ar" ? `ص ${from} – ${to}` : `Pg. ${from}–${to}`,
      };
    }
    const pagesLabel = lang === "ar" ? `ص ${u.from} – ${u.to}` : `Pg. ${u.from}–${u.to}`;
    const surah = pagesUnitSurah(u, surahBounds);
    if (surah === null) return { primary: pagesLabel, secondary: "" };
    const name = lang === "ar" ? getSurahNameArabic(surah) : getSurahNameEnglish(surah);
    return { primary: `${lang === "ar" ? "سورة" : "Surah"} ${name}`, secondary: pagesLabel };
  };

  const removeUnit = (idx: number) => {
    if (editing?.index === idx) setEditing(null);
    onUpdateMemorized(memorized.filter((_, i) => i !== idx));
  };

  // Editing a page-range row: its from/to, limited to the row's surah (or to
  // its own pages when no single surah holds them).
  const { isNight } = useTheme();
  const [editing, setEditing] = useState<{ index: number; from: number; to: number } | null>(null);
  // Any other change to the list (an add can merge rows) moves the indexes.
  useEffect(() => setEditing(null), [memorized]);
  const editBounds = (() => {
    const row = editing ? memorized[editing.index] : undefined;
    if (!row || row.type !== "pages") return null;
    const surah = pagesUnitSurah(row, surahBounds);
    return surah === null ? { from: row.from, to: row.to } : surahBounds(surah);
  })();
  const pageOptions = (from: number, to: number) =>
    Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => ({
      value: String(from + i),
      label: String(from + i),
    }));
  const saveEdit = () => {
    if (!editing) return;
    onUpdateMemorized(editMemorizedRange(memorized, editing.index, editing, surahBounds));
    setEditing(null);
  };

  // The box must hold a valid number too — an empty/invalid field disables generate.
  const quantityValid = (() => {
    const v = parseInt(quantityInput, 10);
    return !isNaN(v) && v >= 1 && v <= 999;
  })();
  const canGenerate = memorized.length > 0 && quantityValid;

  return (
    <div
      className={"hifz-setup" + (isEditing ? "" : " hifz-setup--headerless")}
      dir={lang === "ar" ? "rtl" : "ltr"}
    >


      {/* Memorized content */}
      <section className="hifz-section">
        <h2 className="hifz-section-title">{h.memorizedSection}</h2>
        {memorized.length === 0 ? (
          <p className="hifz-empty-hint">{h.noMemorized}</p>
        ) : (
          <ul className="hifz-memorized-list">
            {memorized.map((u, i) => {
              const { primary, secondary } = labelForUnit(u);
              const isEditingRow = editing?.index === i && editBounds !== null;
              return (
                <li key={i} className={"hifz-memorized-item" + (isEditingRow ? " hifz-memorized-item--editing" : "")}>
                  <div className="hifz-memorized-row">
                    <span className="hifz-memorized-label">
                      <span className="hifz-memorized-primary">{primary}</span>
                      {secondary && (
                        <span className="hifz-memorized-secondary">{secondary}</span>
                      )}
                    </span>
                    {u.type === "pages" && !isEditingRow && (
                      <button
                        className="hifz-edit-btn"
                        onClick={() => setEditing({ index: i, from: u.from, to: u.to })}
                        aria-label={h.editRange}
                      >
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M12 20h9" />
                          <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
                        </svg>
                      </button>
                    )}
                    <button
                      className="hifz-remove-btn"
                      onClick={() => removeUnit(i)}
                      aria-label={h.remove}
                    >
                      ✕
                    </button>
                  </div>
                  {isEditingRow && editing && editBounds && (
                    <div className="hifz-range-editor">
                      <div className="hifz-pages-row">
                        <div className="hifz-pages-col">
                          <label className="hifz-label">{h.fromPage}</label>
                          <InlineSelect
                            value={String(editing.from)}
                            options={pageOptions(editBounds.from, editBounds.to)}
                            onChange={(v) => {
                              const n = Number(v);
                              setEditing({ ...editing, from: n, to: Math.max(editing.to, n) });
                            }}
                            night={isNight}
                            fullWidth
                          />
                        </div>
                        <div className="hifz-pages-col">
                          <label className="hifz-label">{h.toPage}</label>
                          <InlineSelect
                            value={String(editing.to)}
                            options={pageOptions(editing.from, editBounds.to)}
                            onChange={(v) => setEditing({ ...editing, to: Number(v) })}
                            night={isNight}
                            fullWidth
                          />
                        </div>
                      </div>
                      <div className="hifz-range-editor-actions">
                        <button className="rf-btn rf-btn--secondary rf-btn--sm" onClick={() => setEditing(null)}>
                          {h.cancelEdit}
                        </button>
                        <button className="rf-btn rf-btn--primary rf-btn--sm" onClick={saveEdit}>
                          {h.saveRange}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <button
          {...tourAttr("hifzSetup.add")}
          className="hifz-add-btn"
          onClick={onOpenAddSheet}
        >
          + {h.addMemorized}
        </button>
      </section>

      {/* Goal */}
      <section className="hifz-section">
        <h2 className="hifz-section-title">{h.goalSection}</h2>
        <p className="hifz-goal-desc">{h.goalSectionDesc}</p>

        <label className="hifz-label">{h.quantityPerSession}</label>
        <div className="hifz-goal-row" {...tourAttr("hifzSetup.goal")}>
          <input
            type="number"
            inputMode="numeric"
            className="hifz-input hifz-input-sm"
            min={1}
            max={999}
            value={quantityInput}
            onChange={(e) => {
              const raw = e.target.value;
              setQuantityInput(raw);
              // Push valid in-range numbers through immediately; leave the field
              // alone while it's empty or mid-edit (clamped on blur instead).
              const v = parseInt(raw, 10);
              if (!isNaN(v) && v >= 1 && v <= 999) {
                onUpdateGoal({ ...goal, quantity: v });
              }
            }}
            onBlur={() => {
              const v = parseInt(quantityInput, 10);
              const clamped = isNaN(v) || v < 1 ? 1 : v > 999 ? 999 : v;
              setQuantityInput(String(clamped));
              onUpdateGoal({ ...goal, quantity: clamped });
            }}
          />
          <div className="hifz-toggle-group hifz-unit-group">
            {(["pages", "rub", "hizb", "juz"] as SessionUnit[]).map((u) => (
              <button
                key={u}
                className={`hifz-toggle-btn${goal.unit === u ? " active" : ""}`}
                onClick={() => onUpdateGoal({ ...goal, unit: u })}
              >
                {u === "pages" ? h.unitPages : u === "rub" ? h.unitRub : u === "hizb" ? h.unitHizb : h.unitJuz}
              </button>
            ))}
          </div>
        </div>
      </section>

      <button
        {...tourAttr("hifzSetup.generate")}
        className="hifz-generate-btn"
        disabled={!canGenerate}
        onClick={onGenerate}
      >
        {isEditing ? h.updatePlan : h.generatePlan}
      </button>

    </div>
  );
};

// ─── Sub-component: SessionCard ──────────────────────────────────────────────

interface SessionCardProps {
  session: PlanSession;
  variant: "next" | "remaining" | "done";
  onToggle: (id: string) => void;
  onOpenPage: (page: number, session?: PlanSession) => void;
  onQuiz: (session: PlanSession) => void;
  /** Mark/unmark a set of pages (one surah's span) as read. */
  onToggleSurah: (pages: number[], read: boolean) => void;
  lang: "ar" | "en";
  h: any;
  chapters: any[];
  readPages?: number[];
}

const OpenBookIcon = ({ size = 18 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width={size} height={size}>
    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
  </svg>
);

const QuizIcon = ({ size = 18 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width={size} height={size} strokeLinecap="round" strokeLinejoin="round">
    <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
    <line x1="12" y1="17" x2="12.01" y2="17" />
    <circle cx="12" cy="12" r="10" />
  </svg>
);

// Small round tick next to a surah name — marks that surah's pages read/unread.
const SurahTick: React.FC<{
  checked: boolean;
  label: string;
  onToggle: () => void;
}> = ({ checked, label, onToggle }) => (
  <button
    type="button"
    className={`hifz-surah-tick${checked ? " checked" : ""}`}
    onClick={(e) => {
      e.stopPropagation();
      onToggle();
    }}
    aria-pressed={checked}
    aria-label={label}
    title={label}
  >
    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  </button>
);

const SessionCard: React.FC<SessionCardProps> = ({
  session: s,
  variant,
  onToggle,
  onOpenPage,
  onQuiz,
  onToggleSurah,
  lang,
  h,
  chapters,
  readPages = [],
}) => {
  // Resolve effective ranges — fall back to single range for old saved plans
  const effectiveRanges: PageRange[] = s.ranges ?? [{ from: s.fromPage, to: s.toPage }];
  const multiRange = effectiveRanges.length > 1;
  // Derive the surahs shown on the card. When the session was built from the
  // user's selected units, honour their intent: a picked *surah* shows only that
  // surah's name (never the neighbours that merely share its first/last page); a
  // picked *juz* or *page range* shows all surahs its pages cover. Falls back to
  // range-intersection for old plans that have no selectedUnits.
  const surahs = useMemo(() => {
    type Seg = {
      id: number;
      nameAr: string;
      nameEn: string;
      from: number;
      to: number;
      rangeFrom: number;
    };
    // Candidate surah spans (before clamping to this session's pages). For a
    // picked surah, only that surah; for a juz/page unit, every surah in it;
    // for old plans (no units), every surah — all clamped below.
    const candidates: number[] = [];
    if (s.selectedUnits && s.selectedUnits.length > 0) {
      for (const unit of s.selectedUnits) {
        if (unit.type === "surah") {
          candidates.push(unit.surah);
        } else {
          const { from, to } =
            unit.type === "juz"
              ? juzToPages(unit.juz)
              : { from: unit.from, to: unit.to };
          for (let sura = 1; sura <= 114; sura++) {
            const sf = getSurahStartPage(sura);
            const se = getSurahEndPage(sura);
            if (sf <= to && se >= from) candidates.push(sura);
          }
        }
      }
    } else {
      for (let sura = 1; sura <= 114; sura++) candidates.push(sura);
    }

    // Clamp each candidate surah to the session's actual page ranges, so the
    // card shows only the pages this session covers — not the whole surah.
    const segs: Seg[] = [];
    const seen = new Set<number>();
    for (const sura of candidates) {
      if (seen.has(sura)) continue;
      const sf = getSurahStartPage(sura);
      const se = getSurahEndPage(sura);
      for (const r of effectiveRanges) {
        if (sf > r.to || se < r.from) continue;
        seen.add(sura);
        segs.push({
          id: sura,
          nameAr: getSurahNameArabic(sura),
          nameEn: getSurahNameEnglish(sura),
          from: Math.max(sf, r.from),
          to: Math.min(se, r.to),
          rangeFrom: r.from,
        });
        break; // one segment per surah, in the first range it overlaps
      }
    }

    segs.sort((a, b) => a.from - b.from || a.id - b.id);
    return segs;
  }, [s.selectedUnits, effectiveRanges, chapters]);
  // Each page in the session owns an equal slice of the bar, in order. A slice
  // fills only if that specific page has been read, so the position reflects
  // exactly which page was read (page 4 of 3–4 fills the right half, not the
  // left). Rendered as adjacent slices with no gaps, so it reads as one
  // continuous bar — "segmented as progress only".
  const readSet = new Set(readPages);
  const sessionPages: number[] = [];
  for (const r of effectiveRanges) {
    for (let p = r.from; p <= r.to; p++) sessionPages.push(p);
  }
  const readCount = sessionPages.filter((p) => readSet.has(p)).length;
  const progress = s.done
    ? 100
    : sessionPages.length > 0
    ? Math.round((readCount / sessionPages.length) * 100)
    : 0;

  // Pages spanned by a single displayed surah segment.
  const surahPages = (su: { from: number; to: number }): number[] => {
    const out: number[] = [];
    for (let p = su.from; p <= su.to; p++) out.push(p);
    return out;
  };
  // A surah is "ticked" when every page of its span has been read.
  const surahDone = (su: { from: number; to: number }): boolean =>
    s.done || surahPages(su).every((p) => readSet.has(p));

  // First page the user hasn't read yet — opening jumps straight there so they
  // resume where they left off. Falls back to the start when all pages are read.
  const firstUnreadPage = (pages: number[], fallback: number): number =>
    pages.find((p) => !readSet.has(p)) ?? fallback;
  // First unread page across the whole session (for the single open button).
  const resumePage = firstUnreadPage(sessionPages, s.fromPage);

  // Group surahs by which range they belong to (for multi-range display)
  const rangeGroups: Array<{ range: PageRange; surahs: typeof surahs }> = multiRange
    ? effectiveRanges.map((r) => ({
        range: r,
        surahs: surahs.filter((su) => su.rangeFrom === r.from),
      }))
    : [];

  return (
    <div className={`hifz-session hifz-session-${variant}${multiRange ? " hifz-session-multi" : ""}`}>
      <div className="hifz-session-body">
        <div className="hifz-session-info">
          <span className="hifz-session-label">{h.planSession(s.label)}</span>

          {multiRange ? (
            // Non-contiguous session: one tappable block per range
            <div className="hifz-session-ranges">
              {rangeGroups.map(({ range, surahs: rSurahs }) => (
                <button
                  key={range.from}
                  className="hifz-session-range-btn"
                  onClick={() =>
                    onOpenPage(
                      firstUnreadPage(
                        Array.from(
                          { length: range.to - range.from + 1 },
                          (_, i) => range.from + i,
                        ),
                        range.from,
                      ),
                      s,
                    )
                  }
                  title={h.openInQuran}
                >
                  <span className="hifz-session-range-surahs">
                    {rSurahs.length > 0 ? (
                      rSurahs.map((su) => (
                        <span key={su.id} className="hifz-session-surah-item">
                          <span
                            className="hifz-session-surah-name"
                            {...(lang === "ar" ? { lang: "ar", dir: "rtl" } : {})}
                          >
                            {lang === "ar" ? su.nameAr : su.nameEn}
                          </span>
                          <span className="hifz-session-surah-pages" dir="ltr">
                            {lang === "ar" ? `ص ${su.from}–${su.to}` : `pg. ${su.from}–${su.to}`}
                          </span>
                        </span>
                      ))
                    ) : (
                      <span className="hifz-session-surah-pages" dir="ltr">
                        {lang === "ar" ? `ص ${range.from}–${range.to}` : `pg. ${range.from}–${range.to}`}
                      </span>
                    )}
                  </span>
                  <span className="hifz-session-range-open">
                    <OpenBookIcon size={14} />
                  </span>
                </button>
              ))}
            </div>
          ) : surahs.length > 0 ? (
            // Single contiguous range: plain labels, single open button in actions.
            // When the session spans multiple surahs, each gets its own tick to
            // mark just that surah's pages read.
            <div className="hifz-session-surahs">
              {surahs.map((su) => (
                <span key={su.id} className="hifz-session-surah-item">
                  {surahs.length > 1 && (
                    <SurahTick
                      checked={surahDone(su)}
                      label={lang === "ar" ? su.nameAr : su.nameEn}
                      onToggle={() =>
                        onToggleSurah(surahPages(su), !surahDone(su))
                      }
                    />
                  )}
                  <span
                    className="hifz-session-surah-name"
                    {...(lang === "ar" ? { lang: "ar", dir: "rtl" } : {})}
                  >
                    {lang === "ar" ? su.nameAr : su.nameEn}
                  </span>
                  <span className="hifz-session-surah-pages" dir="ltr">
                    {lang === "ar" ? `ص ${su.from}–${su.to}` : `pg. ${su.from}–${su.to}`}
                  </span>
                </span>
              ))}
            </div>
          ) : (
            <span className="hifz-session-pages">
              {lang === "ar"
                ? `ص ${s.fromPage} – ${s.toPage}`
                : `Pg. ${s.fromPage}–${s.toPage}`}
            </span>
          )}

          {s.doneDate && <span className="hifz-session-date">{s.doneDate}</span>}
        </div>

        <div className="hifz-session-actions">
          {s.done && (
            <button
              {...tourAttr("hifzSessions.open")}
              className="hifz-session-quiz-btn"
              onClick={() => onQuiz(s)}
              aria-label={h.quizFromSession}
              title={h.quizFromSession}
            >
              <QuizIcon />
            </button>
          )}
          {!multiRange && (
            <button
              {...tourAttr("hifzSessions.open")}
              className="hifz-session-open-btn"
              onClick={() => onOpenPage(resumePage, s)}
              aria-label={h.openInQuran}
              title={h.openInQuran}
            >
              <OpenBookIcon />
            </button>
          )}
          <button
            {...tourAttr("hifzSessions.done")}
            className={`hifz-session-check${s.done ? " checked" : ""}`}
            onClick={() => onToggle(s.id)}
            aria-label={s.done ? h.planUndone : h.planDone}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </button>
        </div>
      </div>
      <div
        className="hifz-session-bar-track"
        role="progressbar"
        aria-valuenow={progress}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        {sessionPages.map((p) => (
          <span
            key={p}
            className={`hifz-session-bar-slice${s.done || readSet.has(p) ? " filled" : ""}`}
          />
        ))}
      </div>
    </div>
  );
};

// ─── Sub-component: DashboardView ────────────────────────────────────────────

interface DashboardViewProps {
  plan: HifzPlan;
  chapters: any[];
  onToggleSession: (id: string) => void;
  onReset: () => void;
  onEdit: () => void;
  onOpenPage: (page: number, session?: PlanSession) => void;
  onQuiz: (session: PlanSession) => void;
  onToggleSurah: (pages: number[], read: boolean) => void;
  onStartNewRound: () => void;
  onViewAllSessions: () => void;
  bestPlan: BestPlanRecord | null;
  latestPlan: BestPlanRecord | null;
  lang: "ar" | "en";
  t: any;
  readPages: number[];
}

const DashboardView: React.FC<DashboardViewProps> = ({
  plan,
  chapters,
  onToggleSession,
  onReset,
  onEdit,
  onOpenPage,
  onQuiz,
  onToggleSurah,
  onStartNewRound,
  onViewAllSessions,
  bestPlan,
  latestPlan,
  lang,
  t,
  readPages,
}) => {
  const h = t.hifz;
  useStreakRefresh();
  const [showNewRoundConfirm, setShowNewRoundConfirm] = useState(false);
  const [showStreakInfo, setShowStreakInfo] = useState(false);
  const [showStreakPanel, setShowStreakPanel] = useState(false);
  const [showTodayPanel, setShowTodayPanel] = useState(false);
  const [heroPage, setHeroPage] = useState(0);

  // Streak restore: re-checked whenever sessions change (a completion is
  // recorded before the plan updates). A finished restore applies here, and
  // the re-render it causes picks up the reconnected streak.
  const { locked: proLocked } = useProGate();
  const { openNote } = useSubscription();
  const [presentToast] = useIonToast();
  const [restore, setRestore] = useState<RestoreState>(NO_RESTORE);
  // Through a ref: neither the toast function nor the strings are promised to
  // keep their identity, and re-running this on every render would loop.
  const toastRestored = useRef((days: number) => {});
  toastRestored.current = (days: number) =>
    presentToast({
      message: h.streakRestored(days),
      duration: 3500,
      position: "top",
      cssClass: "rfq-toast-top",
    });
  useEffect(() => {
    const { state, restoredTo } = checkStreakRestore(plan.sessions, !proLocked);
    setRestore(state);
    if (restoredTo !== null) toastRestored.current(restoredTo);
  }, [plan.sessions, proLocked]);

  // Put these dialogs on the back ladder so an edge swipe dismisses the dialog
  // instead of counting toward leaving the page.
  useEffect(() => {
    if (!showNewRoundConfirm) return;
    return registerOverlay(() => setShowNewRoundConfirm(false));
  }, [showNewRoundConfirm]);

  useEffect(() => {
    if (!showStreakInfo) return;
    return registerOverlay(() => setShowStreakInfo(false));
  }, [showStreakInfo]);

  useEffect(() => {
    if (!showStreakPanel) return;
    return registerOverlay(() => setShowStreakPanel(false));
  }, [showStreakPanel]);

  useEffect(() => {
    if (!showTodayPanel) return;
    return registerOverlay(() => setShowTodayPanel(false));
  }, [showTodayPanel]);
  const heroScrollRef = React.useRef<HTMLDivElement>(null);
  const sessions = plan.sessions;
  const doneSessions = sessions.filter((s) => s.done).length;
  const totalSessions = sessions.length;
  // Plan completeness by pages read (partial sessions count), not done/total.
  const planPct = planReadProgress(plan, readPages);
  const memorizedPages = countMemorizedPages(plan.memorized, chapters);
  const quranPct = (memorizedPages / 604) * 100;
  const streak = computeStreakPersistent(sessions);
  const doneToday = sessionsDoneToday(sessions);
  const todaySessions = doneToday.length;
  const recovery = streakRecoveryInfo(sessions);
  const daysActive = countActiveDays(plan);
  const maxSessionsPerDay = computeMaxSessionsPerDay(sessions);

  const incomplete = sessions.filter((s) => !s.done);
  const nextSession = incomplete[0] ?? null;
  const comingUpSession = incomplete[1] ?? null;
  // "Previous" shows the most recently completed session — by doneDate, then by
  // session order for ties — not simply the last done one in list order.
  const doneList = sessions.filter((s) => s.done);
  const lastDoneSession =
    doneList.length > 0
      ? doneList.reduce((latest, s) => {
          const sd = s.doneDate ?? "";
          const ld = latest.doneDate ?? "";
          if (sd > ld) return s;
          if (sd < ld) return latest;
          // Same (or missing) date → prefer the later session in plan order.
          return sessions.indexOf(s) > sessions.indexOf(latest) ? s : latest;
        })
      : null;

  // Leaving for the reader or a quiz closes the today panel first, so it is
  // not left on the back ladder (or open) behind the page we navigate to.
  const openPageFromToday = (page: number, session?: PlanSession) => {
    setShowTodayPanel(false);
    onOpenPage(page, session);
  };
  const quizFromToday = (session: PlanSession) => {
    setShowTodayPanel(false);
    onQuiz(session);
  };
  const todayPanelKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setShowTodayPanel(true);
    }
  };

  return (
    <div className="hifz-plan" dir={lang === "ar" ? "rtl" : "ltr"}>
      {/* ── Hero card: horizontally scrollable pages of charts ── */}
      <div
        {...tourAttr("hifzDashboard.hero")}
        className="hifz-hero-scroll"
        ref={heroScrollRef}
        onScroll={() => {
          const el = heroScrollRef.current;
          if (!el) return;
          // RTL-safe page detection: scrollLeft's sign/origin varies across
          // engines in RTL, so derive the page from the fraction scrolled
          // (|scrollLeft| ÷ maxScroll) rather than scrollLeft alone.
          const maxScroll = el.scrollWidth - el.clientWidth;
          const pageCount = el.children.length;
          const page =
            maxScroll <= 0
              ? 0
              : Math.round(
                  (Math.abs(el.scrollLeft) / maxScroll) * (pageCount - 1),
                );
          setHeroPage(Math.min(Math.max(page, 0), pageCount - 1));
        }}
      >
        {/* Page 1: Plan + Quran donuts */}
        <div className="hifz-hero-page">
          <DonutChart
            percent={quranPct}
            color="var(--color-quran)"
            label={h.quranMemorized}
            sublabel={`${memorizedPages} / 604`}
            size={100}
          />
          <DonutChart
            percent={planPct}
            color="#5b8dd9"
            label={h.planCompletion}
            sublabel={`${doneSessions} / ${totalSessions}`}
            size={100}
          />
        </div>
        {/* Page 2: Plan activity — days since start, today, best day */}
        <div className="hifz-hero-page hifz-hero-page-titled">
          <div className="hifz-hero-page-body hifz-hero-page-stats hifz-hero-page-stats--tri">
            <div className="hifz-hero-big-stat">
              <span className="hifz-hero-big-num">{daysActive}</span>
              <span className="hifz-hero-big-lbl">{h.daysActive}</span>
            </div>
            <div className="hifz-hero-stat-divider" />
            <div
              className="hifz-hero-big-stat hifz-hero-big-stat--tappable"
              role="button"
              tabIndex={0}
              onClick={() => setShowTodayPanel(true)}
              onKeyDown={todayPanelKeyDown}
            >
              <span className="hifz-hero-big-num">{todaySessions}</span>
              <span className="hifz-hero-big-lbl">{h.heroToday}</span>
            </div>
            <div className="hifz-hero-stat-divider" />
            <div className="hifz-hero-big-stat">
              <span className="hifz-hero-big-num">{maxSessionsPerDay || "—"}</span>
              <span className="hifz-hero-big-lbl">{h.heroBestDay}</span>
            </div>
          </div>
        </div>
        {/* Page 3: Round duration — latest plan vs best plan */}
        <div className="hifz-hero-page hifz-hero-page-titled">
          <div className="hifz-hero-page-body hifz-hero-page-stats">
            <div className="hifz-hero-big-stat">
              {latestPlan ? (
                <>
                  <span className="hifz-hero-big-num">{latestPlan.daysToFinish}<span className="hifz-hero-big-unit">{h.bestPlanDays}</span></span>
                  <span className="hifz-hero-big-lbl">{h.latestPlan}</span>
                  <span className="hifz-hero-big-sub">{latestPlan.totalPages}{h.bestPlanPages} · {latestPlan.totalSessions} {h.sessionsWord}</span>
                </>
              ) : (
                <>
                  <span className="hifz-hero-big-num">—</span>
                  <span className="hifz-hero-big-lbl">{h.latestPlan}</span>
                  <span className="hifz-hero-big-sub">{h.bestPlanNone}</span>
                </>
              )}
            </div>
            <div className="hifz-hero-stat-divider" />
            <div className="hifz-hero-big-stat">
              {bestPlan ? (
                <>
                  <span className="hifz-hero-big-num">{bestPlan.daysToFinish}<span className="hifz-hero-big-unit">{h.bestPlanDays}</span></span>
                  <span className="hifz-hero-big-lbl">{h.bestPlan}</span>
                  <span className="hifz-hero-big-sub">{bestPlan.totalPages}{h.bestPlanPages} · {bestPlan.totalSessions} {h.sessionsWord}</span>
                </>
              ) : (
                <>
                  <span className="hifz-hero-big-num">—</span>
                  <span className="hifz-hero-big-lbl">{h.bestPlan}</span>
                  <span className="hifz-hero-big-sub">{h.bestPlanNone}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
      {/* Scroll indicator dots */}
      <div className="hifz-hero-dots" aria-hidden="true">
        <span className={`hifz-hero-dot${heroPage === 0 ? " hifz-hero-dot-active" : ""}`} />
        <span className={`hifz-hero-dot${heroPage === 1 ? " hifz-hero-dot-active" : ""}`} />
        <span className={`hifz-hero-dot${heroPage === 2 ? " hifz-hero-dot-active" : ""}`} />
      </div>

      {/* ── 4-chip stat row ── */}
      <div className="hifz-stat-row">
        <div className="hifz-stat-chip">
          <div className="hifz-stat-icon hifz-stat-icon-done">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="18" height="18">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <span className="hifz-stat-num">{doneSessions}</span>
          <span className="hifz-stat-lbl">{h.sessionsDone}</span>
        </div>
        <div className="hifz-stat-chip">
          <div className="hifz-stat-icon hifz-stat-icon-left">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </div>
          <span className="hifz-stat-num">{totalSessions - doneSessions}</span>
          <span className="hifz-stat-lbl">{h.sessionsLeft}</span>
        </div>
        <div
          className="hifz-stat-chip hifz-stat-chip--tappable hifz-stat-chip-today"
          {...tourAttr("hifzDashboard.today.chip")}
          role="button"
          tabIndex={0}
          onClick={() => setShowTodayPanel(true)}
          onKeyDown={todayPanelKeyDown}
        >
          <div className="hifz-stat-icon hifz-stat-icon-pages">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
          </div>
          <span className="hifz-stat-num">{todaySessions}</span>
          <span className="hifz-stat-lbl">{h.todaySessions}</span>
        </div>
        {/* The chip opens the full streak panel; the (i) inside it opens the
            recovery explainer, so that button stops the click from reaching
            the chip behind it. */}
        <div
          {...tourAttr("hifzDashboard.streak", "hifzDashboard.streakCare.streak")}
          className="hifz-stat-chip hifz-stat-chip-streak hifz-stat-chip--tappable"
          role="button"
          tabIndex={0}
          onClick={() => setShowStreakPanel(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setShowStreakPanel(true);
            }
          }}
        >
          <div className="hifz-stat-icon hifz-stat-icon-streak">
            <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
              <path d="M20 4C10 4 4 9 4 15.5c0 2 .6 3.4 1.4 4.2C9 16 12.5 13.6 17 12c-3.6 2.2-6.6 5-8.7 8.6.9.3 1.9.4 3 .4C18 21 20 12.5 20 4z" />
            </svg>
          </div>
          <span className="hifz-stat-num">{streak}</span>
          <span className="hifz-stat-lbl">{h.streakDays}</span>
          {/* Info button — explains recovery; highlighted when a miss is recoverable. */}
          <button
            type="button"
            className={
              "hifz-streak-info-btn" +
              (recovery.recoverable ? " hifz-streak-info-btn--alert" : "")
            }
            onClick={(e) => {
              e.stopPropagation();
              setShowStreakInfo(true);
            }}
            aria-label={h.streakInfoTitle}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="14" height="14">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
          </button>
        </div>
      </div>

      {/* ── Streak restore (Pro): bring back a lost long streak ── */}
      {restore.kind !== "none" && (
        <section
          className="hifz-restore-card"
          aria-label={h.streakRestoreTitle(restore.lostLength)}
          {...tourAttr("hifzDashboard.streakCare.restore")}
        >
          <p className="hifz-restore-title">{h.streakRestoreTitle(restore.lostLength)}</p>
          <p className="hifz-restore-body">
            {restore.kind === "available"
              ? h.streakRestoreStart(restore.needed, restore.startBy === todayStr())
              : restore.kind === "inProgress"
                ? h.streakRestoreProgress(restore.progress, restore.needed)
                : h.streakRestoreComplete}
          </p>
          <div
            className="hifz-restore-days"
            role="img"
            aria-label={h.streakRestoreProgress(restore.progress, restore.needed)}
          >
            {Array.from({ length: restore.needed }, (_, i) => (
              <span key={i} className={"hifz-restore-day" + (i < restore.progress ? " done" : "")} />
            ))}
          </div>
          {restore.kind !== "complete" && (
            <p className="hifz-restore-note">{h.streakRestoreOneChance}</p>
          )}
          {proLocked && (
            <div className="hifz-restore-pro">
              {restore.kind !== "complete" && <span>{h.streakRestorePro}</span>}
              <button className="rf-btn rf-btn--secondary rf-btn--sm" onClick={() => openNote("streakRestore")}>
                {h.streakRestoreSeePro}
              </button>
            </div>
          )}
        </section>
      )}

      {/* ── All-sessions entry — replaces the removed header button ── */}
      <button
        type="button"
        {...tourAttr("hifzDashboard.sessions")}
        className="hifz-all-sessions-row"
        onClick={onViewAllSessions}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <line x1="8" y1="6" x2="21" y2="6" />
          <line x1="8" y1="12" x2="21" y2="12" />
          <line x1="8" y1="18" x2="21" y2="18" />
          <line x1="3" y1="6" x2="3.01" y2="6" strokeLinecap="round" strokeWidth="3" />
          <line x1="3" y1="12" x2="3.01" y2="12" strokeLinecap="round" strokeWidth="3" />
          <line x1="3" y1="18" x2="3.01" y2="18" strokeLinecap="round" strokeWidth="3" />
        </svg>
        <span className="hifz-all-sessions-label">{h.viewAllSessions}</span>
        <svg className="hifz-all-sessions-chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {lang === "ar" ? <path d="M15 18l-6-6 6-6" /> : <path d="M9 18l6-6-6-6" />}
        </svg>
      </button>

      {/* ── Streak panel — the same read-out the Account tab shows ── */}
      {showStreakPanel && (
        <AccountModal
          title={h.streakInfoTitle}
          onClose={() => setShowStreakPanel(false)}
        >
          <div className="hifz-streak-panel">
            <StreakPanel sessions={sessions} lang={lang} />
            <StreakReminderRow lang={lang} />
          </div>
        </AccountModal>
      )}

      {/* ── Today panel — the sessions finished today, each openable ── */}
      {showTodayPanel && (
        <AccountModal
          title={h.heroToday}
          onClose={() => setShowTodayPanel(false)}
        >
          <div className="hifz-today-panel" dir={lang === "ar" ? "rtl" : "ltr"}>
            {doneToday.length === 0 ? (
              <p className="hifz-empty-hint">{h.todaySessionsEmpty}</p>
            ) : (
              <div className="hifz-sessions-list">
                {doneToday.map((s) => (
                  <SessionCard
                    key={s.id}
                    session={s}
                    variant="done"
                    onToggle={onToggleSession}
                    onOpenPage={openPageFromToday}
                    onQuiz={quizFromToday}
                    onToggleSurah={onToggleSurah}
                    lang={lang}
                    h={h}
                    chapters={chapters}
                    readPages={readPages}
                  />
                ))}
              </div>
            )}
          </div>
        </AccountModal>
      )}

      {/* ── Streak recovery info dialog ── */}
      {showStreakInfo && (
        <div className="hifz-confirm-backdrop" onClick={() => setShowStreakInfo(false)}>
          <div className="hifz-confirm-dialog hifz-streak-info-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="hifz-streak-info-icon">
              <svg viewBox="0 0 24 24" fill="currentColor" width="28" height="28">
                <path d="M20 4C10 4 4 9 4 15.5c0 2 .6 3.4 1.4 4.2C9 16 12.5 13.6 17 12c-3.6 2.2-6.6 5-8.7 8.6.9.3 1.9.4 3 .4C18 21 20 12.5 20 4z" />
              </svg>
            </div>
            <p className="hifz-confirm-title">{h.streakInfoTitle}</p>
            {recovery.recoverable ? (
              <>
                <p className="hifz-confirm-body">
                  {h.streakRecoverAvailable(STREAK_RECOVERY_THRESHOLD)}
                </p>
                <div className="hifz-streak-recover-progress">
                  <div className="hifz-streak-recover-bar">
                    <div
                      className="hifz-streak-recover-fill"
                      style={{
                        width: `${Math.min(100, (recovery.sessionsToday / STREAK_RECOVERY_THRESHOLD) * 100)}%`,
                      }}
                    />
                  </div>
                  <span className="hifz-streak-recover-count">
                    {recovery.sessionsToday} / {STREAK_RECOVERY_THRESHOLD}
                  </span>
                </div>
                {recovery.needed > 0 && (
                  <p className="hifz-streak-recover-hint">
                    {h.streakRecoverNeeded(recovery.needed)}
                  </p>
                )}
              </>
            ) : (
              <p className="hifz-confirm-body">
                {h.streakInfoBody(STREAK_RECOVERY_THRESHOLD)}
              </p>
            )}
            <div className="hifz-confirm-actions">
              <button className="hifz-confirm-yes" onClick={() => setShowStreakInfo(false)}>
                {h.streakInfoOk}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Session context row: previous / up next / coming up ── */}
      {sessions.length === 0 && (
        <p className="hifz-empty-hint">{h.planEmpty}</p>
      )}

      {incomplete.length === 0 && sessions.length > 0 && (
        <div className="hifz-all-done-block">
          <div className="hifz-all-done-banner">
            {lang === "ar" ? "🎉 أحسنت! اكتملت جميع الجلسات" : "🎉 Well done! All sessions complete"}
          </div>
          <button
            className="hifz-new-round-btn"
            onClick={() => setShowNewRoundConfirm(true)}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
            {h.startNewRound}
          </button>
          {showNewRoundConfirm && (
            <div className="hifz-confirm-backdrop" onClick={() => setShowNewRoundConfirm(false)}>
              <div className="hifz-confirm-dialog" onClick={(e) => e.stopPropagation()}>
                <p className="hifz-confirm-title">{h.newRoundConfirmTitle}</p>
                <p className="hifz-confirm-body">{h.newRoundConfirmBody}</p>
                <div className="hifz-confirm-actions">
                  <button className="hifz-confirm-cancel" onClick={() => setShowNewRoundConfirm(false)}>
                    {h.newRoundConfirmNo}
                  </button>
                  <button className="hifz-confirm-yes" onClick={() => { setShowNewRoundConfirm(false); onStartNewRound(); }}>
                    {h.newRoundConfirmYes}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {sessions.length > 0 && incomplete.length > 0 && (
        <div className="hifz-session-row">
          {lastDoneSession && (
            <div className="hifz-session-col">
              <span className="hifz-session-col-label hifz-section-done-title">{h.sessionPrevious}</span>
              <SessionCard
                session={lastDoneSession}
                variant="done"
                onToggle={onToggleSession}
                onOpenPage={onOpenPage}
                onQuiz={onQuiz}
                onToggleSurah={onToggleSurah}
                lang={lang}
                h={h}
                chapters={chapters}
                readPages={readPages}
              />
            </div>
          )}
          {nextSession && (
            <div className="hifz-session-col">
              <span className="hifz-session-col-label hifz-section-today">{h.sessionNext}</span>
              <SessionCard
                session={nextSession}
                variant="next"
                onToggle={onToggleSession}
                onOpenPage={onOpenPage}
                onQuiz={onQuiz}
                onToggleSurah={onToggleSurah}
                lang={lang}
                h={h}
                chapters={chapters}
                readPages={readPages}
              />
            </div>
          )}
          {comingUpSession && (
            <div className="hifz-session-col">
              <span className="hifz-session-col-label">{h.sessionRemaining}</span>
              <SessionCard
                session={comingUpSession}
                variant="remaining"
                onToggle={onToggleSession}
                onOpenPage={onOpenPage}
                onQuiz={onQuiz}
                onToggleSurah={onToggleSurah}
                lang={lang}
                h={h}
                chapters={chapters}
                readPages={readPages}
              />
            </div>
          )}
        </div>
      )}

    </div>
  );
};

// ─── Sub-component: HifzSessionsView ────────────────────────────────────────

interface HifzSessionsViewProps {
  plan: HifzPlan;
  chapters: any[];
  onToggleSession: (id: string) => void;
  onBack: () => void;
  onOpenPage: (page: number, session?: PlanSession) => void;
  onQuiz: (session: PlanSession) => void;
  onToggleSurah: (pages: number[], read: boolean) => void;
  onEdit: () => void;
  onRequestReset: () => void;
  onRequestDelete: () => void;
  lang: "ar" | "en";
  t: any;
  readPages: number[];
}

const HifzSessionsView: React.FC<HifzSessionsViewProps> = ({
  plan,
  chapters,
  onToggleSession,
  onBack,
  onOpenPage,
  onQuiz,
  onToggleSurah,
  onEdit,
  onRequestReset,
  onRequestDelete,
  lang,
  t,
  readPages,
}) => {
  const h = t.hifz;
  const sessions = plan.sessions;
  const doneCount = sessions.filter((s) => s.done).length;
  const total = sessions.length;
  const [completedOpen, setCompletedOpen] = useState(false);

  const incomplete = sessions.filter((s) => !s.done);
  const done = sessions.filter((s) => s.done);

  const getVariant = (s: PlanSession): "next" | "remaining" | "done" => {
    if (s.done) return "done";
    const firstIncomplete = sessions.find((x) => !x.done);
    return firstIncomplete?.id === s.id ? "next" : "remaining";
  };

  return (
    <div className="hifz-sessions-view" dir={lang === "ar" ? "rtl" : "ltr"}>

      {/* Uncompleted sessions */}
      {incomplete.length > 0 && (
        <div className="hifz-sessions-section">
          <div className="hifz-sessions-section-label">
            <span>{h.sessionsUncompleted}</span>
            <span className="hifz-sessions-section-count">{incomplete.length}</span>
          </div>
          <div className="hifz-sessions-list">
            {incomplete.map((s) => (
              <SessionCard
                key={s.id}
                session={s}
                variant={getVariant(s)}
                onToggle={onToggleSession}
                onOpenPage={onOpenPage}
                onQuiz={onQuiz}
                onToggleSurah={onToggleSurah}
                lang={lang}
                h={h}
                chapters={chapters}
                readPages={readPages}
              />
            ))}
          </div>
        </div>
      )}

      {/* Completed sessions — collapsible */}
      {done.length > 0 && (
        <div className="hifz-sessions-section hifz-sessions-section-done">
          <button
            className="hifz-sessions-section-label hifz-sessions-section-toggle"
            onClick={() => setCompletedOpen((o) => !o)}
            aria-expanded={completedOpen}
          >
            <span>{h.sessionsCompleted}</span>
            <span className="hifz-sessions-section-count">{done.length}</span>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              width="14"
              height="14"
              className={`hifz-sessions-chevron${completedOpen ? " open" : ""}`}
            >
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
          {completedOpen && (
            <div className="hifz-sessions-list">
              {done.map((s) => (
                <SessionCard
                  key={s.id}
                  session={s}
                  variant="done"
                  onToggle={onToggleSession}
                  onOpenPage={onOpenPage}
                  onQuiz={onQuiz}
                  onToggleSurah={onToggleSurah}
                  lang={lang}
                  h={h}
                  chapters={chapters}
                  readPages={readPages}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Plan actions — moved off the dashboard, which is now read-only.
             Labelled rather than icon-only so the destructive ones read
             clearly, and placed last so they are out of the way. ── */}
      <div className="hifz-plan-actions">
        <button
          type="button"
          className="hifz-plan-action hifz-plan-action--edit"
          onClick={onEdit}
        >
          {h.planEdit}
        </button>
        <button
          type="button"
          className="hifz-plan-action hifz-plan-action--reset"
          onClick={onRequestReset}
        >
          {h.planReset}
        </button>
        <button
          type="button"
          className="hifz-plan-action hifz-plan-action--delete"
          onClick={onRequestDelete}
        >
          {h.planDelete}
        </button>
      </div>
    </div>
  );
};

// ─── Main Page ────────────────────────────────────────────────────────────────

const Hifz: React.FC = () => {
  const { t, lang } = useLang();
  const { isNight } = useTheme();
  const history = useHistory();
  const { toastFrozen, toastEarned } = useFreezeToast();

  const [plan, setPlan] = useState<HifzPlan | null>(null);
  const [view, setView] = useState<"setup" | "plan" | "sessions">("setup");
  // The saved plan loads asynchronously and `view` reads "setup" until it
  // does, so the tours wait for that first load to settle.
  const [planChecked, setPlanChecked] = useState(false);
  // The sessions view, and setup while editing a plan, register themselves
  // as overlays so Back walks out of them; their tours belong to them.
  usePageTour(["hifzSetup"], { ready: planChecked && view === "setup", overOverlay: plan !== null });
  usePageTour(["hifzDashboard", "hifzDashboard.today", "hifzDashboard.streakCare"], { ready: planChecked && view === "plan" && plan !== null });
  usePageTour(["hifzSessions"], { ready: planChecked && view === "sessions", overOverlay: true });
  const [chapters, setChapters] = useState<any[]>([]);
  const [showAddSheet, setShowAddSheet] = useState(false);
  const [bestPlan, setBestPlan] = useState<BestPlanRecord | null>(null);
  const [latestPlan, setLatestPlan] = useState<BestPlanRecord | null>(null);
  const [readPages, setReadPages] = useState<number[]>([]);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Same back-ladder treatment as the dashboard dialogs above: an open confirm
  // swallows the swipe rather than letting it fall through to the sub-view.
  useEffect(() => {
    if (!showResetConfirm) return;
    return registerOverlay(() => setShowResetConfirm(false));
  }, [showResetConfirm]);

  useEffect(() => {
    if (!showDeleteConfirm) return;
    return registerOverlay(() => setShowDeleteConfirm(false));
  }, [showDeleteConfirm]);

  const [memorized, setMemorized] = useState<MemorizedUnit[]>([]);
  const [goal, setGoal] = useState<HifzGoal>({
    quantity: 5,
    unit: "pages",
  });

  // Sync read pages when the user returns from the viewer. Read sync localStorage
  // first for an instant update, then reconcile against the async (native) store
  // which is the source of truth on Android.
  useIonViewDidEnter(() => {
    const rs = loadHifzReadingSession();
    if (rs) setReadPages(rs.readPages);
    loadHifzReadingSessionAsync()
      .then((async) => {
        if (async) setReadPages(async.readPages);
      })
      .catch(() => {});
  });

  // Refresh progress the instant a page is marked read in the viewer — this
  // avoids any race between the async cache write and the view-enter lifecycle.
  useEffect(() => {
    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<number[]>).detail;
      if (Array.isArray(detail)) setReadPages(detail);
    };
    window.addEventListener("hifz-read-pages-changed", onChange);
    return () => window.removeEventListener("hifz-read-pages-changed", onChange);
  }, []);

  // Auto-complete: when every page of a session has been read, mark it done.
  useEffect(() => {
    if (!plan) return;
    const completedIds: string[] = [];
    const today = todayStr();
    const sessions = plan.sessions.map((s) => {
      if (!s.done && isSessionFullyRead(s, readPages)) {
        completedIds.push(s.id);
        return { ...s, done: true, doneDate: today };
      }
      return s;
    });
    if (completedIds.length === 0) return;

    const updated = { ...plan, sessions };
    savePlan(updated);
    savePlanAsync(updated).catch(() => {});
    setPlan(updated);

    // Sessions auto-completed today → keep the persistent streak in step,
    // settle any missed days against a freeze, attempt repair, and award any
    // freezes the extra sessions earned. Each id is recorded separately so a
    // batch of sessions counts as the several sessions it is.
    let frozenDays = 0;
    let earnedFreezes = 0;
    for (const id of completedIds) {
      const r = recordHifzSession(sessions, id, today);
      frozenDays += r.frozen.length;
      earnedFreezes += r.earned;
    }
    toastFrozen(frozenDays);
    toastEarned(earnedFreezes);

    // If this completed the whole plan, record a best run.
    if (sessions.every((s) => s.done)) {
      const days = countActiveDays(updated);
      const pages = countMemorizedPages(updated.memorized, chapters);
      const record: BestPlanRecord = {
        completedAt: today,
        daysToFinish: days,
        totalPages: pages,
        totalSessions: sessions.length,
      };
      const existing = loadBestPlan();
      if (!existing || days < existing.daysToFinish) {
        persistBestPlan(record);
        setBestPlan(record);
      }
      // The latest run is always the most recent completion.
      persistLatestPlan(record);
      setLatestPlan(record);
    }
  }, [readPages, plan, chapters, toastFrozen, toastEarned]);

  // Sync wrote newer data to the stores. This page must follow it: every save
  // here writes its whole copy back, so a stale plan would undo the other
  // phone's progress on all devices. A plan that arrives on the setup screen
  // takes over from it, or creating one there would replace the cloud's plan.
  const planRef = useRef(plan);
  planRef.current = plan;
  const viewRef = useRef(view);
  viewRef.current = view;
  useSyncRefresh(["hifzPlan", "hifzBest", "hifzLatest", "hifzReading"], async () => {
    // Each store on its own: one unreadable record must not keep a stale plan on
    // screen. An unreadable store keeps what is shown; sync reports it.
    const [planRes, bestRes, latestRes, readingRes] = await Promise.allSettled([
      loadPlanStrict(),
      loadBestPlanStrict(),
      loadLatestPlanStrict(),
      loadHifzReadingSessionStrict(),
    ]);
    if (bestRes.status === "fulfilled") setBestPlan(bestRes.value);
    if (latestRes.status === "fulfilled") setLatestPlan(latestRes.value);
    if (readingRes.status === "fulfilled") setReadPages(readingRes.value?.readPages ?? []);
    if (planRes.status === "rejected") return;
    const saved = planRes.value;
    const hadPlan = planRef.current !== null;
    const editing = hadPlan && viewRef.current === "setup";
    setPlan(saved);
    if (saved && !editing) {
      setMemorized(saved.memorized);
      setGoal(saved.goal);
    }
    if (saved && !hadPlan) setView("plan");
    if (!saved && hadPlan) {
      setMemorized([]);
      setView("setup");
    }
  });

  useEffect(() => {
    // Load saved plan from storage (web localStorage or native Capacitor Preferences)
    const loadInitial = async () => {
      const saved = await loadPlanAsync();
      if (saved) {
        setPlan(saved);
        setMemorized(saved.memorized);
        setGoal(saved.goal);
        setView("plan");
        // Seed the persistent streak store from any already-completed sessions,
        // so existing users' streaks aren't lost the first time they reset.
        // Deliberately only recordStreakDay: routing historical sessions
        // through recordHifzSession would settle and earn against past dates,
        // minting freezes retroactively for work already done.
        for (const s of saved.sessions) {
          if (s.done && s.doneDate) recordStreakDay(s.doneDate);
        }
        // Now that the store reflects reality, cover any missed days with a
        // freeze — otherwise a user who simply opens the app after a lapse
        // sees a broken streak until they next complete a session.
        settleHifzFreezes(saved.sessions);
      }
      setPlanChecked(true);
      const best = await loadBestPlanAsync();
      setBestPlan(best);
      const latest = await loadLatestPlanAsync();
      setLatestPlan(latest);
      // Populate read pages on mount so progress bars are correct immediately,
      // not only after a view re-enter.
      const rs = await loadHifzReadingSessionAsync();
      if (rs) setReadPages(rs.readPages);
    };

    loadInitial();

    // Fetch metadata in parallel; if offline, chapters will fail but plan is already loaded
    initMetadata()
      .then(() => {
        const chs = getChapters();
        setChapters(chs);
      })
      .catch(() => {
        // Offline or error fetching metadata — already loaded plan from storage above
      });
  }, []);

  const handleGenerate = useCallback(() => {
    const sessions = generateSessions(memorized, goal, chapters);
    // When editing an existing plan, preserve done state for sessions that still match
    const existingDoneMap = new Map(
      (plan?.sessions ?? [])
        .filter((s) => s.done)
        .map((s) => [`${s.fromPage}-${s.toPage}`, s]),
    );
    const mergedSessions = sessions.map((s) => {
      const key = `${s.fromPage}-${s.toPage}`;
      const prev = existingDoneMap.get(key);
      return prev ? { ...s, done: prev.done, doneDate: prev.doneDate } : s;
    });
    const newPlan: HifzPlan = {
      memorized,
      goal,
      sessions: mergedSessions,
      createdAt: plan?.createdAt ?? new Date().toISOString(),
    };
    persistPlan(newPlan);
    setPlan(newPlan);
    setView("plan");
  }, [memorized, goal, chapters, plan]);

  const handleToggleSession = useCallback(
    (id: string) => {
      if (!plan) return;
      const today = todayStr();
      const target = plan.sessions.find((s) => s.id === id);
      const nowDone = target ? !target.done : false;
      const sessions = plan.sessions.map((s) =>
        s.id === id
          ? { ...s, done: !s.done, doneDate: !s.done ? today : undefined }
          : s,
      );
      const updated = { ...plan, sessions };
      savePlan(updated);
      savePlanAsync(updated).catch(() => {});
      setPlan(updated);

      // Record today in the persistent streak store when completing a session,
      // so the streak survives later plan resets / new rounds / deletes. This
      // also settles freezes against any missed day, attempts repair, and
      // awards freezes for extra sessions. Un-marking records nothing: the
      // per-day store is keyed by session id, so re-marking cannot mint a
      // second freeze for the same session.
      if (nowDone) {
        const r = recordHifzSession(sessions, id, today);
        toastFrozen(r.frozen.length);
        toastEarned(r.earned);
      }

      // Keep the read-pages cache in sync with the manual checkmark: marking a
      // session done fills its pages, un-marking clears them, so the progress
      // bars (which are driven by readPages) always match the done state.
      if (target) {
        const ranges = target.ranges ?? [{ from: target.fromPage, to: target.toPage }];
        const sessionPages: number[] = [];
        for (const r of ranges) {
          for (let p = r.from; p <= r.to; p++) sessionPages.push(p);
        }
        setReadPages((prev) => {
          const next = nowDone
            ? Array.from(new Set([...prev, ...sessionPages]))
            : prev.filter((p) => !sessionPages.includes(p));
          const existing = loadHifzReadingSession();
          persistHifzReadingSession({
            ranges: existing?.ranges ?? ranges,
            readPages: next,
            sessionIds: existing?.sessionIds ?? [id],
          });
          return next;
        });
      }

      // Check if plan just completed — save best record
      const allDone = sessions.every((s) => s.done);
      if (allDone) {
        const days = countActiveDays(updated);
        const pages = countMemorizedPages(updated.memorized, chapters);
        const record: BestPlanRecord = {
          completedAt: today,
          daysToFinish: days,
          totalPages: pages,
          totalSessions: sessions.length,
        };
        const existing = loadBestPlan();
        if (!existing || days < existing.daysToFinish) {
          persistBestPlan(record);
          setBestPlan(record);
        }
        // The latest run is always the most recent completion.
        persistLatestPlan(record);
        setLatestPlan(record);
      }
    },
    [plan, chapters, toastFrozen, toastEarned],
  );

  // Mark/unmark a single surah's pages as read (per-surah tick in a multi-surah
  // session). Updates the shared readPages cache, which drives the session bars
  // and the overall plan percentage. Records a streak day when marking read.
  const handleToggleSurah = useCallback(
    (pages: number[], read: boolean) => {
      setReadPages((prev) => {
        const next = read
          ? Array.from(new Set([...prev, ...pages]))
          : prev.filter((p) => !pages.includes(p));
        const existing = loadHifzReadingSession();
        persistHifzReadingSession({
          ranges: existing?.ranges ?? [],
          readPages: next,
          sessionIds: existing?.sessionIds ?? [],
        });
        return next;
      });
      // Keeps the streak alive but deliberately does not earn a freeze:
      // marking pages read is not a session, has no session id to count, and
      // shouldn't mint freezes for work the plan doesn't track.
      if (read) recordStreakDay(todayStr());
    },
    [],
  );

  const handleReset = useCallback(() => {
    if (!plan) return;
    const sessions = plan.sessions.map((s) => ({
      ...s,
      done: false,
      doneDate: undefined,
    }));
    const updated = { ...plan, sessions };
    savePlan(updated);
    savePlanAsync(updated).catch(() => {});
    setPlan(updated);
    // Wipe the saved read-pages cache so every progress bar resets to 0%.
    clearHifzReadingSession();
    clearHifzReadingSessionAsync().catch(() => {});
    setReadPages([]);
  }, [plan]);

  // Delete the whole plan and its read-pages cache, returning to the empty
  // create-plan setup screen.
  const handleDeletePlan = useCallback(() => {
    clearPlan();
    clearPlanAsync().catch(() => {});
    clearHifzReadingSession();
    clearHifzReadingSessionAsync().catch(() => {});
    setReadPages([]);
    setPlan(null);
    setMemorized([]);
    setView("setup");
  }, []);

  const handleStartNewRound = useCallback(() => {
    if (!plan) return;
    // Save best plan record before resetting if this completion is the best
    const days = countActiveDays(plan);
    const pages = countMemorizedPages(plan.memorized, chapters);
    const record: BestPlanRecord = {
      completedAt: todayStr(),
      daysToFinish: days,
      totalPages: pages,
      totalSessions: plan.sessions.length,
    };
    const existing = loadBestPlan();
    if (!existing || days < existing.daysToFinish) {
      persistBestPlan(record);
      setBestPlan(record);
    }
    // The latest run is always the most recent completion.
    persistLatestPlan(record);
    setLatestPlan(record);
    // Reset all sessions and start fresh from today
    const sessions = plan.sessions.map((s) => ({
      ...s,
      done: false,
      doneDate: undefined,
    }));
    const updated = { ...plan, sessions, createdAt: new Date().toISOString() };
    savePlan(updated);
    savePlanAsync(updated).catch(() => {});
    setPlan(updated);
    // Wipe the saved read-pages cache so every progress bar resets to 0%.
    clearHifzReadingSession();
    clearHifzReadingSessionAsync().catch(() => {});
    setReadPages([]);
  }, [plan, chapters]);

  const handleEdit = useCallback(() => {
    setView("setup");
  }, []);

  const handleOpenPage = useCallback(
    (page: number, session?: PlanSession) => {
      if (session && plan) {
        // Build a contiguous reading window: from this session through all immediately
        // following sessions whose pages are contiguous (gap === 1 page or less).
        const allSessions = plan.sessions;
        const startIdx = allSessions.findIndex((s) => s.id === session.id);
        const ranges: PageRange[] = [];
        const sessionIds: string[] = [];
        let expectedNext = session.fromPage;
        for (let i = startIdx; i < allSessions.length; i++) {
          const s = allSessions[i];
          if (s.fromPage > expectedNext + 1) break;
          ranges.push({ from: s.fromPage, to: s.toPage });
          sessionIds.push(s.id);
          expectedNext = s.toPage + 1;
        }
        // Preserve previously-read pages so already-read sessions keep their
        // progress bar filled; only the tracked window (ranges/sessionIds) is
        // swapped to the session being opened now.
        const prev = loadHifzReadingSession();
        const carriedReadPages = prev?.readPages ?? [];
        persistHifzReadingSession({ ranges, readPages: carriedReadPages, sessionIds });
        setReadPages(carriedReadPages);
      }
      // Prefer the session's exact start verse (rub'/hizb boundaries fall
      // mid-page); otherwise open at the first verse of the page.
      const startVerse =
        session?.startVerse && session.fromPage === page
          ? session.startVerse
          : getPageStart(page);
      const vParam = startVerse ? `&v=${startVerse.sura}:${startVerse.aya}` : "";
      // Open the reader as a fresh root: it's the main "Quran" tab page and must
      // never go back (no swipe, no hardware back to Hifz). replace swaps the
      // current entry instead of stacking, so there's nothing to go back to.
      history.replace(`/viewer?page=${page}${vParam}`);
    },
    [history, plan],
  );

  // Open the quiz list pre-loaded with this session's page range so the user can
  // quiz themselves on what they just revised. Use replace so the quiz list
  // becomes a fresh root (same as opening it from the Quiz tab) — this prevents
  // the back stack from looping back through Hifz.
  const handleQuizFromSession = useCallback(
    (session: PlanSession) => {
      history.replace(`/quiz-list?fromPage=${session.fromPage}&toPage=${session.toPage}`);
    },
    [history],
  );

  const h = t.hifz;
  const isRTL = lang === "ar";

  // Back: sessions → plan, setup-editing → plan, otherwise → app back
  const handleHeaderBack = () => {
    if (view === "sessions") { setView("plan"); return; }
    // Editing is reached from the sessions view, so back returns there.
    if (view === "setup" && plan !== null) { setView("sessions"); return; }
    history.replace("/");
  };

  // The sub-views are local state, not routes, so the system Back button can't
  // reach them via history. Registering them as overlays puts them on the same
  // back ladder: setup → sessions → plan. First-run setup has no back target.
  useEffect(() => {
    if (view === "sessions") return registerOverlay(() => setView("plan"));
    if (view === "setup" && plan !== null) {
      return registerOverlay(() => setView("sessions"));
    }
  }, [view, plan]);

  // The header is now a back-only strip on sub-views; the plan dashboard
  // renders without it, so there is no right slot to fill.
  const headerLeft = (
    <button
      className="hifz-back-btn"
      onClick={handleHeaderBack}
      aria-label={isRTL ? "رجوع" : "Back"}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {isRTL ? <path d="M5 12h14M13 5l7 7-7 7" /> : <path d="M19 12H5M12 5l-7 7 7 7" />}
      </svg>
    </button>
  );

  // The header only exists to get back out of a sub-view. The plan dashboard is
  // the page's root — it has nowhere to go back to and its actions now live in
  // the sessions view, so it renders with no top bar and reclaims the height.
  // First-run setup likewise has no back target.
  const showHeader = view !== "plan" && !(view === "setup" && plan === null);

  return (
    <IonPage>
      <IonContent fullscreen scrollY={false}>
        <div className="hifz-page">
          {/* ── Shared page header — buttons only ── */}
          {showHeader && (
            <div className="hifz-page-header">
              {headerLeft}
              <h1 className="hifz-page-header-title">
                {view === "sessions" ? h.viewAllSessions : h.setupTitle}
              </h1>
              {/* Balances the back button so the title stays centred. */}
              <div className="hifz-page-header-spacer" aria-hidden="true" />
            </div>
          )}

          {view === "setup" && (
            <SetupView
              memorized={memorized}
              goal={goal}
              onUpdateMemorized={setMemorized}
              onUpdateGoal={setGoal}
              onGenerate={handleGenerate}
              onOpenAddSheet={() => setShowAddSheet(true)}
              lang={lang as "ar" | "en"}
              t={t}
              chapters={chapters}
              isEditing={plan !== null}
            />
          )}
          {view === "plan" && plan && (
            <DashboardView
              plan={plan}
              chapters={chapters}
              onToggleSession={handleToggleSession}
              onReset={handleReset}
              onEdit={handleEdit}
              onOpenPage={handleOpenPage}
              onQuiz={handleQuizFromSession}
              onToggleSurah={handleToggleSurah}
              onStartNewRound={handleStartNewRound}
              onViewAllSessions={() => setView("sessions")}
              bestPlan={bestPlan}
              latestPlan={latestPlan}
              lang={lang as "ar" | "en"}
              t={t}
              readPages={readPages}
            />
          )}
          {view === "sessions" && plan && (
            <HifzSessionsView
              plan={plan}
              chapters={chapters}
              onToggleSession={handleToggleSession}
              onBack={() => setView("plan")}
              onOpenPage={handleOpenPage}
              onQuiz={handleQuizFromSession}
              onToggleSurah={handleToggleSurah}
              onEdit={handleEdit}
              onRequestReset={() => setShowResetConfirm(true)}
              onRequestDelete={() => setShowDeleteConfirm(true)}
              lang={lang as "ar" | "en"}
              t={t}
              readPages={readPages}
            />
          )}

          {/* ── Reset-plan confirmation dialog — page level so it works from
                 the sessions view, which is where the action now lives ── */}
          {showResetConfirm && (
            <div className="hifz-confirm-backdrop" onClick={() => setShowResetConfirm(false)}>
              <div className="hifz-confirm-dialog" onClick={(e) => e.stopPropagation()}>
                <p className="hifz-confirm-title">{t.hifz.resetConfirmTitle}</p>
                <p className="hifz-confirm-body">{t.hifz.resetConfirmBody}</p>
                <div className="hifz-confirm-actions">
                  <button className="hifz-confirm-cancel" onClick={() => setShowResetConfirm(false)}>
                    {t.hifz.resetConfirmNo}
                  </button>
                  <button
                    className="hifz-confirm-yes"
                    onClick={() => { setShowResetConfirm(false); handleReset(); }}
                  >
                    {t.hifz.resetConfirmYes}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ── Delete-plan confirmation dialog ── */}
          {showDeleteConfirm && (
            <div className="hifz-confirm-backdrop" onClick={() => setShowDeleteConfirm(false)}>
              <div className="hifz-confirm-dialog" onClick={(e) => e.stopPropagation()}>
                <p className="hifz-confirm-title">{t.hifz.deleteConfirmTitle}</p>
                <p className="hifz-confirm-body">{t.hifz.deleteConfirmBody}</p>
                <div className="hifz-confirm-actions">
                  <button className="hifz-confirm-cancel" onClick={() => setShowDeleteConfirm(false)}>
                    {t.hifz.deleteConfirmNo}
                  </button>
                  <button
                    className="hifz-confirm-yes"
                    onClick={() => { setShowDeleteConfirm(false); handleDeletePlan(); }}
                  >
                    {t.hifz.deleteConfirmYes}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </IonContent>
      {showAddSheet && (
        <AddMemorizedSheet
          onAddMany={(units) => setMemorized((prev) => addMemorized(prev, units, surahBounds))}
          onClose={() => setShowAddSheet(false)}
          memorized={memorized}
          lang={lang as "ar" | "en"}
          t={t}
          night={isNight}
        />
      )}
      <BottomNavBar active="hifz" fixed />
    </IonPage>
  );
};

export default Hifz;
