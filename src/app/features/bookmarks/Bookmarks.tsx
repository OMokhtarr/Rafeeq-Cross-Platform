import React, { useCallback, useEffect, useState } from "react";
import { IonPage, IonContent, useIonViewWillEnter } from "@ionic/react";
import { useHistory } from "react-router-dom";
import { useLang } from "../../core/context/LanguageContext";
import { usePlayback } from "../../core/context/PlaybackContext";
import BottomNavBar from "../../shared/components/bottom-nav/BottomNavBar";
import {
  getLocalBookmarkedVerseKeys,
  removeLocalBookmark,
  getSavedPages,
  savePage,
  removeSavedPage,
  type SavedPage,
} from "../../core/services/storage/notes.service";
import {
  getRecitationHistory,
  deleteRecitationSession,
  type RecitationSession,
} from "../../core/services/storage/recitation-history.service";
import {
  getSurahNameArabic,
  getSurahNameEnglish,
  getSurahNameIn,
  getSuraForPage,
  estimatePageForVerse,
} from "../../core/services/data/metadata.service";
import { toHindiNumbers } from "../../core/utils/arabic.util";
import {
  fetchRecitations,
  type ApiRecitation,
} from "../../core/services/api/quran-api.client";
import { loadLastPage } from "../viewer/lastPage";
import { usePageTour } from "../onboarding/usePageTour";
import { tourAttr } from "../onboarding/tourCatalog";
import { useSyncRefresh } from "../../core/hooks/useSyncRefresh";
import "./Bookmarks.css";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatElapsed(seconds: number, lang: string): string {
  if (seconds < 60) {
    const s = Math.round(seconds);
    return lang === "ar" ? `${toHindiNumbers(s)} ث` : `${s}s`;
  }
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  if (lang === "ar") {
    return s > 0
      ? `${toHindiNumbers(m)} د ${toHindiNumbers(s)} ث`
      : `${toHindiNumbers(m)} دقيقة`;
  }
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

function formatRecordedAt(iso: string, lang: string): string {
  try {
    return new Date(iso).toLocaleString(lang === "ar" ? "ar-SA" : "en-GB", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function verseKeyToPageAndName(
  verseKey: string,
  lang: string,
): { sura: number; aya: number; surahName: string; page: number } {
  const [suraStr, ayaStr] = verseKey.split(":");
  const sura = parseInt(suraStr, 10) || 1;
  const aya = parseInt(ayaStr, 10) || 1;
  const surahName =
    lang === "ar" ? getSurahNameArabic(sura) : getSurahNameEnglish(sura);
  const page = estimatePageForVerse(sura, aya);
  return { sura, aya, surahName, page };
}

function reciterLabel(
  id: string,
  recitations: ApiRecitation[],
): string {
  const match = recitations.find((r) => String(r.id) === id);
  if (!match) return id;
  return match.translated_name?.name ?? match.reciter_name;
}

function formatRange(
  queue: { sura: number; aya: number }[] | undefined,
  lang: string,
): string | null {
  if (!queue || queue.length === 0) return null;
  const first = queue[0];
  const last = queue[queue.length - 1];
  const firstName =
    lang === "ar"
      ? getSurahNameArabic(first.sura)
      : getSurahNameEnglish(first.sura);
  const firstAya =
    lang === "ar" ? toHindiNumbers(first.aya) : String(first.aya);
  if (queue.length === 1) {
    return lang === "ar"
      ? `${firstName} • آية ${firstAya}`
      : `${firstName} • Verse ${firstAya}`;
  }
  const lastAya = lang === "ar" ? toHindiNumbers(last.aya) : String(last.aya);
  if (first.sura === last.sura) {
    return lang === "ar"
      ? `${firstName} • ${firstAya}–${lastAya}`
      : `${firstName} • ${firstAya}–${lastAya}`;
  }
  const lastName =
    lang === "ar"
      ? getSurahNameArabic(last.sura)
      : getSurahNameEnglish(last.sura);
  return lang === "ar"
    ? `${firstName} ${firstAya} ← ${lastName} ${lastAya}`
    : `${firstName} ${firstAya} → ${lastName} ${lastAya}`;
}

const RowChevron: React.FC<{ isRTL: boolean }> = ({ isRTL }) => (
  <svg
    className="bm-row-chevron"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={isRTL ? "M15 18l-6-6 6-6" : "M9 18l6-6-6-6"} />
  </svg>
);

const RemoveIcon: React.FC = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const RibbonIcon: React.FC<{ filled: boolean }> = ({ filled }) => (
  <svg
    viewBox="0 0 24 24"
    fill={filled ? "currentColor" : "none"}
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
  </svg>
);

// ─── Component ────────────────────────────────────────────────────────────────

const Bookmarks: React.FC = () => {
  usePageTour(["bookmarks", "bookmarks.pages"]);
  const history = useHistory();
  const { lang, isRTL } = useLang();
  const { resumeSession } = usePlayback();

  const [bookmarkedKeys, setBookmarkedKeys] = useState<string[]>([]);
  const [sessions, setSessions] = useState<RecitationSession[]>([]);
  const [savedPages, setSavedPages] = useState<SavedPage[]>(getSavedPages);
  // The page open in the mushaf: the one "Save page" saves.
  const [openPage, setOpenPage] = useState<number | null>(loadLastPage);
  const [activeTab, setActiveTab] = useState<"pages" | "verses" | "sessions">(
    () => (getSavedPages().length > 0 ? "pages" : "verses"),
  );
  const [recitations, setRecitations] = useState<ApiRecitation[]>([]);

  const reload = useCallback(() => {
    setBookmarkedKeys(getLocalBookmarkedVerseKeys().reverse());
    setSessions(getRecitationHistory());
    setSavedPages(getSavedPages());
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  useIonViewWillEnter(() => {
    setOpenPage(loadLastPage());
    reload();
  }, [reload]);

  useSyncRefresh(["bookmarks", "savedPages", "recitationHistory"], reload);

  useEffect(() => {
    fetchRecitations().then(setRecitations).catch(() => {});
  }, []);

  // ── Saved pages ──
  const pageNumber = (page: number) =>
    lang === "ar" ? toHindiNumbers(page) : String(page);
  const pageSurahName = (page: number) =>
    getSurahNameIn(getSuraForPage(page) ?? 1, lang);

  const handleSavePage = (page: number) => {
    savePage(page);
    reload();
    setActiveTab("pages");
  };

  const handleRemovePage = (page: number) => {
    removeSavedPage(page);
    reload();
  };

  // Replace, for the same reason as `goToVerse`.
  const goToPage = (page: number) => history.replace(`/viewer?page=${page}`);

  const openPageSaved =
    openPage !== null && savedPages.some((p) => p.page === openPage);

  // ── Bookmark removal ──
  const handleRemoveBookmark = useCallback(
    (verseKey: string) => {
      removeLocalBookmark(verseKey);
      reload();
    },
    [reload],
  );

  // ── Session removal ──
  const handleRemoveSession = useCallback(
    (id: string) => {
      deleteRecitationSession(id);
      reload();
    },
    [reload],
  );

  // ── Resume recitation session ──
  const handleResume = useCallback(
    async (session: RecitationSession) => {
      // Every branch below lands on the same verse — whether the session had a
      // queue to resume, resumed cleanly, or failed to resume. Replace rather
      // than push, for the same reason as `goToVerse`: this list is a way into
      // the mushaf, not a place to return to.
      const { page } = verseKeyToPageAndName(session.verseKey, lang);
      const dest = `/viewer?page=${page}&v=${encodeURIComponent(session.verseKey)}`;

      if (!session.queue || session.queue.length === 0) {
        history.replace(dest);
        return;
      }
      try {
        await resumeSession({
          queue: session.queue,
          verseKey: session.verseKey,
          elapsedSeconds: session.elapsedSeconds,
          reciter: session.reciter,
        });
      } catch {
        /* resuming playback failed — still open the verse it points at */
      }
      history.replace(dest);
    },
    [resumeSession, history, lang],
  );

  const goToVerse = (verseKey: string) => {
    const { page } = verseKeyToPageAndName(verseKey, lang);
    // Replace, don't push: this list is a way into the mushaf, not a place to
    // return to. /viewer is a root tab, so back from it exits rather than
    // popping — leaving this entry on the stack would only mean the first back
    // is swallowed restoring a screen the reader cannot get to.
    history.replace(`/viewer?page=${page}&v=${verseKey}`);
  };

  return (
    <IonPage>
      <IonContent>
        <div className="bm-page" dir={isRTL ? "rtl" : "ltr"}>
          {/* Header */}
          <header className="bm-header">
            <button
              className="bm-back"
              onClick={() =>
                history.length > 1
                  ? history.goBack()
                  : history.replace("/viewer")
              }
              aria-label={lang === "ar" ? "رجوع" : "Back"}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                {isRTL ? (
                  <path d="M5 12h14M13 5l7 7-7 7" />
                ) : (
                  <path d="M19 12H5M12 5l-7 7 7 7" />
                )}
              </svg>
            </button>

            <div className="bm-header-titles">
              <h1 className="bm-title">
                {lang === "ar" ? "المحفوظات" : "Bookmarks"}
              </h1>
              <p className="bm-subtitle">
                {lang === "ar"
                  ? "الصفحات والآيات المحفوظة وجلسات التلاوة"
                  : "Saved pages, verses & recitation sessions"}
              </p>
            </div>

            <div
              className="bm-back"
              aria-hidden
              style={{ visibility: "hidden" }}
            />
          </header>

          {openPage !== null && (
            <div className="bm-save" {...tourAttr("bookmarks.pages.save")}>
              <button
                type="button"
                className="rf-btn rf-btn--primary rf-btn--block bm-save-btn"
                disabled={openPageSaved}
                onClick={() => handleSavePage(openPage)}
              >
                <RibbonIcon filled={openPageSaved} />
                <span>
                  {openPageSaved
                    ? lang === "ar"
                      ? `الصفحة ${pageNumber(openPage)} محفوظة`
                      : `Page ${pageNumber(openPage)} saved`
                    : lang === "ar"
                      ? `حفظ الصفحة ${pageNumber(openPage)} (${pageSurahName(openPage)})`
                      : `Save page ${pageNumber(openPage)} (${pageSurahName(openPage)})`}
                </span>
              </button>
            </div>
          )}

          {/* Tabs */}
          <div className="bm-tabs" role="tablist" {...tourAttr("bookmarks.tabs")}>
            <button
              role="tab"
              aria-selected={activeTab === "pages"}
              className={`bm-tab ${
                activeTab === "pages" ? "bm-tab--active" : ""
              }`}
              onClick={() => setActiveTab("pages")}
            >
              {lang === "ar" ? "الصفحات" : "Pages"}
              {savedPages.length > 0 && (
                <span className="bm-tab-count">{savedPages.length}</span>
              )}
            </button>
            <button
              role="tab"
              aria-selected={activeTab === "verses"}
              className={`bm-tab ${
                activeTab === "verses" ? "bm-tab--active" : ""
              }`}
              onClick={() => setActiveTab("verses")}
            >
              {lang === "ar" ? "الآيات" : "Verses"}
              {bookmarkedKeys.length > 0 && (
                <span className="bm-tab-count">{bookmarkedKeys.length}</span>
              )}
            </button>
            <button
              role="tab"
              aria-selected={activeTab === "sessions"}
              className={`bm-tab ${
                activeTab === "sessions" ? "bm-tab--active" : ""
              }`}
              onClick={() => setActiveTab("sessions")}
            >
              {lang === "ar" ? "الجلسات" : "Sessions"}
              {sessions.length > 0 && (
                <span className="bm-tab-count">{sessions.length}</span>
              )}
            </button>
          </div>

          <div className="bm-body">
            {/* Pages Tab */}
            {activeTab === "pages" && (
              <section className="bm-section">
                <div className="bm-section-header">
                  <span className="bm-section-icon">📖</span>
                  <h2 className="bm-section-title">
                    {lang === "ar" ? "الصفحات المحفوظة" : "Saved Pages"}
                  </h2>
                  <span className="bm-section-count">{savedPages.length}</span>
                </div>

                {savedPages.length === 0 ? (
                  <div className="bm-empty">
                    <span>📖</span>
                    <p>
                      {lang === "ar"
                        ? "لا توجد صفحات محفوظة بعد. احفظ الصفحة التي توقفت عندها من الزر في الأعلى."
                        : "No saved pages yet. Use the button above to save the page you stopped at."}
                    </p>
                  </div>
                ) : (
                  <ul className="bm-list">
                    {savedPages.map(({ page, savedAt }) => (
                      <li key={page} className="bm-row">
                        <button
                          className="bm-row-main"
                          onClick={() => goToPage(page)}
                        >
                          <div className="bm-row-icon bm-row-icon--verse">
                            <RibbonIcon filled />
                          </div>
                          <div className="bm-row-info">
                            <span className="bm-row-primary">
                              {lang === "ar"
                                ? `صفحة ${pageNumber(page)}`
                                : `Page ${pageNumber(page)}`}
                            </span>
                            <span className="bm-row-secondary">
                              {pageSurahName(page)}
                            </span>
                            <span className="bm-row-meta">
                              {formatRecordedAt(savedAt, lang)}
                            </span>
                          </div>
                          <RowChevron isRTL={isRTL} />
                        </button>
                        <button
                          className="bm-row-delete"
                          onClick={() => handleRemovePage(page)}
                          aria-label={
                            lang === "ar"
                              ? `حذف الصفحة ${pageNumber(page)}`
                              : `Remove page ${pageNumber(page)}`
                          }
                        >
                          <RemoveIcon />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* Verses Tab */}
            {activeTab === "verses" && (
              <section className="bm-section">
                <div className="bm-section-header">
                  <span className="bm-section-icon">🔖</span>
                  <h2 className="bm-section-title">
                    {lang === "ar" ? "الآيات المحفوظة" : "Saved Verses"}
                  </h2>
                  <span className="bm-section-count">
                    {bookmarkedKeys.length}
                  </span>
                </div>

                {bookmarkedKeys.length === 0 ? (
                  <div className="bm-empty">
                    <span>📖</span>
                    <p>
                      {lang === "ar"
                        ? "لا توجد آيات محفوظة بعد — اضغط على أيقونة الإشارة المرجعية في قارئ المصحف"
                        : "No saved verses yet — tap the bookmark icon in the Quran viewer"}
                    </p>
                  </div>
                ) : (
                  <ul className="bm-list">
                    {bookmarkedKeys.map((vk) => {
                      const { sura, aya, surahName, page } =
                        verseKeyToPageAndName(vk, lang);
                      return (
                        <li key={vk} className="bm-row">
                          <button
                            className="bm-row-main"
                            onClick={() => goToVerse(vk)}
                          >
                            <div className="bm-row-icon bm-row-icon--verse">
                              <svg
                                viewBox="0 0 24 24"
                                fill="currentColor"
                                stroke="none"
                              >
                                <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
                              </svg>
                            </div>
                            <div className="bm-row-info">
                              <span
                                className="bm-row-primary"
                                lang={lang === "ar" ? "ar" : undefined}
                              >
                                {surahName}
                              </span>
                              <span className="bm-row-secondary">
                                {lang === "ar"
                                  ? `آية ${toHindiNumbers(
                                      aya,
                                    )} • صفحة ${toHindiNumbers(page)}`
                                  : `Verse ${aya} • Page ${page}`}
                              </span>
                            </div>
                            <RowChevron isRTL={isRTL} />
                          </button>
                          <button
                            className="bm-row-delete"
                            onClick={() => handleRemoveBookmark(vk)}
                            aria-label={lang === "ar" ? "حذف" : "Remove"}
                          >
                            <RemoveIcon />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}

            {/* Sessions Tab */}
            {activeTab === "sessions" && (
              <section className="bm-section">
                <div className="bm-section-header">
                  <span className="bm-section-icon">🎙️</span>
                  <h2 className="bm-section-title">
                    {lang === "ar"
                      ? "آخر جلسات التلاوة"
                      : "Recent Recitation Sessions"}
                  </h2>
                  <span className="bm-section-count">{sessions.length}</span>
                </div>

                {sessions.length === 0 ? (
                  <div className="bm-empty">
                    <span>🎵</span>
                    <p>
                      {lang === "ar"
                        ? "لا توجد جلسات تلاوة بعد — ابدأ الاستماع من قارئ المصحف"
                        : "No recitation sessions yet — start listening from the Quran viewer"}
                    </p>
                  </div>
                ) : (
                  <ul className="bm-list">
                    {sessions.map((session) => {
                      const { sura, aya, surahName, page } =
                        verseKeyToPageAndName(session.verseKey, lang);
                      const range = formatRange(session.queue, lang);
                      return (
                        <li key={session.id} className="bm-row">
                          <button
                            className="bm-row-main"
                            onClick={() => handleResume(session)}
                          >
                            <div className="bm-row-icon bm-row-icon--session">
                              <svg
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <polygon
                                  points="5 3 19 12 5 21 5 3"
                                  fill="currentColor"
                                  stroke="none"
                                />
                              </svg>
                            </div>
                            <div className="bm-row-info">
                              <span
                                className="bm-row-primary"
                                lang={lang === "ar" ? "ar" : undefined}
                              >
                                {surahName}
                              </span>
                              <span className="bm-row-secondary">
                                {lang === "ar"
                                  ? `آية ${toHindiNumbers(
                                      aya,
                                    )} • ${formatElapsed(
                                      session.elapsedSeconds,
                                      lang,
                                    )}`
                                  : `Verse ${aya} • ${formatElapsed(
                                      session.elapsedSeconds,
                                      lang,
                                    )}`}
                              </span>
                              {range && (
                                <span
                                  className="bm-row-secondary"
                                  lang={lang === "ar" ? "ar" : undefined}
                                >
                                  {range}
                                </span>
                              )}
                              <span className="bm-row-meta">
                                {reciterLabel(session.reciter, recitations)}
                                {" · "}
                                {formatRecordedAt(session.recordedAt, lang)}
                              </span>
                            </div>
                            <RowChevron isRTL={isRTL} />
                          </button>
                          <button
                            className="bm-row-delete"
                            onClick={() => handleRemoveSession(session.id)}
                            aria-label={lang === "ar" ? "حذف" : "Remove"}
                          >
                            <RemoveIcon />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}
          </div>

        </div>
      </IonContent>
      <BottomNavBar active="quran" fixed />
    </IonPage>
  );
};

export default Bookmarks;
