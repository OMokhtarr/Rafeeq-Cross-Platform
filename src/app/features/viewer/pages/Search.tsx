/**
 * SEARCH
 *
 * Dedicated search entry screen, opened from the PageViewer toolbar's
 * search icon. Mirrors the reference design:
 *   - Header with back button + "Search" title
 *   - "Recent Searches" list (each row: query, result count, chevron)
 *   - Pinned search input at the bottom with a placeholder hint
 *   - In the phone apps, a mic in the input: recite part of a verse to find it
 *
 * Submitting (Enter or tapping a recent row) navigates to /search/results
 * with the query as a `q` param. Recent searches persist in localStorage
 * and are stored together with their last-known result count.
 */

import React, { useEffect, useRef, useState } from "react";
import { IonPage, IonContent, useIonViewWillLeave } from "@ionic/react";
import { useHistory } from "react-router-dom";
import { useLang } from "../../../core/context/LanguageContext";
import { usePlayback } from "../../../core/context/PlaybackContext";
import { toHindiNumbers } from "../../../core/utils/arabic.util";
import {
  searchQuran,
  type SearchResult,
} from "../../../core/services/data/quran.service";
import {
  getSurahNameArabic,
  getSurahNameEnglish,
} from "../../../core/services/data/metadata.service";
import BottomNavBar from "../../../shared/components/bottom-nav/BottomNavBar";
import { usePageTour } from "../../onboarding/usePageTour";
import { tourAttr } from "../../onboarding/tourCatalog";
import { MicIcon } from "../voice-search/MicIcon";
import VoiceSearchPanel from "../voice-search/VoiceSearchPanel";
import {
  useVoiceSearch,
  voiceSearchSupported,
} from "../voice-search/useVoiceSearch";
import "./Search.css";

/** Debounce window for live search-as-you-type (ms). */
const LIVE_SEARCH_DEBOUNCE = 300;

const RECENTS_KEY = "rafiq_search_recents_v1";
const RECENTS_MAX = 12;

export interface RecentSearch {
  query: string;
  count: number;
  /** epoch ms — used to surface most-recent first. */
  ts: number;
}

