import React, { useState, useMemo } from "react";
import { IonPage, IonContent } from "@ionic/react";
import { useHistory, useLocation } from "react-router-dom";
import { Preferences } from "@capacitor/preferences";
import {
  getChapters,
  getSurahNameEnglish,
  getSurahStartPage,
  getSurahEndPage,
} from "../../../../../../core/services/data/metadata.service";
import { toHindiNumbers as toHindi } from "../../../../../../core/utils/arabic.util";
import { useLang } from "../../../../../../core/context/LanguageContext";
import BottomNavBar from "../../../../../../shared/components/bottom-nav/BottomNavBar";
import InlineSelect from "../../../../../../shared/components/inline-select/InlineSelect";
import type {
  MutashabihatConfig,
  QuizRange,
} from "../../../../../../shared/models/verse.model";
import { readQuizPrefill } from "../../../../quiz-prefill";
import AdvancedRangePicker, {
  type SaveIntent,
} from "../../../../components/advanced-range/AdvancedRangePicker";
import {
  savePreset,
  updatePreset,
} from "../../../../services/quiz-presets.service";
import {
  totalPageCount,
  rangeSurahs,
} from "../../../../services/quiz-ranges.service";
import { Segmented } from "../../../../../../shared/components/controls/Segmented";
import { usePageTour } from "../../../../../onboarding/usePageTour";
import { tourAttr } from "../../../../../onboarding/tourCatalog";
import { clearQuizSession } from "../../../../quiz-session";
import "./MutashabihatSetup.css";

const JUZS = Array.from({ length: 30 }, (_, i) => i + 1);

