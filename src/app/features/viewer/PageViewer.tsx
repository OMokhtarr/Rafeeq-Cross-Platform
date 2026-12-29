/**
 * PAGE VIEWER
 *
 * Renders the Madani Mushaf page-by-page. Verses are rendered glyph-by-glyph
 * by <MushafPage>; this component owns:
 *   - page navigation (arrows, surah picker, swipe)
 *   - the slide‑up playback sheet (instead of navigating away)
 *   - per‑verse recitation playback
 *   - the hamburger side drawer (surah list, search, settings, selection ops)
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { IonPage, IonContent, useIonToast, useIonViewWillEnter } from "@ionic/react";
import { useHistory, useLocation } from "react-router-dom";
import BottomNavBar from "../../shared/components/bottom-nav/BottomNavBar";
import LiveWords from "../../shared/components/live-words/LiveWords";
import MushafPage from "../../shared/components/mushaf-page/MushafPage";
import PageEdgeMark from "../../shared/components/mushaf-page/PageEdgeMark";
import { getPage, prefetchPage } from "../../core/services/data/quran.service";
import {
  getSuraForPage,
  getSurahNameArabic,
  getChapters,
  estimatePageForVerse,
  getSurahStartPage,
  getSurahNameEnglish,
  getPageStart,
} from "../../core/services/data/metadata.service";
import { toHindiNumbers } from "../../core/utils/arabic.util";
import { useLang } from "../../core/context/LanguageContext";
import { useVerseVisibility } from "../../core/context/VerseVisibilityContext";
import { usePlayback } from "../../core/context/PlaybackContext";
import { useAudioPlayer } from "../../core/hooks/useAudioPlayer";
import { useImmersiveMode } from "../../core/hooks/useImmersiveMode";
import { useViewerRotation } from "../../core/hooks/useViewerRotation";
import { usePageTour } from "../onboarding/usePageTour";
import { useActiveTour } from "../onboarding/TourProvider";
import { tourAttr } from "../onboarding/tourCatalog";
import { useWakeLock } from "../../core/hooks/useWakeLock";
import { useReciteMode } from "../../core/hooks/useReciteMode";
import { useFeedbackBeep } from "../../core/hooks/useFeedbackBeep";
import { useSheetDrag } from "../../core/hooks/useSheetDrag";
import { useHoldPress, HOLD_PRESS_MS } from "../../core/hooks/useHoldPress";
import { Haptics, ImpactStyle } from "@capacitor/haptics";
import { registerOverlay } from "../../core/utils/overlay-registry";
import VerseActionSheet from "../../shared/components/verse-action-sheet/VerseActionSheet";
import { isPageSaved } from "../../core/services/storage/notes.service";
import { markPageRead, isPageMarkedRead } from "../hifz/hifz.service";
import PlaybackSettings from "../playback/PlaybackSettings";
import type { Verse } from "../../shared/models/verse.model";
import { useReciteMicError } from "../../core/hooks/useReciteMicError";
import ReciteCountersPill from "./ReciteCountersPill";
import ReciteCard from "./recite/ReciteCard";
import ReciteReview from "./recite/ReciteReview";
import ReviewMushafPills from "./recite/ReviewMushafPills";
import SaveQuestion from "./recite/SaveQuestion";
import ViewerSavedButton from "./recite/ViewerSavedButton";
import WaitingPill from "./recite/WaitingPill";
import { useReciteReview } from "./recite/useReciteReview";
import { useReviewMushaf } from "./recite/useReviewMushaf";
import { useRecordingNote } from "./recite/useRecordingNote";
import { useSavedSession } from "./recite/useSavedSession";
import { buildReview, type ReviewItem } from "../../core/hooks/recite/shared/reciteReview";
import { useHearAyah } from "./useHearAyah";
import { recordingSupported } from "../../core/services/audio/recitations.service";
import { useViewerLink } from "./useViewerLink";
import { notePositionKeys } from "../../core/hooks/recite/shared/tajweedNotes";
import type { ReciteMistake } from "../../core/hooks/recite/shared/useLatestMistake";
import SurahCalligraphy, {
  useSurahNamesFontReady,
} from "../../shared/components/surah-calligraphy/SurahCalligraphy";
import "./PageViewer.css";
import { useSyncRefresh } from "../../core/hooks/useSyncRefresh";
import { loadLastPage, saveLastPage } from "./lastPage";

/**
 * Scrolls the page so the highlighted words are on screen, if the page scrolls
 * at all (landscape). The recite glow wins over the slip picked in a review,
 * that over the playback highlight, and that over a navigation flash, because
 * the newest glowing word is where the reader is right now.
 *
 * The container's top and bottom padding sit under the toolbar and the bottom
 * nav, so the readable window is the box minus that padding.
 */
function keepHighlightInView(container: HTMLElement): void {
  if (container.scrollHeight <= container.clientHeight + 1) return;
  const glowing = container.querySelectorAll(".mushaf-word--glowing");
  const word =
    glowing[glowing.length - 1] ??
    container.querySelector(".mushaf-word-outlined") ??
    container.querySelector(".mushaf-word-target, .mushaf-ayah-end-target") ??
    container.querySelector(".mushaf-word-flash");
  if (!word) return;

  const box = container.getBoundingClientRect();
  const style = getComputedStyle(container);
  const top = box.top + parseFloat(style.paddingTop);
  const bottom = box.bottom - parseFloat(style.paddingBottom);
  const r = word.getBoundingClientRect();
  if (r.top >= top && r.bottom <= bottom) return;
  container.scrollBy({
    top: (r.top + r.bottom) / 2 - (top + bottom) / 2,
    behavior: "smooth",
  });
}

// Time a page must stay visible before it counts as "read" for Hifz progress.
const HIFZ_READ_DWELL_MS = 30_000;

/** How long the play/recite button stays enlarged after switching. Matches the
 *  play-switched-ring animation in PageViewer.css. */
const MODE_SWITCH_SHOWN_MS = 900;

// ─── Settings helpers ─────────────────────────────────────────────────────────
const SETTINGS_KEY = "rafiq_settings_v1";

interface ReadSettings {
  reciter: string;
  soundEffects: boolean;
  tajweedNotes: boolean;
}

function readSettings(): ReadSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      return {
        reciter: s.reciter ?? "4",
        soundEffects: s.soundEffects ?? true,
        tajweedNotes: s.tajweedNotes ?? true,
      };
    }
  } catch {}
  return {
    reciter: "4",
    soundEffects: true,
    tajweedNotes: true,
  };
}

function formatTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

// ─── Component ────────────────────────────────────────────────────────────────