export function readRecents(): RecentSearch[] {
  try {
    const raw = localStorage.getItem(RECENTS_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter(
      (r) =>
        r &&
        typeof r.query === "string" &&
        typeof r.count === "number" &&
        typeof r.ts === "number",
    );
  } catch {
    return [];
  }
}

export function writeRecents(list: RecentSearch[]): void {
  try {
    localStorage.setItem(
      RECENTS_KEY,
      JSON.stringify(list.slice(0, RECENTS_MAX)),
    );
  } catch {}
}

/** Insert/refresh a recent. Most recent first; dedupe by trimmed query. */
export function pushRecent(query: string, count: number): RecentSearch[] {
  const trimmed = query.trim();
  if (!trimmed) return readRecents();
  const existing = readRecents().filter((r) => r.query !== trimmed);
  const next: RecentSearch[] = [
    { query: trimmed, count, ts: Date.now() },
    ...existing,
  ].slice(0, RECENTS_MAX);
  writeRecents(next);
  return next;
}

const Search: React.FC = () => {
  usePageTour(["search", "search.voice"]);
  const history = useHistory();
  const { t, lang, isRTL } = useLang();
  const [recents, setRecents] = useState<RecentSearch[]>([]);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const playback = usePlayback();
  const voice = useVoiceSearch();
  const voiceState = voice.state;
  const micOn =
    voiceState.status === "starting" || voiceState.status === "listening";

  // Ionic keeps this page mounted under the ones opened from it.
  useIonViewWillLeave(voice.leave);

  const startVoice = () => {
    // The mic would hear the recitation being played.
    if (playback.state.isPlaying) playback.pause();
    inputRef.current?.blur();
    setQuery("");
    void voice.start();
  };

  // No `visualViewport` sizing here on purpose. The Android window defaults to
  // adjustResize (no explicit windowSoftInputMode, and @capacitor/keyboard is
  // not installed), so the WebView itself shrinks when the keyboard opens and
  // ion-content follows. Pinning an extra pixel height on .search-page fought
  // that correct layout and was what clipped the input behind the nav bar.

  // Live search state — populated as the user types.
  const [liveResults, setLiveResults] = useState<SearchResult[]>([]);
  const [liveLoading, setLiveLoading] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  useEffect(() => {
    setRecents(readRecents());
  }, []);

  // Live search-as-you-type. Debounced 300 ms so the API isn't hit on
  // every keystroke; cancellation flag guards against out-of-order
  // responses if the user keeps typing while a request is in flight.
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setLiveResults([]);
      setLiveError(null);
      setLiveLoading(false);
      return;
    }

    let cancelled = false;
    setLiveLoading(true);
    setLiveError(null);

    const handle = setTimeout(() => {
      searchQuran(trimmed)
        .then((rows) => {
          if (cancelled) return;
          setLiveResults(rows);
          setLiveLoading(false);
        })
        .catch((err) => {
          console.error("[Search] live search failed", err);
          if (cancelled) return;
          setLiveResults([]);
          setLiveError(t.mushaf.searchError);
          setLiveLoading(false);
        });
    }, LIVE_SEARCH_DEBOUNCE);

    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [query, t.mushaf.searchError]);

  // Hand off to the full results page (also persists the recent entry).
  const submit = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    pushRecent(trimmed, liveResults.length);
    history.push(`/search/results?q=${encodeURIComponent(trimmed)}`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submit(query);
  };

  const handleRecentTap = (q: string) => submit(q);

  // Tapping an inline live-result opens the full results page focused on that
  // verse, rather than jumping straight into the mushaf. That page is where
  // "continue reading" lives, so the reader reaches the viewer deliberately —
  // and backing out of it returns here, to the search they came from.
  const handleResultTap = (r: SearchResult) => {
    pushRecent(query, liveResults.length);
    history.push(
      `/search/results?q=${encodeURIComponent(query.trim())}&focus=${encodeURIComponent(r.verseKey)}`,
    );
  };

  const handleVoiceResultTap = (r: SearchResult) => {
    pushRecent(r.verseKey, 1);
    history.push(`/search/results?q=${encodeURIComponent(r.verseKey)}`);
  };

  const clearAll = () => {
    writeRecents([]);
    setRecents([]);
  };

  const fmt = (n: number) => (lang === "ar" ? toHindiNumbers(n) : String(n));
  const resultsLabel = (count: number) =>
    lang === "ar"
      ? count === 1
        ? "نتيجة واحدة"
        : `${fmt(count)} نتائج`
      : count === 1
      ? "1 result"
      : `${fmt(count)} results`;

  const renderResultRow = (
    r: SearchResult,
    key: string,
    onTap: (r: SearchResult) => void,
  ) => (
    <li key={key} className="recent-row live-result-row" onClick={() => onTap(r)}>
      <span className="result-row-badge">{r.verseKey}</span>
      <span className="recent-text">
        <span className="recent-query">
          {getSurahNameEnglish(r.sura)}{" "}
          <span className="result-row-arabic-name" dir="rtl">
            ({getSurahNameArabic(r.sura)})
          </span>
        </span>
        <span className="recent-count result-row-preview" dir="rtl">
          {r.text?.length > 70 ? r.text.substring(0, 70) + "…" : r.text}
        </span>
      </span>
      <span className="recent-chev" aria-hidden>
        {isRTL ? "‹" : "›"}
      </span>
    </li>
  );

  return (
    <IonPage>
      <IonContent fullscreen scrollY={false}>
        <div className="search-page" dir={isRTL ? "rtl" : "ltr"}>
          {/* ── Header ── */}
          <header className="search-page-header">
            <button
              type="button"
              className="search-back-btn"
              onClick={() => history.goBack()}
              aria-label={t.mushaf.backLabel}
            >
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                {/* `dir` does not mirror SVG path geometry, so the chevron is
                    flipped explicitly to point back toward the start of the
                    line in the current writing direction. */}
                {isRTL ? (
                  <polyline points="9 18 15 12 9 6" />
                ) : (
                  <polyline points="15 18 9 12 15 6" />
                )}
              </svg>
            </button>
            <h1 className="search-page-title">{t.mushaf.search}</h1>
            {recents.length > 0 && (
              <button
                type="button"
                className="search-clear-all"
                onClick={clearAll}
              >
                {lang === "ar" ? "مسح" : "Clear"}
              </button>
            )}
          </header>

          {/* ── Body ──
              While the user is typing we replace the recents list with
              live results (debounced). A voice search shows its panel, then
              the verse it found. Otherwise we fall back to the recents. */}
          {voiceState.status === "found" ? (
            <section className="recents-section live-results-section">
              <h2 className="recents-title" role="status">
                {t.voiceSearch.found}
              </h2>
              <ul className="recents-list">
                {renderResultRow(
                  voiceState.result,
                  voiceState.result.verseKey,
                  handleVoiceResultTap,
                )}
              </ul>
            </section>
          ) : voiceState.status !== "idle" ? (
            <VoiceSearchPanel
              state={voiceState}
              onStop={voice.stop}
              onRetry={startVoice}
            />
          ) : query.trim() ? (
            <section className="recents-section live-results-section">
              <h2 className="recents-title">
                {liveLoading
                  ? t.mushaf.searching
                  : liveError
                  ? liveError
                  : liveResults.length === 0
                  ? lang === "ar"
                    ? "لا توجد نتائج"
                    : "No results"
                  : resultsLabel(liveResults.length)}
              </h2>
              <ul className="recents-list">
                {liveResults.map((r, i) =>
                  renderResultRow(r, `${r.verseKey}-${i}`, handleResultTap),
                )}
              </ul>
            </section>
          ) : (
            <section className="recents-section">
              <h2 className="recents-title">
                {lang === "ar" ? "عمليات البحث الأخيرة" : "Recent Searches"}
              </h2>
              {recents.length === 0 ? (
                <p className="recents-empty">
                  {lang === "ar"
                    ? "ابدأ بالبحث لرؤية تاريخ بحثك هنا."
                    : "Start searching to see your history here."}
                </p>
              ) : (
                <ul className="recents-list" {...tourAttr("search.recents")}>
                  {recents.map((r) => (
                    <li
                      key={r.query}
                      className="recent-row"
                      onClick={() => handleRecentTap(r.query)}
                    >
                      <span className="recent-icon" aria-hidden>
                        <svg
                          viewBox="0 0 24 24"
                          width="18"
                          height="18"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <circle cx="11" cy="11" r="7" />
                          <line x1="21" y1="21" x2="16.65" y2="16.65" />
                        </svg>
                      </span>
                      <span className="recent-text">
                        <span className="recent-query" dir="auto">
                          {r.query}
                        </span>
                        <span className="recent-count">
                          {resultsLabel(r.count)}
                        </span>
                      </span>
                      <span className="recent-chev" aria-hidden>
                        {isRTL ? "‹" : "›"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* ── Bottom search input ── */}
          <form className="search-bottom-bar" onSubmit={handleSubmit} {...tourAttr("search.input")}>
            <span className="search-bottom-icon" aria-hidden>
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="7" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </span>
            <input
              ref={inputRef}
              type="text"
              className="search-bottom-input"
              /* `searchQuran` scans the Arabic text of the ayat, so the example
                 is a phrase from one. Surah names and page numbers are not
                 resolved, and the old placeholder wrongly suggested they were.
                 The example itself stays Arabic in both languages — it is the
                 text being searched, so translating it would be misleading. */
              placeholder={
                lang === "ar"
                  ? "مثال: وكان الله غفورا رحيما"
                  : "Example: وكان الله غفورا رحيما"
              }
              value={query}
              onChange={(e) => {
                if (voiceState.status !== "idle") voice.reset();
                setQuery(e.target.value);
              }}
              dir="auto"
              autoFocus
            />
            {voiceSearchSupported() && (
              <button
                type="button"
                {...tourAttr("search.voice.mic")}
                className={`search-bottom-mic${micOn ? " is-on" : ""}`}
                onClick={micOn ? voice.stop : startVoice}
                aria-label={micOn ? t.voiceSearch.stop : t.voiceSearch.button}
              >
                <MicIcon size={20} />
              </button>
            )}
          </form>
        </div>
      </IonContent>
      <BottomNavBar active="quran" fixed />
    </IonPage>
  );
};

export default Search;