const MutashabihatSetup: React.FC = () => {
  usePageTour(["quizSetup", "quizSetup.crossSurah"]);
  const history = useHistory();
  const location = useLocation();
  const { t, isRTL } = useLang();
  const tq = t.quizSetup;

  // Pre-fill from a Hifz session range, if provided in the URL.
  const prefill = readQuizPrefill(location.search);

  const [scopeType, setScopeType] = useState<MutashabihatConfig["scopeType"]>(
    prefill ? "page" : "surah",
  );
  const [selectedSurahs, setSelectedSurahs] = useState<number[]>([]);
  const [pageFrom, setPageFrom] = useState(prefill?.fromPage ?? 1);
  const [pageTo, setPageTo] = useState(prefill?.toPage ?? 10);
  const [pageFilterSurah, setPageFilterSurah] = useState<number | null>(null);
  const [selectedJuzs, setSelectedJuzs] = useState<number[]>([]);
  const [questionCount, setQuestionCount] = useState(5);

  // Simple | Advanced. The visible tab is the source of truth for Start.
  const [tab, setTab] = useState<"simple" | "advanced">("simple");
  const [ranges, setRanges] = useState<QuizRange[]>([]);
  const [saveIntent, setSaveIntent] = useState<SaveIntent>({ mode: "none" });
  // Questions per page, or null for a plain total. Drives questionCount when set.
  const [perPage, setPerPage] = useState<number | null>(null);
  // All similar verses, or only those spanning different surahs. Offered once
  // the ranges reach two surahs; ignored (but kept) when they no longer do.
  const [matchMode, setMatchMode] = useState<"all" | "cross">("all");
  const multiSurah = useMemo(() => rangeSurahs(ranges).size >= 2, [ranges]);

  const allPageOptions = useMemo(
    () =>
      Array.from({ length: 604 }, (_, i) => ({
        value: String(i + 1),
        label: isRTL ? toHindi(i + 1) : String(i + 1),
      })),
    [isRTL],
  );

  const pageOptions = useMemo(() => {
    if (pageFilterSurah === null) return allPageOptions;
    const start = getSurahStartPage(pageFilterSurah);
    const end = getSurahEndPage(pageFilterSurah);
    return allPageOptions.filter((o) => {
      const n = Number(o.value);
      return n >= start && n <= end;
    });
  }, [allPageOptions, pageFilterSurah]);

  const countOptions = useMemo(
    () =>
      [25, 30, 35, 40, 45, 50].map((n) => ({
        value: String(n),
        label: isRTL ? toHindi(n) : String(n),
      })),
    [isRTL],
  );

  const surahNames = useMemo(() => {
    const chapters = getChapters();
    return [
      null,
      ...chapters.map((ch, i) => ({
        arabic: ch.name_arabic,
        english: getSurahNameEnglish(i + 1),
      })),
    ];
  }, []);

  const toggleSurah = (num: number) =>
    setSelectedSurahs((prev) =>
      prev.includes(num) ? prev.filter((s) => s !== num) : [...prev, num],
    );

  const toggleJuz = (j: number) =>
    setSelectedJuzs((prev) =>
      prev.includes(j) ? prev.filter((x) => x !== j) : [...prev, j],
    );

  const handlePageFilterSurahChange = (surahNum: number | null) => {
    setPageFilterSurah(surahNum);
    if (surahNum !== null) {
      const start = getSurahStartPage(surahNum);
      const end = getSurahEndPage(surahNum);
      setPageFrom(start);
      setPageTo(end);
    } else {
      setPageFrom(1);
      setPageTo(10);
    }
  };

  // In per-page mode the count is derived, so the footer's picker is hidden
  // and this is what Start uses.
  const effectiveQuestionCount =
    tab === "advanced" && perPage !== null
      ? Math.max(1, perPage * totalPageCount(ranges))
      : questionCount;

  const perPageDerived =
    tab === "advanced" && perPage !== null
      ? Math.max(1, perPage * totalPageCount(ranges))
      : null;

  const handleStart = async () => {
    const advanced = tab === "advanced";

    // The save checkbox is applied here, on Start — a set is only ever saved
    // alongside a quiz that actually begins.
    if (advanced && saveIntent.mode !== "none" && ranges.length > 0) {
      if (saveIntent.mode === "update") {
        await updatePreset(saveIntent.id, ranges);
      } else {
        await savePreset(ranges, saveIntent.name.trim() || tq.savedSets);
      }
    }

    const config: MutashabihatConfig = {
      mode: "mutashabihat",
      scopeType,
      selectedSurahs: !advanced && scopeType === "surah" ? selectedSurahs : [],
      pageFrom: !advanced && scopeType === "page" ? pageFrom : null,
      pageTo: !advanced && scopeType === "page" ? pageTo : null,
      selectedJuzs: !advanced && scopeType === "juz" ? selectedJuzs : [],
      questionCount: effectiveQuestionCount,
      ranges: advanced ? ranges : null,
      crossSurahOnly: advanced && multiSurah && matchMode === "cross",
    };

    await Preferences.set({
      key: "mutashabihatConfig",
      value: JSON.stringify(config),
    });

    // A new quiz replaces any quiz left in progress.
    clearQuizSession();
    history.replace("/mutashabihat-test");
  };

  const isReady = () => {
    if (tab === "advanced") return ranges.length > 0;
    if (scopeType === "surah") return selectedSurahs.length > 0;
    if (scopeType === "page") return pageTo >= pageFrom;
    if (scopeType === "juz") return selectedJuzs.length > 0;
    return false;
  };

  const scrollZoneLabel = () => {
    if (scopeType === "surah") {
      return (
        <>
          {tq.selectSurahs}
          {selectedSurahs.length > 0 && (
            <span className="ms-count-badge">
              {toHindi(selectedSurahs.length)} {tq.pickedSurahs}
            </span>
          )}
        </>
      );
    }
    if (scopeType === "page") return tq.pageRange;
    if (scopeType === "juz") {
      return (
        <>
          {tq.selectJuzs}
          {selectedJuzs.length > 0 && (
            <span className="ms-count-badge">
              {toHindi(selectedJuzs.length)} {tq.pickedJuzs}
            </span>
          )}
        </>
      );
    }
    return null;
  };

  return (
    <IonPage>
      <IonContent class="ms-setup-content">
        <div className="ms-setup-page-wrapper">
          {/* ── Header ── */}
          <div className="ms-setup-header">
            <button
              className="ms-setup-back-btn"
              onClick={() => history.goBack()}
              aria-label={tq.backToList}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {isRTL
                  ? <path d="M5 12h14M12 5l7 7-7 7" />
                  : <path d="M19 12H5M12 19l-7-7 7-7" />}
              </svg>
            </button>
            <div className="ms-setup-header-text">
              <h1 className="ms-setup-title">{tq.mutashabihatTitle}</h1>
            </div>
            <div style={{ width: 44 }} />
          </div>

          {/* ── Body ── */}
          <div className="ms-body" dir={isRTL ? "rtl" : "ltr"}>
            {/* Simple | Advanced — the visible tab is the source of truth */}
            <div className="ms-tab-row" {...tourAttr("quizSetup.mode", "quizSetup.crossSurah.tab")}>
              {[
                { key: "simple" as const, label: tq.tabSimple },
                { key: "advanced" as const, label: tq.tabAdvanced },
              ].map((opt) => (
                <button
                  key={opt.key}
                  className={`ms-tab-btn${tab === opt.key ? " active" : ""}`}
                  onClick={() => setTab(opt.key)}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {tab === "advanced" ? (
              <>
                <div className="ms-scroll-zone">
                  <AdvancedRangePicker
                    ranges={ranges}
                    onRangesChange={setRanges}
                    saveIntent={saveIntent}
                    onSaveIntentChange={setSaveIntent}
                    perPage={perPage}
                    onPerPageChange={setPerPage}
                  />
                </div>
                {multiSurah && (
                  <div className="ms-match-mode">
                    <div className="ms-label">{tq.matchModeLabel}</div>
                    <Segmented<"all" | "cross">
                      label={tq.matchModeLabel}
                      options={[
                        { value: "all", label: tq.matchAll },
                        { value: "cross", label: tq.matchCrossSurah },
                      ]}
                      value={matchMode}
                      onChange={setMatchMode}
                    />
                  </div>
                )}
              </>
            ) : (
              <>
              {/* Scope selector */}
              <div className="ms-scope-section" {...tourAttr("quizSetup.scope")}>
                <div className="ms-label">{tq.scope}</div>
                <div className="ms-type-row">
                  {[
                    { key: "surah" as const, label: tq.scopeSurah },
                    { key: "page" as const, label: tq.scopePages },
                    { key: "juz" as const, label: tq.scopeJuz },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      className={`ms-type-btn ${scopeType === opt.key ? "active" : ""}`}
                      onClick={() => setScopeType(opt.key)}
                    >
                      <span className="ms-type-ar">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Scrollable selection zone */}
              <div className="ms-scroll-zone">
                <div className="ms-scroll-zone-label">{scrollZoneLabel()}</div>

                {/* Page pickers — always visible above the surah scroll list */}
                {scopeType === "page" && (
                  <div className="ms-page-picker-bar">
                    <div className="ms-page-row">
                      <div className="ms-page-input">
                        <span>{tq.from}</span>
                        <InlineSelect
                          value={String(pageFrom)}
                          options={pageOptions}
                          onChange={(v) => {
                            const n = Number(v);
                            setPageFrom(n);
                            if (n > pageTo) setPageTo(n);
                          }}
                          fullWidth
                        />
                      </div>
                      <div className="ms-page-input">
                        <span>{tq.to}</span>
                        <InlineSelect
                          value={String(pageTo)}
                          options={pageOptions.filter((o) => Number(o.value) >= pageFrom)}
                          onChange={(v) => setPageTo(Number(v))}
                          fullWidth
                        />
                      </div>
                    </div>
                    <p className="ms-range-info">
                      {tq.pageCount}: {isRTL ? toHindi(pageTo - pageFrom + 1) : String(pageTo - pageFrom + 1)}
                    </p>
                  </div>
                )}

                <div className="ms-scroll-inner">

                  {/* Surah multi-select grid */}
                  {scopeType === "surah" && (
                    <>
                      <div className="ms-surah-grid">
                        {surahNames.slice(1, 115).map((entry, i) => {
                          const num = i + 1;
                          return (
                            <button
                              key={num}
                              className={`ms-surah-chip ${selectedSurahs.includes(num) ? "active" : ""}`}
                              onClick={() => toggleSurah(num)}
                            >
                              <span className="ms-chip-text">
                                {isRTL ? (
                                  <>
                                    <span className="ms-chip-name" lang="ar" dir="rtl">{entry!.arabic}</span>
                                    <span className="ms-chip-en">{entry!.english}</span>
                                  </>
                                ) : (
                                  <>
                                    <span className="ms-chip-en">{entry!.english}</span>
                                    <span className="ms-chip-name" lang="ar" dir="rtl">{entry!.arabic}</span>
                                  </>
                                )}
                              </span>
                              <span className="ms-chip-num">{isRTL ? toHindi(num) : String(num)}</span>
                            </button>
                          );
                        })}
                      </div>
                      {selectedSurahs.length === 0 && (
                        <p className="ms-hint-text">{tq.hintOneSurahMin}</p>
                      )}
                    </>
                  )}

                  {/* Page range — surah filter only; pickers are above */}
                  {scopeType === "page" && (
                    <>
                      <div className="ms-surah-filter-row">
                        <button
                          className={`ms-filter-all-btn${pageFilterSurah === null ? " active" : ""}`}
                          onClick={() => handlePageFilterSurahChange(null)}
                        >
                          {tq.allPages}
                        </button>
                      </div>
                      <div className="ms-surah-grid ms-surah-grid-compact">
                        {surahNames.slice(1, 115).map((entry, i) => {
                          const num = i + 1;
                          return (
                            <button
                              key={num}
                              className={`ms-surah-chip${pageFilterSurah === num ? " active" : ""}`}
                              onClick={() => handlePageFilterSurahChange(num)}
                            >
                              <span className="ms-chip-text">
                                {isRTL ? (
                                  <>
                                    <span className="ms-chip-name" lang="ar" dir="rtl">{entry!.arabic}</span>
                                    <span className="ms-chip-en">{entry!.english}</span>
                                  </>
                                ) : (
                                  <>
                                    <span className="ms-chip-en">{entry!.english}</span>
                                    <span className="ms-chip-name" lang="ar" dir="rtl">{entry!.arabic}</span>
                                  </>
                                )}
                              </span>
                              <span className="ms-chip-num">{isRTL ? toHindi(num) : String(num)}</span>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}

                  {/* Juz grid */}
                  {scopeType === "juz" && (
                    <div className="ms-juz-grid">
                      {JUZS.map((j) => (
                        <button
                          key={j}
                          className={`ms-juz-chip ${selectedJuzs.includes(j) ? "active" : ""}`}
                          onClick={() => toggleJuz(j)}
                        >
                          <span className="ms-juz-label">{tq.juzWord}</span>
                          <span className="ms-juz-num">{toHindi(j)}</span>
                        </button>
                      ))}
                    </div>
                  )}

                </div>
              </div>
              </>
            )}
          </div>

          {/* ── Footer: always visible ── */}
          <div className="ms-footer">
            {perPageDerived === null ? (
              <>
              <div className="ms-footer-label">{tq.questionCount}</div>
              <div className="ms-count-row" {...tourAttr("quizSetup.count")}>
                {[5, 10, 15, 20].map((n) => (
                  <button
                    key={n}
                    className={`ms-count-btn ${questionCount === n ? "active" : ""}`}
                    onClick={() => setQuestionCount(n)}
                  >
                    {isRTL ? toHindi(n) : String(n)}
                  </button>
                ))}
                <div className={`ms-count-select${[25, 30, 35, 40, 45, 50].includes(questionCount) ? " active" : ""}`}>
                  <InlineSelect
                    value={String([5, 10, 15, 20].includes(questionCount) ? 25 : questionCount)}
                    options={countOptions}
                    onChange={(v) => setQuestionCount(Number(v))}
                    fullWidth
                  />
                </div>
              </div>
              </>
            ) : (
              <div className="ms-footer-label">
                {tq.perPageTotal}: {isRTL ? toHindi(perPageDerived) : String(perPageDerived)}
              </div>
            )}
            <button
              {...tourAttr("quizSetup.start")}
              className="ms-start-btn"
              onClick={handleStart}
              disabled={!isReady()}
            >
              {tq.start}
            </button>
          </div>

        </div>
      </IonContent>
      <BottomNavBar active="quiz" fixed />
    </IonPage>
  );
};

export default MutashabihatSetup;