const PageViewer: React.FC = () => {
  const history = useHistory();
  const location = useLocation();
  const { t, lang, isRTL } = useLang();
  const [presentToast] = useIonToast();

  const { selected, hidden, hideMany, showVerse, showMany, showAll, hiddenCount } =
    useVerseVisibility();

  const initialPage = (() => {
    const params = new URLSearchParams(location.search);
    const raw = parseInt(params.get("page") || "", 10);
    if (Number.isFinite(raw) && raw >= 1) return raw;
    return loadLastPage() ?? 1;
  })();

  const [currentPage, setCurrentPage] = useState(initialPage);
  const [verses, setVerses] = useState<Verse[]>([]);
  const [loading, setLoading] = useState(true);

  // Activity tracking: record time spent on each page for streak purposes
  const pageEntryTime = useRef<number>(Date.now());
  const pageVersesRef = useRef<Verse[]>([]);

  // Hifz read tracking: mark pages read after 30 s if they belong to a plan session.
  const hifzTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hifzPageEntryRef = useRef<{ page: number; enteredAt: number } | null>(null);

  // The viewer page is cached in the Ionic navigation stack. Bump a tick on every
  // re-enter so the read-tracking effect below restarts its dwell timer for the
  // current page even when the landing page equals the one already shown.
  const [hifzEnterTick, setHifzEnterTick] = useState(0);
  useIonViewWillEnter(() => {
    hifzPageEntryRef.current = null;
    setHifzEnterTick((n) => n + 1);
  });

  // Shared playback queue
  const queue = usePlayback();

  // Long‑press / short‑tap on the play button
  const [reciteMode, setReciteMode] = useState(false);
  const [playbackSheetOpen, setPlaybackSheetOpen] = useState(false);
  const sheetOpenTimeRef = useRef<number>(0);
  const closePlaybackSheet = useCallback(() => setPlaybackSheetOpen(false), []);
  // 96px covers the handle strip plus PlaybackSettings' own .pb-header, so the
  // whole title bar is draggable.
  const playbackDrag = useSheetDrag({
    onDismiss: closePlaybackSheet,
    handleZone: 96,
  });

  // An edge swipe should close the sheet rather than count toward exiting.
  useEffect(() => {
    if (!playbackSheetOpen) return;
    return registerOverlay(closePlaybackSheet);
  }, [playbackSheetOpen, closePlaybackSheet]);

  const [settings, setSettings] = useState<ReadSettings>(readSettings);

  // Recite mode: STT + fuzzy verse matching, driven by long-pressing the play button.
  const recite = useReciteMode(
    useCallback(
      (fromPage: number) => {
        if (fromPage < totalPages) setCurrentPage((p) => p + 1);
      },
      [],
    ),
    useCallback((page: number) => {
      setCurrentPage(page);
    }, []),
    { tajweedNotes: settings.tajweedNotes },
  );

  const beep = useFeedbackBeep();

  // Hold: switch between play and recite mode.
  const [modeSwitches, setModeSwitches] = useState(0);
  const [showModeSwitch, setShowModeSwitch] = useState(false);
  const handlePlayHold = () => {
    Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
    const next = !reciteMode;
    if (next) {
      queue.stop();
      recite.arm(currentPage, verses);
    } else {
      recite.disarm();
    }
    setReciteMode(next);
    setModeSwitches((n) => n + 1);
    setShowModeSwitch(true);
  };

  // Keep the button enlarged on its new icon for a moment after a switch, so
  // the change is still visible once the finger moves away.
  useEffect(() => {
    if (modeSwitches === 0) return;
    const timer = setTimeout(() => setShowModeSwitch(false), MODE_SWITCH_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [modeSwitches]);

  // Surface mic permission / capture failures once, when they occur.
  useReciteMicError(
    recite.status === "mic-error" ? recite.micError : null,
    (message) => presentToast({ message, duration: 2500, position: "bottom" }),
  );

  // Chime when recite mode starts/stops listening (manual tap, silence
  // timeout, or failed identification) so the user hears the mic go on/off.
  const prevReciteStatusRef = useRef(recite.status);
  useEffect(() => {
    const prev = prevReciteStatusRef.current;
    prevReciteStatusRef.current = recite.status;
    const soundOn = readSettings().soundEffects;
    if (prev !== "recording" && recite.status === "recording") {
      if (soundOn) beep("start"); // "we started listening"
    } else if (prev === "recording" && recite.status !== "recording") {
      if (soundOn) beep("stop"); // "we stopped listening"
    }
  }, [recite.status, beep]);

  // Said once, before the first session that is recorded.
  const recordingNote = useRecordingNote();

  // Tap: open playback settings, or start/stop listening in recite mode.
  const handlePlayTap = () => {
    if (reciteMode) {
      if (recite.status === "recording") {
        recite.stopRecording();
      } else {
        recordingNote.before(recite.startRecording);
      }
    } else {
      sheetOpenTimeRef.current = Date.now();
      setPlaybackSheetOpen(true);
    }
  };

  const playPress = useHoldPress({ onTap: handlePlayTap, onHold: handlePlayHold });
  const playHoldClass = playPress.holding
    ? " play-button--holding"
    : showModeSwitch
      ? " play-button--switched"
      : "";

  // playbackVerse: static grey highlight tracking the currently playing verse
  const [playbackVerse, setPlaybackVerse] = useState<string | null>(null);
  // flashVerse: transient flash used for bookmark / URL navigation jumps
  const [flashVerse, setFlashVerse] = useState<string | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout>>();
  const flashAyah = useCallback((key: string) => {
    clearTimeout(flashTimer.current);
    setFlashVerse(key);
    flashTimer.current = setTimeout(() => setFlashVerse(null), 3000);
  }, []);
  useEffect(() => () => clearTimeout(flashTimer.current), []);
  const [greenVerse, setGreenVerse] = useState<string | null>(null);

  const lastPlaybackVerse = useRef<string | null>(null);

  // Keep playback highlight in sync with the active verse, auto-navigate page.
  useEffect(() => {
    const v = queue.state.currentVerse;
    if (!v || (!queue.state.isPlaying && !queue.state.isLoading)) {
      if (lastPlaybackVerse.current !== null) {
        setPlaybackVerse(null);
        lastPlaybackVerse.current = null;
      }
      return;
    }
    if (v === lastPlaybackVerse.current) return;
    lastPlaybackVerse.current = v;
    setPlaybackVerse(v);
    const [suraStr, ayaStr] = v.split(":");
    const targetPage = estimatePageForVerse(
      parseInt(suraStr, 10),
      parseInt(ayaStr, 10),
    );
    if (targetPage && targetPage !== currentPage) {
      setCurrentPage(targetPage);
    }
  }, [queue.state.currentVerse, queue.state.isPlaying, queue.state.isLoading]);

  // The review of a session that has ended opens by itself. Through a ref, as
  // hearing an ayah below depends on the review being open.
  const reviewItems = useMemo(
    () => buildReview(recite.marks, recite.notes),
    [recite.marks, recite.notes],
  );
  const hearAyahRef = useRef<Pick<ReturnType<typeof useHearAyah>, "hear" | "stop">>();
  const [heardAyah, setHeardAyah] = useState<string | null>(null);
  const reviewReciter = useMemo(
    () => ({
      hear: (sura: number, aya: number) => {
        setHeardAyah(`${sura}:${aya}`);
        void hearAyahRef.current?.hear(sura, aya);
      },
      stop: () => hearAyahRef.current?.stop(),
    }),
    [],
  );
  const onScreen = location.pathname === "/viewer";
  const savedSession = useSavedSession(new URLSearchParams(location.search).get("recitation"));
  const pageBeforeSavedRef = useRef<number | null>(null);
  const review = useReciteReview({
    finished: recite.finished,
    items: reviewItems,
    saved: savedSession,
    onScreen,
    reciter: reviewReciter,
    dismiss: recite.dismissFinished,
    // Forward to a new list, as going back would throw this page away and Recite
    // Mode with it. Back from that list must not open the session again, but
    // lead to the page the user was on.
    onSavedClosed: useCallback(() => {
      if (pageBeforeSavedRef.current) setCurrentPage(pageBeforeSavedRef.current);
      pageBeforeSavedRef.current = null;
      history.replace("/viewer");
      history.push("/saved-recitations");
    }, [history]),
  });
  const { close: closeReview, session: reviewSession } = review;
  // Hearing the ayah of a mistake, with the recite microphone off meanwhile.
  const { pauseListening, resumeListening } = recite;
  const resumeWithChime = useCallback(() => {
    if (readSettings().soundEffects) beep("start");
    resumeListening();
  }, [beep, resumeListening]);
  const hearAyah = useHearAyah({
    recording: recite.status === "recording",
    reviewing: review.open,
    reciter: settings.reciter,
    pauseListening,
    resumeListening: resumeWithChime,
    onError: () =>
      presentToast({ message: t.mushaf.audioError, duration: 2500, position: "bottom" }),
  });

  hearAyahRef.current = hearAyah;

  // The same review on the page itself. It follows whichever voice is heard.
  const reciterAyah = hearAyah.active ? heardAyah : null;
  const onMushaf = useReviewMushaf({
    session: reviewSession,
    open: review.open,
    onScreen,
    ayah: review.player.ayah ?? reciterAyah,
    verses,
    goTo: useCallback(({ sura, aya }) => {
      const page = estimatePageForVerse(sura, aya);
      if (page) setCurrentPage(page);
    }, []),
  });
  const showOnMushaf = (item?: ReviewItem) => {
    if (reviewSession?.saved) pageBeforeSavedRef.current ??= currentPage;
    immersive.showChrome();
    onMushaf.show(item);
  };
  const litVerse = onMushaf.shown ? (review.player.ayah ?? reciterAyah) : playbackVerse;

  // A saved session can be opened while the reciter is playing.
  const reviewSounds = review.open && (review.player.playing || hearAyah.active);
  useEffect(() => {
    if (reviewSounds && queue.state.isPlaying) queue.pause();
  }, [reviewSounds]);

  // While its ayah plays the pill stays on that mistake, with its Stop button,
  // even if the phrase settled by the pause cleared or replaced it.
  const [heardMistake, setHeardMistake] = useState<ReciteMistake | null>(null);
  const shownMistake = hearAyah.active ? heardMistake : recite.latestMistake;

  const audio = useAudioPlayer();
  const [sheetVerseKey, setSheetVerseKey] = useState<string | null>(null);

  // Reopen sheet when returning from TafsirSettings with a verse key in state
  useEffect(() => {
    const state = location.state as { openVerseKey?: string } | undefined;
    if (state?.openVerseKey) {
      setSheetVerseKey(state.openVerseKey);
      // Clear the state so a refresh doesn't re-trigger
      history.replace(location.pathname + location.search, {});
    }
  }, [location.state]);

  const immersive = useImmersiveMode();
  useWakeLock();
  useViewerRotation();

  // The viewer stays mounted under Bookmarks, where pages are saved and removed,
  // so the icon is read again on every return.
  const [pageSaved, setPageSaved] = useState(false);
  const refreshPageSaved = () => setPageSaved(isPageSaved(currentPage));
  useEffect(refreshPageSaved, [currentPage]);
  useIonViewWillEnter(refreshPageSaved, [currentPage]);
  useSyncRefresh(["savedPages"], refreshPageSaved);

  const contentRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const pendingGreenForPage = useRef<number | null>(null);

  // In landscape the page is wider than tall and scrolls (PageViewer.css).
  // A new page always starts from its first line.
  useEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [currentPage]);

  const totalPages = 604;

  useEffect(() => {
    const refresh = () => setSettings(readSettings());
    window.addEventListener("focus", refresh);
    window.addEventListener("rafiq-settings-changed", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("rafiq-settings-changed", refresh);
    };
  }, []);

  useViewerLink({ onPage: setCurrentPage, onVerse: flashAyah });

  // Load the current page: persist any reveal progress from the page we're
  // leaving, then fetch and install the new page's verses.
  // (Mushaf-kind → numeric mushaf id mapping lives in mushaf.config.ts and is
  // applied by quran.service when it calls the API.)
  useEffect(() => {
    // Persist reveal progress on the page we're leaving — otherwise the
    // reveal-next walk position (local state) is lost and the page would
    // look fully hidden again on return.
    if (revealedOnPageRef.current.length > 0) {
      showMany(revealedOnPageRef.current);
      revealedOnPageRef.current = [];
    }

    // Reset timer for the new page
    pageEntryTime.current = Date.now();
    pageVersesRef.current = [];

    saveLastPage(currentPage);
    let cancelled = false;
    setLoading(true);
    setVerses([]);
    getPage(currentPage).then((pageVerses) => {
      if (cancelled) return;
      if (!pageVerses.length) {
        setLoading(false);
        return;
      }
      pageVersesRef.current = pageVerses;
      setVerses(pageVerses);
      setLoading(false);
      if (reciteMode) recite.syncPage(currentPage, pageVerses);
      if (
        pendingGreenForPage.current === currentPage &&
        pageVerses.length > 0
      ) {
        const firstKey = `${pageVerses[0].sura}:${pageVerses[0].aya}`;
        if (hidden.has(firstKey)) showVerse(firstKey);
        setGreenVerse(firstKey);
        pendingGreenForPage.current = null;
      } else {
        setGreenVerse(null);
      }
      prefetchPage(currentPage - 1);
      prefetchPage(currentPage + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [currentPage]);

  // Hifz read tracking: after spending ≥30 s on a page, check whether that page
  // belongs to any session in the saved plan and, if so, mark it read. This is
  // independent of how the viewer was opened — staying on any plan page counts.
  // Also flushes on page-turn / unmount so leaving after ≥30 s still marks it.
  // Going over a recitation is not reading the page anew.
  const reviewing = review.open;
  useEffect(() => {
    if (reviewing) return;
    if (hifzTimerRef.current) {
      clearTimeout(hifzTimerRef.current);
      hifzTimerRef.current = null;
    }

    // Already counted — don't re-run the dwell timer or marking logic for it.
    if (isPageMarkedRead(currentPage)) {
      hifzPageEntryRef.current = null;
      return;
    }

    hifzPageEntryRef.current = { page: currentPage, enteredAt: Date.now() };

    hifzTimerRef.current = setTimeout(() => {
      markPageRead(currentPage).catch(() => {});
    }, HIFZ_READ_DWELL_MS);

    return () => {
      if (hifzTimerRef.current) {
        clearTimeout(hifzTimerRef.current);
        hifzTimerRef.current = null;
      }
      const entry = hifzPageEntryRef.current;
      if (entry && entry.page === currentPage) {
        const elapsed = Date.now() - entry.enteredAt;
        if (elapsed >= HIFZ_READ_DWELL_MS) {
          markPageRead(currentPage).catch(() => {});
        }
        hifzPageEntryRef.current = null;
      }
    };
  }, [currentPage, hifzEnterTick, reviewing]);

  useEffect(() => {
    if (sheetVerseKey) immersive.showChrome();
  }, [sheetVerseKey, immersive]);

  // Tracks whether the user has explicitly paused; reset only when playback fully stops
  const [userPaused, setUserPaused] = useState(false);
  useEffect(() => {
    if (!queue.state.currentVerse) setUserPaused(false);
  }, [queue.state.currentVerse]);

  // Show the now-playing toolbar only for GENUINELY active media: while playing/buffering, or
  // while the user has explicitly paused a live session. A bare non-null currentVerse is NOT
  // enough — it lingers after an Android Auto session ends (nothing playing, not connected),
  // which made the bar appear in the Quran viewer with no media and no notification card.
  const showPlaybackBar =
    queue.state.isPlaying ||
    queue.state.isLoading ||
    (queue.state.currentVerse !== null && userPaused);

  // Playback bar controls
  const handlePlayPause = useCallback(() => {
    if (queue.state.isPlaying) {
      setUserPaused(true);
      queue.pause();
    } else {
      setUserPaused(false);
      queue.resume().catch(() => {});
    }
  }, [queue]);
  const handleStop = useCallback(() => {
    queue.stop();
  }, [queue]);
  const handlePrev = useCallback(() => {
    queue.prev();
  }, [queue]);
  const handleNext = useCallback(() => {
    queue.next();
  }, [queue]);

  const goToPrevious = useCallback(() => {
    setCurrentPage((p) => (p > 1 ? p - 1 : p));
  }, []);
  const goToNext = useCallback(() => {
    setCurrentPage((p) => (p < totalPages ? p + 1 : p));
  }, [totalPages]);

  const getPageInfo = () => {
    if (currentPage < 1 || currentPage > totalPages) return null;
    const suraIndex = getSuraForPage(currentPage) ?? 1;
    return {
      sura: suraIndex,
      suraName: getSurahNameEnglish(suraIndex),
      suraNameAr: getSurahNameArabic(suraIndex),
      juz: Math.ceil((currentPage * 30) / 604),
      hizb: Math.ceil((currentPage * 60) / 604),
      rub: Math.ceil((currentPage * 240) / 604),
    };
  };

  const pageInfo = getPageInfo();
  const nameFontReady = useSurahNamesFontReady();
  // Show bismillah at top when this page starts a surah (header was on prev page,
  // bismillah stays here — matching the printed Mushaf layout).
  const isSurahStart =
    verses.length > 0 &&
    verses[0].aya === 1 &&
    verses[0].sura !== 9 &&
    currentPage !== 1;

  const handleVerseLongPress = useCallback((key: string) => {
    setSheetVerseKey(key);
  }, []);
  const closeSheet = useCallback(() => {
    setSheetVerseKey(null);
    audio.stop();
  }, [audio]);

  const pageVerseKeys = verses.map((v) => `${v.sura}:${v.aya}`);
  const anyPageHidden = pageVerseKeys.some((k) => hidden.has(k));
  const togglePageHidden = useCallback(() => {
    if (anyPageHidden || hiddenCount > 0) {
      showAll();
      return;
    }
    // Hide from the start of the current page through the end of the Quran,
    // leaving all previous pages visible. The start is the first verse the
    // page actually rendered, so the hidden range always matches the screen
    // even if the bundled page table drifts from the API's layout (it once
    // put page 596 at 92:15, leaving 92:10-14 at the top showing).
    const pageStart = verses[0] ?? getPageStart(currentPage);
    if (!pageStart) return;
    const keys: string[] = [];
    for (const ch of getChapters()) {
      if (ch.id < pageStart.sura) continue;
      const count: number = ch.verses_count ?? 0;
      const fromAya = ch.id === pageStart.sura ? pageStart.aya : 1;
      for (let a = fromAya; a <= count; a++) keys.push(`${ch.id}:${a}`);
    }
    if (keys.length > 0) hideMany(keys);
  }, [anyPageHidden, hiddenCount, hideMany, showAll, currentPage, verses]);

  // Index into hiddenOnPage: which hidden verse we're currently revealing word-by-word.
  // hintCount: how many words revealed in that verse.
  // revealedUpToIndex: the double-arrow has revealed all verses in hiddenOnPage up to (but not including) this index.
  const [hintVerseIndex, setHintVerseIndex] = useState(0);
  const [hintCount, setHintCount] = useState(0);
  const [revealedUpToIndex, setRevealedUpToIndex] = useState(0);
  // When true, the next reset (on page flip) should pre-reveal the first verse fully (double-arrow).
  const preRevealFirstRef = useRef(false);
  // When true, the next reset (on page flip) should start with word 1 revealed (single-arrow).
  const preRevealFirstWordRef = useRef(false);

  // Ordered list of hidden verse keys on this page (stable, derived from raw hidden set)
  const hiddenOnPage = React.useMemo(
    () => pageVerseKeys.filter((k) => hidden.has(k)),
    [pageVerseKeys.join(","), hidden],
  );

  // Mirrors the verses on the current page that the reveal-next controls have
  // walked past (but which are still technically in the persisted `hidden`
  // set — see hiddenForPage below). Read when navigating away so that
  // progress isn't lost: without this, returning to a page you'd partially
  // revealed would show it as fully hidden again, since the walk position
  // is local component state, not persisted.
  const revealedOnPageRef = useRef<string[]>([]);
  revealedOnPageRef.current = hiddenOnPage.slice(
    0,
    Math.max(hintVerseIndex, revealedUpToIndex),
  );

  const firstHiddenPageKey = hiddenOnPage[0] ?? null;

  // Reset all hint state when the first hidden verse changes (page nav, hide toggle).
  // If preRevealFirstRef is set (page flipped via double-arrow), pre-reveal the first verse.
  // Only consume the flag when firstHiddenPageKey is non-null (ignore the null→key transition).
  useEffect(() => {
    setHintVerseIndex(0);
    if (firstHiddenPageKey && preRevealFirstRef.current) {
      preRevealFirstRef.current = false;
      preRevealFirstWordRef.current = false;
      // Double-arrow page flip: skip past verse 1 (already revealed)
      setHintVerseIndex(1);
      setHintCount(0);
      setRevealedUpToIndex(1);
    } else if (firstHiddenPageKey && preRevealFirstWordRef.current) {
      preRevealFirstWordRef.current = false;
      // Single-arrow page flip: start at verse 0 with word 1 already visible
      setHintVerseIndex(0);
      setHintCount(1);
      setRevealedUpToIndex(0);
    } else {
      setHintCount(0);
      setRevealedUpToIndex(0);
    }
  }, [firstHiddenPageKey]);

  // The verse currently being revealed word-by-word
  const activeHintKey = hiddenOnPage[hintVerseIndex] ?? null;
  const activeHintVerse = React.useMemo(() => {
    if (!activeHintKey) return null;
    const [s, a] = activeHintKey.split(":");
    return (
      verses.find(
        (v) => v.sura === parseInt(s, 10) && v.aya === parseInt(a, 10),
      ) ?? null
    );
  }, [activeHintKey, verses]);
  const activeWordCount =
    activeHintVerse?.words?.filter((w) => w.charType === "end").length ?? 0;

  // partialTarget: controls word-level hiding for the active hint verse in MushafPage.
  // Verses before hintVerseIndex are fully revealed (removed from hiddenForPage below).
  // When hintCount === 0 for the active verse, no partialTarget is needed yet.
  const partialTargetForPage = React.useMemo(() => {
    if (!activeHintVerse || hintCount === 0) return undefined;
    const wordEntries = (activeHintVerse.words ?? []).filter(
      (w) => w.charType === "end",
    );
    const hiddenPositions = new Set<number>();
    for (let i = 0; i < wordEntries.length; i++) {
      if (i >= hintCount) hiddenPositions.add(wordEntries[i].position);
    }
    return {
      sura: activeHintVerse.sura,
      aya: activeHintVerse.aya,
      revealedWordCount: hintCount,
      hiddenPositions,
    };
  }, [activeHintVerse, hintCount]);


  // Build the hidden set for MushafPage.
  // Both arrows share a unified view: all verses at index < max(hintVerseIndex, revealedUpToIndex)
  // are fully revealed. The active hint verse (if being word-revealed) is handled by partialTarget.
  const hiddenForPage = React.useMemo(() => {
    if (!firstHiddenPageKey) return hidden;
    const set = new Set<string>(hidden);
    const revealedCount = Math.max(hintVerseIndex, revealedUpToIndex);

    // Remove all verses fully revealed by either arrow
    for (let i = 0; i < revealedCount && i < hiddenOnPage.length; i++) {
      set.delete(hiddenOnPage[i]);
    }

    // Remove the active hint verse so partialTarget controls its word-level display
    if (activeHintKey && hintCount > 0) {
      set.delete(activeHintKey);
    }

    return set;
  }, [
    hidden,
    firstHiddenPageKey,
    hiddenOnPage,
    hintVerseIndex,
    revealedUpToIndex,
    activeHintKey,
    hintCount,
  ]);

  // While recite mode is actively recording, it fully owns the hide/reveal
  // display — takes priority over the manual Hifz hint state (they're
  // mutually exclusive: entering recite mode calls queue.stop() and never
  // touches the persisted `hidden` Set from VerseVisibilityContext). The hide
  // button's "show whole page" override further overlays that, without
  // touching the underlying recitation-progress state. Before recording
  // starts ("armed", mic shown but not yet listening), the hide button falls
  // back to normal play-mode behavior — visibility is its job until the user
  // actually starts reciting.
  const isRecording = recite.status === "recording";
  // The toolbar fades back in after a recitation, but not when the page opens.
  const [hasRecited, setHasRecited] = useState(false);
  useEffect(() => {
    if (isRecording) setHasRecited(true);
  }, [isRecording]);
  const displayHiddenForPage = isRecording
    ? recite.showingAll
      ? new Set<string>()
      : recite.reciteHidden
    : hiddenForPage;
  const displayPartialTargetForPage = isRecording
    ? recite.showingAll
      ? undefined
      : recite.recitePartialTarget
    : partialTargetForPage;

  // In recite mode the top-bar hide button controls recite's own show/hide
  // (the `showingAll` override) rather than the persisted Hifz hidden state.
  // Hide-mode hides the current page onward, so a session started further
  // ahead still counts as "active" while browsing back to earlier,
  // intentionally-unhidden pages — the button reflects the session, not
  // just this page's own hidden verses.
  const hideToggleActive = isRecording ? !recite.showingAll : hiddenCount > 0;

  const canHint = anyPageHidden;
  const canRevealNextVerse = !!firstHiddenPageKey;

  // If the user navigated forward past earlier hidden pages without using
  // the reveal controls (e.g. page-flip arrows), those verses are still in
  // `hidden` with no way to reach them from the current page. Sweep them
  // into view first so pressing reveal here also catches up everything
  // before this page. "Before" is measured against the page's own first
  // verse, not the bundled page table — see togglePageHidden.
  const revealSkippedPriorPages = useCallback(() => {
    const first = verses[0];
    if (hidden.size === 0 || !first) return;
    const keys: string[] = [];
    for (const k of hidden) {
      const [s, a] = k.split(":").map((n) => parseInt(n, 10));
      if (s < first.sura || (s === first.sura && a < first.aya)) keys.push(k);
    }
    if (keys.length > 0) showMany(keys);
  }, [hidden, verses, showMany]);

  const handleRevealNextWord = useCallback(() => {
    if (!anyPageHidden) return;
    revealSkippedPriorPages();
    if (hintCount < activeWordCount) {
      // Reveal next word in active verse
      setHintCount((n) => n + 1);
    } else if (activeWordCount > 0) {
      // Active verse fully revealed — advance to next hidden verse
      const nextIndex = hintVerseIndex + 1;
      if (nextIndex < hiddenOnPage.length) {
        setHintVerseIndex(nextIndex);
        setRevealedUpToIndex(nextIndex);
        setHintCount(1);
      } else if (currentPage < totalPages) {
        preRevealFirstWordRef.current = true;
        setCurrentPage((p) => p + 1);
      }
    } else if (currentPage < totalPages) {
      // activeWordCount === 0: no more hidden verses left on this page — flip to next page
      preRevealFirstWordRef.current = true;
      setCurrentPage((p) => p + 1);
    }
  }, [anyPageHidden, revealSkippedPriorPages, hintCount, activeWordCount, hintVerseIndex, hiddenOnPage.length, currentPage, totalPages]);

  const handleRevealNextVerse = useCallback(() => {
    if (!firstHiddenPageKey) return;
    revealSkippedPriorPages();

    // If the active verse is partially revealed, finish showing all its words first
    if (hintCount > 0 && hintCount < activeWordCount) {
      setHintCount(activeWordCount);
      return;
    }

    // The next verse to reveal is whichever is further ahead between both arrows
    const nextIndex = Math.max(hintVerseIndex, revealedUpToIndex) + 1;

    if (nextIndex > hiddenOnPage.length) {
      // All verses on this page revealed — flip to next page
      if (currentPage < totalPages) {
        preRevealFirstRef.current = true;
        setCurrentPage((p) => p + 1);
      }
      return;
    }

    if (nextIndex === hiddenOnPage.length) {
      // Last verse on this page just revealed — flip to next page on next press
      setRevealedUpToIndex(nextIndex);
      setHintVerseIndex(nextIndex);
      setHintCount(0);
      return;
    }

    // Reveal the next verse and advance both pointers together
    setRevealedUpToIndex(nextIndex);
    setHintVerseIndex(nextIndex);
    setHintCount(0);
  }, [firstHiddenPageKey, revealSkippedPriorPages, hintCount, activeWordCount, hintVerseIndex, revealedUpToIndex, hiddenOnPage.length, currentPage, totalPages]);

  // Landscape scrolls the page, so the verse being played, jumped to or
  // recited can sit below the fold. Bring it into view when it changes.
  // A no-op in portrait, where the whole page always fits.
  const noteKeys = useMemo(() => notePositionKeys(recite.notes, verses), [recite.notes, verses]);
  const reciteGlow = isRecording ? recite.reciteGlow : undefined;
  useEffect(() => {
    const el = contentRef.current;
    if (el) keepHighlightInView(el);
  }, [litVerse, onMushaf.outlined, flashVerse, reciteGlow, verses]);

  const handleTouchStart = (e: React.TouchEvent) => {
    const x = e.touches[0].clientX;
    const y = e.touches[0].clientY;
    touchStartX.current = x;
    touchStartY.current = y;
    immersive.registerTouchStart(x, y, e.target);
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const endX = e.changedTouches[0].clientX;
    const endY = e.changedTouches[0].clientY;
    const dx = endX - touchStartX.current;
    const dy = Math.abs(endY - touchStartY.current);
    const isSwipe = Math.abs(dx) > 50 && Math.abs(dx) > dy * 1.5;
    if (isSwipe) {
      if (dx > 0) goToNext();
      else goToPrevious();
    } else {
      immersive.maybeToggleOnTap(endX, endY);
    }
    touchStartX.current = null;
    touchStartY.current = null;
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    immersive.registerTouchStart(e.clientX, e.clientY, e.target);
  };
  const handleClick = (e: React.MouseEvent) => {
    if (!(e.target as Element).closest('[role="button"]')) onMushaf.letGo();
    immersive.maybeToggleOnTap(e.clientX, e.clientY);
  };

  // Onboarding. The page tour waits for a quiet page; the contextual tours
  // play the first time their bar or sheet appears.
  const quietPage = !showPlaybackBar && !isRecording && reviewSession === null && !recordingNote.open && sheetVerseKey === null && !playbackSheetOpen;
  usePageTour(["viewer", "viewer.listen", "viewer.recite", "viewer.landscape", "viewer.similar", "viewer.surahName"], {
    // In Recite Mode another button is in the place of the bookmarks.
    ready: !loading && verses.length > 0 && quietPage && !reciteMode,
    onBeforeStart: immersive.showChrome,
  });
  usePageTour(["viewer.savedRecitations"], {
    ready: !loading && quietPage && reciteMode && recordingSupported(),
    onBeforeStart: immersive.showChrome,
  });
  usePageTour(["viewer.review"], {
    ready: review.asks && review.open && review.answer === null && !onMushaf.shown,
    overOverlay: true,
  });
  usePageTour(["viewer.verseSheet", "viewer.similarSheet"], { ready: sheetVerseKey !== null, overOverlay: true });
  usePageTour(["viewer.playbackSheet", "viewer.listenSheet"], { ready: playbackSheetOpen, overOverlay: true });
  usePageTour(["viewer.playbackBar"], {
    ready: showPlaybackBar && !playbackSheetOpen && sheetVerseKey === null,
    onBeforeStart: immersive.showChrome,
  });
  usePageTour(["viewer.reciteBar"], { ready: isRecording, onBeforeStart: immersive.showChrome });
  // The reveal buttons appear only once the verse is recognised, and fold
  // away while the whole page is shown.
  usePageTour(["viewer.reciteReveal"], {
    ready: isRecording && !recite.identifying && !recite.showingAll,
    onBeforeStart: immersive.showChrome,
  });
  // Reading a tour card is silence; it must not end the recording under it.
  const tourOnScreen = useActiveTour() !== null;
  const { holdSilence } = recite;
  useEffect(() => holdSilence(tourOnScreen), [holdSilence, tourOnScreen]);
  usePageTour(["viewer.reveal"], {
    ready: anyPageHidden && !isRecording && !showPlaybackBar,
    onBeforeStart: immersive.showChrome,
  });

  return (
    <IonPage>
      <IonContent className="mushaf-ion-content" fullscreen scrollY={false}>
        <div
          className={`mushaf-container ${
            immersive.chromeVisible ? "" : "immersive"
          }${reciteMode ? " recite-mode" : ""}${isRecording || onMushaf.shown ? " reciting" : ""}${review.waiting ? " review-waiting" : ""}`}
          style={{ "--hold-ms": `${HOLD_PRESS_MS}ms` } as React.CSSProperties}
        >
          {/* ── Toolbar, or the top pill while reciting ── */}
          {isRecording ? (
            <div className="rec-pill rec-pill--top">
              <div className="recite-recording-bar">
                <button
                  type="button"
                  {...tourAttr("viewer.reciteBar.stop")}
                  className={`toolbar-button play-button play-button--recite play-button--listening${playHoldClass}`}
                  {...playPress.bind}
                  aria-label={t.mushaf.stopLabel}
                >
                  <span className="recite-listening-dot" aria-hidden="true" />
                  <svg
                    viewBox="0 0 24 24"
                    width="22"
                    height="22"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 1a4 4 0 014 4v7a4 4 0 01-8 0V5a4 4 0 014-4z" />
                    <path d="M19 10v2a7 7 0 01-14 0v-2" />
                    <line x1="12" y1="19" x2="12" y2="23" />
                    <line x1="8" y1="23" x2="16" y2="23" />
                  </svg>
                </button>
                <span className="recite-recording-duration">
                  {formatTime(recite.recordingSeconds * 1000)}
                </span>
                <span
                  {...tourAttr("viewer.reciteBar.transcript")}
                  className={`recite-recording-transcript${
                    recite.noMatchHint ? " recite-recording-transcript--warn" : ""
                  }`}
                >
                  {recite.listeningPaused ? (
                    t.mushaf.listeningPaused
                  ) : recite.noMatchHint && !recite.identifying ? (
                    t.mushaf.noMatch
                  ) : recite.lastChunkText ? (
                    <LiveWords text={recite.lastChunkText} />
                  ) : recite.identifying ? (
                    t.mushaf.identifying
                  ) : (
                    t.mushaf.listening
                  )}
                </span>
                {!recite.identifying && (
                  <div
                    className={`hide-button-group${
                      !recite.showingAll ? " hide-button-group--active" : ""
                    }`}
                  >
                    <button
                      type="button"
                      className={`toolbar-button hide-toggle-button ${
                        !recite.showingAll ? "active" : ""
                      }`}
                      onClick={recite.toggleShowAll}
                      aria-label={
                        recite.showingAll
                          ? t.mushaf.toggleHideTitle
                          : t.mushaf.toggleShowTitle
                      }
                      title={
                        recite.showingAll
                          ? t.mushaf.toggleHideTitle
                          : t.mushaf.toggleShowTitle
                      }
                      aria-pressed={!recite.showingAll}
                    >
                      {!recite.showingAll ? (
                        <svg
                          viewBox="0 0 24 24"
                          width="20"
                          height="20"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M3 3l18 18" />
                          <path d="M10.58 10.58a2 2 0 002.83 2.83" />
                          <path d="M9.88 4.62A10.94 10.94 0 0112 4.5c5 0 9 4.5 10 7.5a13.16 13.16 0 01-3.05 4.36" />
                          <path d="M6.61 6.61C4.13 8.13 2.4 10.62 2 12c1 3 5 7.5 10 7.5a10.94 10.94 0 005.39-1.39" />
                        </svg>
                      ) : (
                        <svg
                          viewBox="0 0 24 24"
                          width="20"
                          height="20"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M2 12s4-7.5 10-7.5S22 12 22 12s-4 7.5-10 7.5S2 12 2 12z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      )}
                    </button>
                    <div
                      className={`hide-reveal-sidebar${
                        !recite.showingAll ? " hide-reveal-sidebar--open" : ""
                      }`}
                      aria-label="Reveal controls"
                      aria-hidden={recite.showingAll}
                    >
                      <button
                        type="button"
                        className="hide-reveal-btn"
                        {...tourAttr("viewer.reciteReveal.reveal")}
                        onClick={recite.revealNextWord}
                        tabIndex={!recite.showingAll ? 0 : -1}
                        aria-label="Reveal next word"
                        title="Reveal next word"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          width="14"
                          height="14"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                          style={isRTL ? { transform: "scaleX(-1)" } : undefined}
                        >
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </button>
                      <button
                        type="button"
                        className="hide-reveal-btn"
                        {...tourAttr("viewer.reciteReveal.reveal")}
                        onClick={recite.revealNextVerse}
                        tabIndex={!recite.showingAll ? 0 : -1}
                        aria-label="Reveal next verse"
                        title="Reveal next verse"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          width="14"
                          height="14"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                          style={isRTL ? { transform: "scaleX(-1)" } : undefined}
                        >
                          <polyline points="5 18 11 12 5 6" />
                          <polyline points="13 18 19 12 13 6" />
                        </svg>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : onMushaf.shown ? null : (
          <div
            className={`top-toolbar${anyPageHidden ? " top-toolbar--revealing" : ""}${
              hasRecited ? " top-toolbar--back" : ""
            }`}
          >
            <div className="toolbar-left">
              {!showPlaybackBar && (
                <button
                  type="button"
                  {...tourAttr("viewer.play", "viewer.listen.play", "viewer.recite.play")}
                  className={`toolbar-button play-button${
                    reciteMode ? " play-button--recite" : ""
                  }${playHoldClass}`}
                  {...playPress.bind}
                  aria-label={reciteMode ? t.mushaf.micLabel : t.playback.title}
                >
                  {reciteMode ? (
                    <svg
                      viewBox="0 0 24 24"
                      width="22"
                      height="22"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M12 1a4 4 0 014 4v7a4 4 0 01-8 0V5a4 4 0 014-4z" />
                      <path d="M19 10v2a7 7 0 01-14 0v-2" />
                      <line x1="12" y1="19" x2="12" y2="23" />
                      <line x1="8" y1="23" x2="16" y2="23" />
                    </svg>
                  ) : (
                    <svg
                      viewBox="0 0 24 24"
                      width="22"
                      height="22"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <polygon points="5 3 19 12 5 21 5 3" />
                    </svg>
                  )}
                </button>
              )}
              <div
                className={`hide-button-group${
                  hideToggleActive ? " hide-button-group--active" : ""
                }`}
              >
                <button
                  type="button"
                  className={`toolbar-button hide-toggle-button ${
                    hideToggleActive ? "active" : ""
                  }`}
                  {...tourAttr("viewer.hide")}
                  onClick={isRecording ? recite.toggleShowAll : togglePageHidden}
                  disabled={verses.length === 0}
                  title={
                    hideToggleActive
                      ? t.mushaf.toggleShowTitle
                      : t.mushaf.toggleHideTitle
                  }
                  aria-label={
                    hideToggleActive
                      ? t.mushaf.toggleShowTitle
                      : t.mushaf.toggleHideTitle
                  }
                  aria-pressed={hideToggleActive}
                >
                  {hideToggleActive ? (
                    <svg
                      viewBox="0 0 24 24"
                      width="20"
                      height="20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M3 3l18 18" />
                      <path d="M10.58 10.58a2 2 0 002.83 2.83" />
                      <path d="M9.88 4.62A10.94 10.94 0 0112 4.5c5 0 9 4.5 10 7.5a13.16 13.16 0 01-3.05 4.36" />
                      <path d="M6.61 6.61C4.13 8.13 2.4 10.62 2 12c1 3 5 7.5 10 7.5a10.94 10.94 0 005.39-1.39" />
                    </svg>
                  ) : (
                    <svg
                      viewBox="0 0 24 24"
                      width="20"
                      height="20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M2 12s4-7.5 10-7.5S22 12 22 12s-4 7.5-10 7.5S2 12 2 12z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                  )}
                </button>

                <div
                  className={`hide-reveal-sidebar${
                    anyPageHidden ? " hide-reveal-sidebar--open" : ""
                  }`}
                  aria-label="Reveal controls"
                  aria-hidden={!anyPageHidden}
                  style={{ order: isRTL ? -1 : 1 }}
                >
                  <button
                    type="button"
                    className="hide-reveal-btn"
                    {...tourAttr("viewer.reveal.word")}
                    onClick={handleRevealNextWord}
                    disabled={!canHint}
                    tabIndex={anyPageHidden ? 0 : -1}
                    aria-label="Reveal next word"
                    title="Reveal next word"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="14"
                      height="14"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      style={isRTL ? { transform: "scaleX(-1)" } : undefined}
                    >
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="hide-reveal-btn"
                    {...tourAttr("viewer.reveal.verse")}
                    onClick={handleRevealNextVerse}
                    disabled={!canRevealNextVerse}
                    tabIndex={anyPageHidden ? 0 : -1}
                    aria-label="Reveal next verse"
                    title="Reveal next verse"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="14"
                      height="14"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                      style={isRTL ? { transform: "scaleX(-1)" } : undefined}
                    >
                      <polyline points="5 18 11 12 5 6" />
                      <polyline points="13 18 19 12 13 6" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>

            {/* Center: playback bar when active, else surah info pill */}
            {showPlaybackBar ? (
              <div
                {...tourAttr("viewer.playbackBar.controls")}
                className="toolbar-playback-bar"
                aria-label="Playback controls"
              >
                <div className="playback-bar-buttons">
                  {/* Prev (LTR: left; RTL: right) — disabled at start of queue */}
                  <button
                    className="toolbar-button playback-nav"
                    onClick={isRTL ? handleNext : handlePrev}
                    disabled={isRTL ? queue.state.currentIndex >= queue.queue.length - 1 : queue.state.currentIndex <= 0}
                    aria-label={isRTL ? "Next verse" : "Previous verse"}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <polygon points="19 5 9 12 19 19" />
                      <line x1="5" y1="5" x2="5" y2="19" />
                    </svg>
                  </button>
                  <button
                    className="toolbar-button playback-play"
                    onClick={handlePlayPause}
                    aria-label={
                      queue.state.isPlaying ||
                      (!userPaused && !!queue.state.currentVerse)
                        ? t.mushaf.pause
                        : t.mushaf.play
                    }
                  >
                    {queue.state.isPlaying ||
                    (!userPaused && !!queue.state.currentVerse) ? (
                      <svg
                        viewBox="0 0 24 24"
                        width="18"
                        height="18"
                        fill="currentColor"
                        stroke="none"
                      >
                        <rect x="6" y="4" width="4" height="16" rx="1" />
                        <rect x="14" y="4" width="4" height="16" rx="1" />
                      </svg>
                    ) : (
                      <svg
                        viewBox="0 0 24 24"
                        width="18"
                        height="18"
                        fill="currentColor"
                        stroke="none"
                      >
                        <polygon points="6 4 20 12 6 20" />
                      </svg>
                    )}
                  </button>
                  {/* Next (LTR: right; RTL: left) — disabled at end of queue */}
                  <button
                    className="toolbar-button playback-nav"
                    onClick={isRTL ? handlePrev : handleNext}
                    disabled={isRTL ? queue.state.currentIndex <= 0 : queue.state.currentIndex >= queue.queue.length - 1}
                    aria-label={isRTL ? "Previous verse" : "Next verse"}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <polygon points="5 19 15 12 5 5" />
                      <line x1="19" y1="5" x2="19" y2="19" />
                    </svg>
                  </button>
                  <button
                    className="toolbar-button playback-stop"
                    onClick={handleStop}
                    aria-label={t.mushaf.stopLabel}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="14"
                      height="14"
                      fill="currentColor"
                      stroke="none"
                    >
                      <rect x="5" y="5" width="14" height="14" rx="2" />
                    </svg>
                  </button>
                  <div className="playback-bar-divider" aria-hidden="true" />
                  <button
                    className="toolbar-button playback-settings"
                    onClick={() => {
                      sheetOpenTimeRef.current = Date.now();
                      setPlaybackSheetOpen(true);
                    }}
                    aria-label={t.playback.title}
                  >
                    <svg
                      viewBox="0 0 24 24"
                      width="14"
                      height="14"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <polyline points="5 15 12 8 19 15" />
                    </svg>
                  </button>
                </div>
                {/* Progress bar with timestamps */}
                {queue.state.durationMs > 0 && (
                  <div className="playback-progress-wrapper">
                    <span className="playback-time playback-time-current">
                      {formatTime(queue.state.positionMs)}
                    </span>
                    <div
                      className="playback-progress-track"
                      aria-label="Playback progress"
                      role="progressbar"
                      aria-valuenow={queue.state.positionMs}
                      aria-valuemin={0}
                      aria-valuemax={queue.state.durationMs}
                    >
                      <div
                        className="playback-progress-fill"
                        style={{
                          width: `${Math.min(100, (queue.state.positionMs / queue.state.durationMs) * 100)}%`,
                        }}
                      />
                    </div>
                    <span className="playback-time playback-time-total">
                      {formatTime(queue.state.durationMs)}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                {...tourAttr("viewer.pill", "viewer.surahName.pill")}
                className="toolbar-center-pill"
                onClick={() => history.push(`/surah-juz?page=${currentPage}`)}
                aria-label={t.mushaf.surahsAndJuz}
              >
                <span className="pill-surah-row">
                  {nameFontReady && pageInfo ? (
                    <SurahCalligraphy sura={pageInfo.sura} className="pill-surah-calligraphy" />
                  ) : (
                    <span className="pill-surah">{pageInfo?.suraNameAr}</span>
                  )}
                  <span className="pill-surah-en">{pageInfo?.suraName}</span>
                </span>
                <span className="pill-meta">
                  <span className="pill-meta-item">
                    {t.mushaf.page}&nbsp;
                    {lang === "ar" ? toHindiNumbers(currentPage) : currentPage}
                  </span>
                  <span className="pill-sep" aria-hidden>
                    |
                  </span>
                  <span className="pill-meta-item">
                    {t.mushaf.juz}&nbsp;
                    {lang === "ar"
                      ? toHindiNumbers(pageInfo?.juz ?? 0)
                      : pageInfo?.juz ?? 0}
                  </span>
                  <span className="pill-sep" aria-hidden>
                    |
                  </span>
                  <span className="pill-meta-item">
                    {t.mushaf.hizb}&nbsp;
                    {lang === "ar"
                      ? toHindiNumbers(pageInfo?.hizb ?? 0)
                      : pageInfo?.hizb ?? 0}
                  </span>
                </span>
              </button>
            )}

            <div className="toolbar-right">
              <ViewerSavedButton
                reciteMode={reciteMode}
                pageSaved={pageSaved}
                onOpen={(path) => history.push(path)}
              />
              <button
                type="button"
                {...tourAttr("viewer.nav")}
                className="toolbar-button search-button"
                onClick={() => {
                  // Search has its own mic: only one session can listen.
                  if (recite.status === "recording") recite.stopRecording({ atOnce: true });
                  history.push("/search");
                }}
                title={t.mushaf.search}
                aria-label={t.mushaf.search}
              >
                <svg
                  viewBox="0 0 24 24"
                  width="22"
                  height="22"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </button>
            </div>
          </div>
          )}

          {/* ── Mushaf Content ── */}
          <div
            {...tourAttr("viewer.swipe", "viewer.verse", "viewer.immersive", "viewer.landscape.page", "viewer.similar.verse")}
            className="mushaf-content"
            ref={contentRef}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onMouseDown={handleMouseDown}
            onClick={handleClick}
          >
            <div className="page-edge-top" data-no-immersive>
              <span className="page-edge-surah">
                {lang === "ar" ? pageInfo?.suraNameAr : pageInfo?.suraName}
              </span>
              <span className="page-edge-meta">
                <span>
                  {t.mushaf.juz}{" "}
                  {lang === "ar"
                    ? toHindiNumbers(pageInfo?.juz ?? 0)
                    : pageInfo?.juz ?? 0}
                </span>
                <span className="page-edge-dot" aria-hidden>
                  •
                </span>
                <span>
                  {t.mushaf.hizb}{" "}
                  {lang === "ar"
                    ? toHindiNumbers(pageInfo?.hizb ?? 0)
                    : pageInfo?.hizb ?? 0}
                </span>
              </span>
            </div>

            {loading ? (
              <div className="mushaf-loading">
                <div className="loading-spinner" />
                <p>{t.mushaf.loading}</p>
              </div>
            ) : (
              <div className="mushaf-page">
                <PageEdgeMark page={currentPage} />
                <MushafPage
                  page={currentPage}
                  verses={verses}
                  selected={selected}
                  {...(onMushaf.shown
                    ? {
                        mistakes: onMushaf.slips.mistakes,
                        tajweedNotes: onMushaf.slips.tajweed,
                        outlined: onMushaf.outlined,
                        onSlipTap: onMushaf.tap,
                      }
                    : {
                        hidden: displayHiddenForPage,
                        partialTarget: displayPartialTargetForPage,
                        mistakes: recite.status !== "idle" ? recite.reciteMistakes : undefined,
                        tajweedNotes: recite.status !== "idle" ? noteKeys : undefined,
                        onVerseLongPress: handleVerseLongPress,
                      })}
                  glow={reciteGlow}
                  green={greenVerse ? new Set([greenVerse]) : undefined}
                  target={
                    litVerse
                      ? {
                          sura: parseInt(litVerse.split(":")[0]),
                          aya: parseInt(litVerse.split(":")[1]),
                        }
                      : undefined
                  }
                  flash={
                    flashVerse
                      ? {
                          sura: parseInt(flashVerse.split(":")[0]),
                          aya: parseInt(flashVerse.split(":")[1]),
                        }
                      : undefined
                  }
                />
              </div>
            )}

            <div
              className={`page-edge-bottom ${
                currentPage % 2 === 1 ? "align-end" : "align-start"
              }`}
              data-no-immersive
            >
              {lang === "ar" ? toHindiNumbers(currentPage) : currentPage}
            </div>
          </div>

          <BottomNavBar active="quran" />
          {isRecording && (
            <ReciteCountersPill
              counts={recite.counts}
              showTajweed={settings.tajweedNotes}
              latest={shownMistake}
              identifying={recite.identifying}
              page={currentPage}
              hearing={hearAyah.active}
              loading={hearAyah.loading}
              onHear={() => {
                if (!shownMistake) return;
                setHeardMistake(shownMistake);
                void hearAyah.hear(shownMistake.sura, shownMistake.aya);
              }}
              onStop={hearAyah.stop}
            />
          )}

          {review.waiting && reviewSession && (
            <WaitingPill
              session={reviewSession}
              page={currentPage}
              onOpen={review.reopen}
              onClose={review.dismiss}
            />
          )}
          {review.open && reviewSession && (
            <ReciteReview
              session={reviewSession}
              player={review.player}
              hearing={reciterAyah}
              loadingReciter={hearAyah.loading}
              onHearReciter={review.hearReciter}
              onStopReciter={hearAyah.stop}
              onShowPage={showOnMushaf}
              behind={onMushaf.shown}
              onBack={closeReview}
              footer={
                review.asks && (
                  <SaveQuestion
                    session={reviewSession}
                    answer={review.answer}
                    onSaved={() => review.setAnswer("saved")}
                    onDeclined={() => review.setAnswer("declined")}
                    onShowSaved={() => history.push("/saved-recitations")}
                  />
                )
              }
            />
          )}
          {onMushaf.shown && reviewSession && (
            <ReviewMushafPills
              session={reviewSession}
              player={review.player}
              picked={onMushaf.picked}
              page={currentPage}
              hearing={reciterAyah}
              loadingReciter={hearAyah.loading}
              onHearReciter={review.hearReciter}
              onStopReciter={hearAyah.stop}
              onBack={onMushaf.back}
            />
          )}
          {recordingNote.open && (
            <ReciteCard
              title={t.mushaf.recordingNoteTitle}
              onCancel={recordingNote.cancel}
              actions={
                <button
                  type="button"
                  className="rf-btn rf-btn--primary"
                  onClick={recordingNote.accept}
                >
                  {t.mushaf.ok}
                </button>
              }
            >
              {t.mushaf.recordingNote}
            </ReciteCard>
          )}

          {/* ── Verse action sheet (long‑press) ── */}
          <VerseActionSheet
            open={!!sheetVerseKey}
            verseKey={sheetVerseKey}
            reciter={settings.reciter}
            onClose={closeSheet}
          />

          {/* ── Slide‑up playback sheet ── */}
          {playbackSheetOpen && (
            <div
              className="playback-sheet"
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: 0,
                right: 0,
                zIndex: 200,
              }}
            >
              {/* Backdrop – only closes on direct tap, not bubbled events, and not the same gesture that opened it */}
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "rgba(0,0,0,0.5)",
                }}
                onPointerDown={(e) => {
                  if (
                    e.target === e.currentTarget &&
                    Date.now() - sheetOpenTimeRef.current > 300
                  ) {
                    setPlaybackSheetOpen(false);
                  }
                }}
              />
              {/* Sheet content – starts below the toolbar */}
              <div
                ref={playbackDrag.ref}
                style={{
                  position: "absolute",
                  // Height of .top-toolbar. No safe-area inset: this sheet is
                  // positioned inside .mushaf-container, which IonContent's
                  // --padding-top has already pushed below the status bar.
                  // Keep in sync with .top-toolbar's padding (PageViewer.css).
                  top: "56px",
                  bottom: 0,
                  width: "100%",
                  background: "var(--color-bg-content, #f7f7f8)",
                  borderTopLeftRadius: 16,
                  borderTopRightRadius: 16,
                  overflow: "hidden",
                  animation: "slideUp 0.25s ease-out",
                  willChange: "transform",
                }}
                {...playbackDrag.dragHandlers}
                onClick={(e) => e.stopPropagation()}
              >
                <div className="playback-sheet-grab" aria-hidden="true">
                  <div className="playback-sheet-drag-handle" />
                </div>
                <PlaybackSettings
                  onClose={() => setPlaybackSheetOpen(false)}
                  currentPage={currentPage}
                />
              </div>
            </div>
          )}
        </div>
      </IonContent>
    </IonPage>
  );
};

export default PageViewer;
