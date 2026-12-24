import React, { useEffect, useMemo, useRef, useState } from "react";
import { IonPage, IonContent } from "@ionic/react";
import { useHistory, useLocation } from "react-router-dom";
import { useLang } from "../../core/context/LanguageContext";
import { useTheme } from "../../core/context/ThemeContext";
import { usePlayback } from "../../core/context/PlaybackContext";
import InlineSelect from "../../shared/components/inline-select/InlineSelect";
import {
  type RepeatMode,
  type VerseGap,
  type VerseKey,
} from "../../core/hooks/usePlaybackQueue";
import {
  countCachedAudio,
  clearAllCachedAudio,
  deleteCachedSurah,
  downloadAndCache,
  getCachedCountsPerSurah,
} from "../../core/services/audio/audio-cache.service";
import {
  getJuzStart,
  getJuzEnd,
  getPageStart,
  getChapters,
  getSurahNameArabic,
  getSurahNameEnglish,
  getHizbStart,
  getHizbEnd,
  getRubStart,
  getRubEnd,
  getRubNumberForPage,
  estimatePageForVerse,
} from "../../core/services/data/metadata.service";
import {
  fetchRecitations,
  type ApiRecitation,
} from "../../core/services/api/quran-api.client";
import { isNetworkReachable } from "../../core/services/api/network.service";
import { useOfflineGuard } from "../../core/hooks/useOfflineGuard";
import { toHindiNumbers } from "../../core/utils/arabic.util";
import { tourAttr } from "../onboarding/tourCatalog";
import {
  applyPlaybackPrefs,
  useApplyPlaybackPrefs,
  type PlaybackPrefs,
} from "./usePlaybackPrefs";
import "./PlaybackSettings.css";

const SETTINGS_KEY = "rafiq_settings_v1";

type StoredPlaybackPrefs = PlaybackPrefs;
type BasePrefs = Omit<PlaybackPrefs, "verseGap">;

const DEFAULT_PREFS: BasePrefs = {
  reciter: "4",
  playbackRate: 1,
  repeatVerse: 1,
  repeatRange: "loop",
};

function loadPrefs(): BasePrefs {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (typeof s.reciter === "string" && !/^\d+$/.test(s.reciter)) {
        s.reciter = DEFAULT_PREFS.reciter;
      }
      return {
        reciter: s.reciter ?? DEFAULT_PREFS.reciter,
        // Slow speeds (0.5x / 0.75x) were dropped; a saved one plays at normal speed.
        playbackRate:
          typeof s.playbackRate === "number" && s.playbackRate >= 1
            ? s.playbackRate
            : DEFAULT_PREFS.playbackRate,
        repeatVerse: s.repeatVerse ?? DEFAULT_PREFS.repeatVerse,
        repeatRange: s.repeatRange ?? DEFAULT_PREFS.repeatRange,
      };
    }
  } catch {}
  return { ...DEFAULT_PREFS };
}

function savePrefs(p: Partial<StoredPlaybackPrefs>) {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const base = raw ? JSON.parse(raw) : {};
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...base, ...p }));
  } catch {}
}

type VerseKeyLocal = VerseKey;

const MAX_REPEAT = 20;
const GAP_OPTIONS: VerseGap[] = [0, 2, 5, 10, "ayah"];
const CUSTOM_RANGE_KEY = "playbackCustomRange";

interface CustomRange {
  start: VerseKeyLocal;
  end: VerseKeyLocal;
}

function readSettings(): Record<string, unknown> {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    const s = raw ? JSON.parse(raw) : {};
    return s && typeof s === "object" ? s : {};
  } catch {
    return {};
  }
}

/** A saved repeat count in range (older builds offered 1..3), or "loop". */
function cleanRepeat(v: unknown, fallback: RepeatMode): RepeatMode {
  if (v === "loop") return "loop";
  if (typeof v === "number" && Number.isFinite(v)) {
    return Math.min(MAX_REPEAT, Math.max(1, Math.round(v)));
  }
  return fallback;
}

function isVerseKey(v: unknown): v is VerseKeyLocal {
  const k = v as VerseKeyLocal | null;
  return !!k && Number.isInteger(k.sura) && Number.isInteger(k.aya);
}

function loadCustomRange(): CustomRange | null {
  const r = readSettings()[CUSTOM_RANGE_KEY] as CustomRange | undefined;
  return r && isVerseKey(r.start) && isVerseKey(r.end) ? { start: r.start, end: r.end } : null;
}

function loadAllPrefs(): StoredPlaybackPrefs {
  const base = loadPrefs();
  const gap = readSettings().verseGap;
  return {
    ...base,
    repeatVerse: cleanRepeat(base.repeatVerse, DEFAULT_PREFS.repeatVerse),
    repeatRange: cleanRepeat(base.repeatRange, DEFAULT_PREFS.repeatRange),
    verseGap: GAP_OPTIONS.includes(gap as VerseGap) ? (gap as VerseGap) : 0,
  };
}

function saveCustomRange(r: CustomRange) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...readSettings(), [CUSTOM_RANGE_KEY]: r }));
  } catch {}
}

// Localized labels for a recitation style, so the dropdown distinguishes otherwise-identical
// reciter names (e.g. Al-Minshawi has both a Murattal and a Mujawwad recording). The API returns
// the style in English regardless of language, so we translate the common ones ourselves.
const STYLE_LABELS: Record<string, { ar: string; en: string }> = {
  murattal: { ar: "مرتل", en: "Murattal" },
  mujawwad: { ar: "مجود", en: "Mujawwad" },
  muallim: { ar: "معلم", en: "Mu‘allim" },
};

function reciterLabel(r: ApiRecitation, isAr: boolean): string {
  const name = r.translated_name?.name ?? r.reciter_name;
  const style = r.style?.trim();
  if (!style) return name;
  const key = style.toLowerCase();
  const localized = STYLE_LABELS[key]
    ? isAr
      ? STYLE_LABELS[key].ar
      : STYLE_LABELS[key].en
    : style; // unknown style — show the API value as-is
  return `${name} — ${localized}`;
}

function expandRange(
  start: VerseKeyLocal,
  end: VerseKeyLocal,
): VerseKeyLocal[] {
  const out: VerseKeyLocal[] = [];
  if (
    start.sura > end.sura ||
    (start.sura === end.sura && start.aya > end.aya)
  ) {
    return out;
  }
  const chapters = getChapters();
  const ayahCount = (sura: number) =>
    chapters.find((c) => c.id === sura)?.verses_count ?? 0;
  let s = start.sura;
  let a = start.aya;
  while (s < end.sura || (s === end.sura && a <= end.aya)) {
    out.push({ sura: s, aya: a });
    const max = ayahCount(s);
    if (a >= max) {
      s += 1;
      a = 1;
      if (s > 114) break;
    } else {
      a += 1;
    }
  }
  return out;
}

function pageStart(page: number): VerseKeyLocal {
  const start = getPageStart(page);
  return start ? { sura: start.sura, aya: start.aya } : { sura: 1, aya: 1 };
}

function pageEnd(page: number): VerseKeyLocal {
  if (page >= 604) return { sura: 114, aya: 6 };
  const next = getPageStart(page + 1);
  if (!next) return { sura: 114, aya: 6 };
  if (next.aya > 1) return { sura: next.sura, aya: next.aya - 1 };
  const prevSura = next.sura - 1;
  const ch = getChapters().find((c) => c.id === prevSura);
  return { sura: prevSura, aya: ch ? ch.verses_count : 1 };
}

// Normal-and-faster only (no slow speeds), matching the car's speed button.
const SPEED_OPTIONS = [1, 1.25, 1.5, 1.75];

interface SurahDownloadState {
  total: number;
  done: number;
  abortController: AbortController | null;
}

interface Props {
  onClose?: () => void;
  currentPage?: number;
}

const PlaybackSettings: React.FC<Props> = ({ onClose, currentPage: currentPageProp }) => {
  const history = useHistory();
  const location = useLocation();
  const { t, lang, isRTL } = useLang();
  const { isNight } = useTheme();
  const queue = usePlayback();
  const { notifyOffline } = useOfflineGuard();
  const tp = t.playback;

  const nightCls = "";

  // The page to open the range selection on. Priority:
  //  1. currentPage prop (the page the viewer is showing when it opens this sheet),
  //  2. the page of the verse currently playing (so it reflects where you actually are),
  //  3. a ?page= URL query,
  //  4. page 1.
  // Previously this used only the URL query, so opening without ?page= always fell back to
  // page 1 (the first surah) instead of the page the user is on.
  const startPageQuery = useMemo(() => {
    if (
      typeof currentPageProp === "number" &&
      currentPageProp >= 1 &&
      currentPageProp <= 604
    ) {
      return currentPageProp;
    }
    const playing = queue.state.currentVerse;
    if (playing) {
      const [s, a] = playing.split(":").map((n) => parseInt(n, 10));
      if (Number.isFinite(s) && Number.isFinite(a)) {
        const p = estimatePageForVerse(s, a);
        if (p >= 1 && p <= 604) return p;
      }
    }
    const params = new URLSearchParams(location.search);
    const raw = parseInt(params.get("page") || "", 10);
    return Number.isFinite(raw) && raw >= 1 && raw <= 604 ? raw : 1;
    // currentPageProp / the playing verse are read once at mount for the initial range (they
    // seed the useState initializers below), so only location.search is a dependency here.
  }, [location.search]);

  const [prefs, setPrefs] = useState<StoredPlaybackPrefs>(loadAllPrefs);
  // The range the user last set with the verse pickers, offered again as a quick pick.
  const [customRange, setCustomRange] = useState<CustomRange | null>(loadCustomRange);
  // The count each repeat goes back to when "loop" is switched off.
  const lastCountRef = useRef({
    repeatVerse: typeof prefs.repeatVerse === "number" ? prefs.repeatVerse : 1,
    repeatRange: typeof prefs.repeatRange === "number" ? prefs.repeatRange : 1,
  });
  const [startVerse, setStartVerse] = useState<VerseKeyLocal>(() =>
    pageStart(startPageQuery),
  );
  const [endVerse, setEndVerse] = useState<VerseKeyLocal>(() =>
    pageEnd(startPageQuery),
  );
  const [activeQuick, setActiveQuick] = useState<string | null>(null);
  // The range the sheet opened on. Once the user picks another one, the main button plays it.
  const [openedRange] = useState(() => ({ start: startVerse, end: endVerse }));
  const sameVerse = (a: VerseKeyLocal, b: VerseKeyLocal) => a.sura === b.sura && a.aya === b.aya;
  const rangePicked =
    activeQuick !== null ||
    !sameVerse(startVerse, openedRange.start) ||
    !sameVerse(endVerse, openedRange.end);

  const [downloadsOpen, setDownloadsOpen] = useState(false);
  const [surahDownloads, setSurahDownloads] = useState<
    Record<number, SurahDownloadState>
  >({});
  const [cachedCounts, setCachedCounts] = useState<Record<number, number>>({});
  // Saved verses across every reciter: what "Clear all" removes.
  const [totalCached, setTotalCached] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);

  const refreshCachedCounts = (reciter: string) => {
    getCachedCountsPerSurah(reciter).then(setCachedCounts).catch(() => {});
    countCachedAudio().then(setTotalCached).catch(() => {});
  };

  useEffect(() => {
    if (!downloadsOpen) return;
    refreshCachedCounts(prefs.reciter);
  }, [downloadsOpen, prefs.reciter]);

  // Dynamic reciters
  const [reciters, setReciters] = useState<{ value: string; label: string }[]>(
    [],
  );
  useEffect(() => {
    let cancelled = false;
    fetchRecitations(lang === "ar" ? "ar" : "en")
      .then((list) => {
        if (cancelled) return;
        const options = list.map((r) => ({
          value: String(r.id),
          label: reciterLabel(r, lang === "ar"),
        }));
        setReciters(options);
        if (
          options.length > 0 &&
          !options.some((o) => o.value === prefs.reciter)
        ) {
          setPrefs((prev) => ({ ...prev, reciter: options[0].value }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [lang]);

  useApplyPlaybackPrefs(queue, prefs);

  const updatePref = <K extends keyof StoredPlaybackPrefs>(
    key: K,
    val: StoredPlaybackPrefs[K],
  ) => {
    setPrefs((p) => {
      const next = { ...p, [key]: val };
      savePrefs({ [key]: val } as Partial<StoredPlaybackPrefs>);
      return next;
    });
  };

  const handlePlay = async () => {
    const verses = expandRange(startVerse, endVerse);
    if (verses.length === 0) return;
    const first = verses[0];
    const page = estimatePageForVerse(first.sura, first.aya);
    const verseKey = `${first.sura}:${first.aya}`;
    history.replace(`/viewer?page=${page}&v=${encodeURIComponent(verseKey)}`);
    // A new queue plays with the settings the sheet shows.
    applyPlaybackPrefs(queue, prefs);
    await queue.start(verses);
    onClose?.();
  };

  const currentPage = currentPageProp ?? startPageQuery;
  const currentJuz = Math.ceil(currentPage / 20);
  const currentHizb = Math.ceil(currentPage / 10);
  const currentRub = useMemo(
    () => getRubNumberForPage(currentPage),
    [currentPage],
  );

  // All surahs that start on (or continue from) the current page
  const surahsOnPage = useMemo(() => {
    const start = getPageStart(currentPage);
    if (!start) return [1];
    const surahs: number[] = [start.sura];
    if (currentPage >= 604) return surahs;
    const nextStart = getPageStart(currentPage + 1);
    if (!nextStart || nextStart.sura === start.sura) return surahs;
    // Any surah between start.sura+1 and nextStart.sura-1 is fully contained on this page.
    // nextStart.sura is on this page only if it starts mid-page (aya > 1).
    for (let s = start.sura + 1; s < nextStart.sura; s++) {
      surahs.push(s);
    }
    if (nextStart.aya > 1) {
      surahs.push(nextStart.sura);
    }
    return surahs;
  }, [currentPage]);

  const setRangeToPage = (p: number) => {
    setStartVerse(pageStart(p));
    setEndVerse(pageEnd(p));
    setActiveQuick("page");
  };
  const setRangeFromPage = (p: number) => {
    setStartVerse(pageStart(p));
    setEndVerse(pageEnd(604));
    setActiveQuick("fromPage");
  };
  // The surah that runs on past this page (the page's last surah, when the next page opens
  // mid-surah). Only then does "from this page to the end of the surah" differ from the page.
  const surahPastPage = useMemo(() => {
    if (currentPage >= 604) return null;
    const next = getPageStart(currentPage + 1);
    return next && next.aya > 1 ? next.sura : null;
  }, [currentPage]);
  const setRangeFromPageToSurahEnd = (p: number, s: number) => {
    const ch = getChapters().find((c) => c.id === s);
    setStartVerse(pageStart(p));
    setEndVerse({ sura: s, aya: ch ? ch.verses_count : 1 });
    setActiveQuick("fromPageToSurahEnd");
  };
  const setRangeToSurah = (s: number) => {
    const ch = getChapters().find((c) => c.id === s);
    setStartVerse({ sura: s, aya: 1 });
    setEndVerse({ sura: s, aya: ch ? ch.verses_count : 1 });
  };
  const setRangeToJuz = (j: number) => {
    setStartVerse(getJuzStart(j));
    setEndVerse(getJuzEnd(j));
    setActiveQuick("juz");
  };
  const setRangeToHizb = (h: number) => {
    if (h < 1 || h > 60) return;
    setStartVerse(getHizbStart(h));
    setEndVerse(getHizbEnd(h));
    setActiveQuick("hizb");
  };
  const setRangeToRub = (r: number) => {
    if (r < 1 || r > 240) return;
    setStartVerse(getRubStart(r));
    setEndVerse(getRubEnd(r));
    setActiveQuick("rub");
  };
  const pickVerses = (start: VerseKeyLocal, end: VerseKeyLocal) => {
    setStartVerse(start);
    setEndVerse(end);
    const range = { start, end };
    setCustomRange(range);
    saveCustomRange(range);
    setActiveQuick("custom");
  };
  const setRangeToCustom = () => {
    if (!customRange) return;
    setStartVerse(customRange.start);
    setEndVerse(customRange.end);
    setActiveQuick("custom");
  };
  const num = (n: number) => (lang === "ar" ? toHindiNumbers(n) : String(n));
  const formatRange = ({ start, end }: CustomRange) => {
    const name = (sura: number) =>
      lang === "ar" ? getSurahNameArabic(sura) : getSurahNameEnglish(sura);
    return start.sura === end.sura
      ? `${name(start.sura)} ${num(start.aya)}–${num(end.aya)}`
      : `${name(start.sura)} ${num(start.aya)} – ${name(end.sura)} ${num(end.aya)}`;
  };

  const setRangeToAll = () => {
    setStartVerse({ sura: 1, aya: 1 });
    setEndVerse({ sura: 114, aya: 6 });
    setActiveQuick("all");
  };

  // Quick-select buttons live inside a scrollable sheet. On mobile webviews, a plain onClick
  // is withheld until the browser decides the tap wasn't the start of a scroll, so the green
  // is-active highlight only appeared after a later interaction. Firing on pointerup with a
  // small movement threshold (a real tap, not a drag) commits the selection immediately.
  const quickTap = (fn: () => void) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      (e.currentTarget as HTMLButtonElement).dataset.px = String(e.clientX);
      (e.currentTarget as HTMLButtonElement).dataset.py = String(e.clientY);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      const x0 = parseFloat((e.currentTarget as HTMLButtonElement).dataset.px ?? "0");
      const y0 = parseFloat((e.currentTarget as HTMLButtonElement).dataset.py ?? "0");
      if (Math.abs(e.clientX - x0) < 8 && Math.abs(e.clientY - y0) < 8) fn();
    },
  });

  // Downloads
  const surahOptions = useMemo(
    () =>
      getChapters().map((c) => ({
        value: c.id,
        label: `${lang === "ar" ? c.name_arabic : (c.name_simple ?? c.translated_name?.name)} (${
          lang === "ar" ? toHindiNumbers(c.id) : c.id
        })`,
        versesCount: c.verses_count as number,
      })),
    [lang],
  );

  const startSurahDownload = async (sura: number, versesCount: number) => {
    if (surahDownloads[sura]?.abortController) return;
    // Downloading recitations is the one thing here that cannot work offline.
    if (!(await isNetworkReachable())) {
      notifyOffline(t.offline.download);
      return;
    }
    const ctrl = new AbortController();
    setSurahDownloads((prev) => ({
      ...prev,
      [sura]: { total: versesCount, done: 0, abortController: ctrl },
    }));
    for (let aya = 1; aya <= versesCount; aya++) {
      if (ctrl.signal.aborted) break;
      try {
        await downloadAndCache(prefs.reciter, sura, aya, ctrl.signal);
      } catch (err) {
        if ((err as Error).name === "AbortError") break;
      }
      setSurahDownloads((prev) => {
        const cur = prev[sura];
        if (!cur) return prev;
        return { ...prev, [sura]: { ...cur, done: aya } };
      });
    }
    setSurahDownloads((prev) => {
      const next = { ...prev };
      delete next[sura]?.abortController;
      return next;
    });
    refreshCachedCounts(prefs.reciter);
  };

  const deleteSurahAudio = async (sura: number) => {
    await deleteCachedSurah(prefs.reciter, sura).catch(() => {});
    refreshCachedCounts(prefs.reciter);
  };

  const cancelSurahDownload = (sura: number) => {
    surahDownloads[sura]?.abortController?.abort();
    setSurahDownloads((prev) => {
      const next = { ...prev };
      delete next[sura];
      return next;
    });
  };

  const handleClearCache = async () => {
    setConfirmClear(false);
    Object.values(surahDownloads).forEach((d) => d.abortController?.abort());
    await clearAllCachedAudio().catch(() => {});
    setSurahDownloads({});
    setCachedCounts({});
    setTotalCached(0);
  };

  const surahPickerOptions = useMemo(
    () =>
      getChapters().map((c) => ({
        value: c.id,
        label: `${lang === "ar" ? c.name_arabic : (c.name_simple ?? c.translated_name?.name)} (${
          lang === "ar" ? toHindiNumbers(c.id) : c.id
        })`,
      })),
    [lang],
  );

  const renderVersePicker = (
    value: VerseKeyLocal,
    onChange: (v: VerseKeyLocal) => void,
  ) => {
    const maxAyah =
      getChapters().find((c) => c.id === value.sura)?.verses_count ?? 1;
    const ayaOptions = Array.from({ length: maxAyah }, (_, i) => i + 1);

    return (
      <div className={`pb-verse-picker${nightCls}`} dir={isRTL ? "rtl" : "ltr"}>
        <InlineSelect
          value={String(value.sura)}
          options={surahPickerOptions.map((o) => ({ value: String(o.value), label: o.label }))}
          onChange={(v) => onChange({ sura: parseInt(v, 10), aya: 1 })}
          night={isNight}
        />
        <span className="pb-verse-sep">:</span>
        <InlineSelect
          value={String(value.aya)}
          options={ayaOptions.map((aya) => ({
            value: String(aya),
            label: lang === "ar" ? toHindiNumbers(aya) : String(aya),
          }))}
          onChange={(v) => onChange({ sura: value.sura, aya: parseInt(v, 10) || 1 })}
          night={isNight}
        />
      </div>
    );
  };

  const renderSpeedBtns = () => (
    <div className="pb-segmented pb-segmented--inline">
      {SPEED_OPTIONS.map((sp) => (
        <button
          key={sp}
          type="button"
          className={"pb-seg-btn" + (prefs.playbackRate === sp ? " is-active" : "")}
          onClick={() => updatePref("playbackRate", sp)}
        >
          {sp}x
        </button>
      ))}
    </div>
  );

  const renderRepeatStepper = (key: "repeatVerse" | "repeatRange", label: string) => {
    const value = prefs[key];
    const looping = value === "loop";
    const count = looping ? lastCountRef.current[key] : value;
    const setCount = (n: number) => {
      const c = Math.min(MAX_REPEAT, Math.max(1, n));
      lastCountRef.current[key] = c;
      updatePref(key, c);
    };
    return (
      <div className="pb-ctrl-row" data-repeat={key}>
        <span className="pb-ctrl-label">{label}</span>
        <div className="pb-repeat">
          <div className={"pb-stepper" + (looping ? " is-off" : "")}>
            <button
              type="button"
              className="pb-step-btn"
              aria-label={tp.decrease}
              disabled={looping || count <= 1}
              onClick={() => setCount(count - 1)}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                <path d="M5 12h14" />
              </svg>
            </button>
            <span className="pb-step-value" aria-live="polite">
              {tp.times(count)}
            </span>
            <button
              type="button"
              className="pb-step-btn"
              aria-label={tp.increase}
              disabled={looping || count >= MAX_REPEAT}
              onClick={() => setCount(count + 1)}
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>
          </div>
          <button
            type="button"
            className={"pb-seg-btn" + (looping ? " is-active" : "")}
            aria-pressed={looping}
            onClick={() => updatePref(key, looping ? count : "loop")}
          >
            {tp.loop}
          </button>
        </div>
      </div>
    );
  };

  const renderGapBtns = () => (
    <div className="pb-ctrl-row pb-ctrl-row--stacked" {...tourAttr("viewer.listenSheet.gap")}>
      <div className="pb-ctrl-text">
        <span className="pb-ctrl-label">{tp.verseGap}</span>
        <span className="pb-ctrl-hint">{tp.verseGapHint}</span>
      </div>
      <div className="pb-segmented pb-segmented--inline pb-segmented--fill">
        {GAP_OPTIONS.map((g) => (
          <button
            key={String(g)}
            type="button"
            className={"pb-seg-btn" + (prefs.verseGap === g ? " is-active" : "")}
            onClick={() => updatePref("verseGap", g)}
          >
            {g === 0
              ? tp.verseGapOff
              : g === "ayah"
              ? tp.verseGapAyah
              : tp.verseGapSeconds(lang === "ar" ? toHindiNumbers(g) : String(g))}
          </button>
        ))}
      </div>
    </div>
  );

  const playingLabel = queue.state.currentVerse
    ? `${tp.nowPlaying}: ${queue.state.currentVerse}`
    : null;
  // Pause/resume only concern the session already loaded. A range the user just picked always plays,
  // replacing that session (the "Now playing" row above keeps its own pause/resume).
  const ctaLabel = rangePicked
    ? tp.playAudio
    : queue.state.isPlaying
    ? tp.pause
    : queue.state.currentVerse
    ? tp.resume
    : tp.playAudio;
  const handleCta = rangePicked
    ? handlePlay
    : queue.state.isPlaying
    ? () => { queue.pause(); }
    : queue.state.currentVerse
    ? () => { queue.resume(); onClose?.(); }
    : handlePlay;

  // Main settings or downloads overlay
  const content = downloadsOpen ? (
    // Downloads overlay (replaces main content)
    <div className={`pb-page${nightCls}`} dir={isRTL ? "rtl" : "ltr"}>
      <header className="pb-header">
        <button
          type="button"
          className="pb-back-btn"
          onClick={() => setDownloadsOpen(false)}
          aria-label={tp.closeLabel}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {isRTL ? <path d="M5 12h14M13 5l7 7-7 7" /> : <path d="M19 12H5M12 5l-7 7 7 7" />}
          </svg>
        </button>
        <h1 className="pb-title">{tp.downloadsTitle}</h1>
        <span className="pb-header-spacer" />
      </header>
      <div className="pb-body pb-body--downloads">
        <div className="pb-surah-list">
          {surahOptions.map((sura) => {
            const state = surahDownloads[sura.value];
            const isDownloading = !!state?.abortController;
            const progress = state
              ? Math.round((state.done / state.total) * 100)
              : 0;
            const cachedCount = cachedCounts[sura.value] ?? 0;
            const isFullyCached = cachedCount >= sura.versesCount;
            return (
              <div key={sura.value} className={`pb-surah-row${nightCls}`}>
                <div className="pb-surah-info">
                  <span className="pb-surah-name">{sura.label}</span>
                  <span className="pb-surah-count">
                    (
                    {lang === "ar"
                      ? toHindiNumbers(sura.versesCount)
                      : sura.versesCount}{" "}
                    {lang === "ar" ? "آية" : "verses"})
                  </span>
                  {!isDownloading && cachedCount > 0 && (
                    <span className={`pb-cached-badge${isFullyCached ? " pb-cached-badge--full" : ""}${nightCls}`}>
                      {lang === "ar"
                        ? `${toHindiNumbers(cachedCount)}/${toHindiNumbers(sura.versesCount)} محفوظ`
                        : `${cachedCount}/${sura.versesCount} cached`}
                    </span>
                  )}
                </div>
                <div className="pb-surah-actions">
                  {isDownloading ? (
                    <>
                      <div className="pb-progress pb-surah-progress">
                        <div
                          className="pb-progress-fill"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                      <span className="pb-surah-progress-text">
                        {state?.done ?? 0}/{state?.total ?? 0}
                      </span>
                      <button
                        type="button"
                        className={`pb-mini-btn pb-mini-btn-warn${nightCls}`}
                        onClick={() => cancelSurahDownload(sura.value)}
                      >
                        {tp.downloadCancel}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className={`pb-mini-btn${isFullyCached ? " pb-mini-btn--done" : ""}${nightCls}`}
                        onClick={() =>
                          startSurahDownload(sura.value, sura.versesCount)
                        }
                      >
                        {isFullyCached
                          ? tp.downloadRedownload
                          : cachedCount > 0
                          ? tp.downloadContinue
                          : tp.downloadSurah}
                      </button>
                      {cachedCount > 0 && (
                        <button
                          type="button"
                          className="pb-icon-btn"
                          aria-label={tp.downloadDeleteSurah(sura.label)}
                          onClick={() => deleteSurahAudio(sura.value)}
                        >
                          <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
                          </svg>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="pb-footer pb-footer--downloads">
          <span className="pb-saved-count">
            {totalCached > 0 ? tp.downloadSavedCount(totalCached) : tp.downloadEmpty}
          </span>
          <button
            type="button"
            className={`pb-cta pb-cta-ghost${nightCls}`}
            onClick={() => setConfirmClear(true)}
            disabled={totalCached === 0}
          >
            {tp.downloadClearAll}
          </button>
        </div>
      </div>
      {confirmClear && (
        <div className="pb-confirm-backdrop" onClick={() => setConfirmClear(false)}>
          <div
            className="pb-confirm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pb-confirm-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="pb-confirm-title" className="pb-confirm-title">
              {tp.downloadClearConfirmTitle}
            </h2>
            <p className="pb-confirm-body">{tp.downloadClearConfirmBody(totalCached)}</p>
            <div className="pb-confirm-actions">
              <button
                type="button"
                className="pb-cta pb-cta-ghost"
                autoFocus
                onClick={() => setConfirmClear(false)}
              >
                {tp.cancel}
              </button>
              <button type="button" className="pb-cta pb-cta-warn" onClick={handleClearCache}>
                {tp.downloadClearConfirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  ) : (
    // Main settings
    <div className={`pb-page${nightCls}`} dir={isRTL ? "rtl" : "ltr"}>
      <header className="pb-header">
        <button
          type="button"
          className="pb-close"
          onClick={() => (onClose ? onClose() : history.goBack())}
          aria-label={tp.closeLabel}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
        <h1 className="pb-title">{tp.title}</h1>
        <span className="pb-header-spacer" />
      </header>

      <div className="pb-body">
        <div className="pb-scroll">
        {playingLabel && (
          <div className={`pb-now-playing${nightCls}`}>
            <span>{playingLabel}</span>
            <button
              type="button"
              className="pb-mini-btn"
              onClick={() =>
                queue.state.isPlaying ? queue.pause() : queue.resume()
              }
            >
              {queue.state.isPlaying ? tp.pause : tp.resume}
            </button>
          </div>
        )}

        <section className="pb-section" {...tourAttr("viewer.playbackSheet.range")}>
          <h2 className={`pb-section-title${nightCls}`}>{tp.selectRange}</h2>
          <div className={`pb-card${nightCls}`}>
            <div className="pb-row">
              <label className={`pb-row-label${nightCls}`}>
                {tp.startingVerse}
              </label>
              {renderVersePicker(startVerse, (v) => pickVerses(v, endVerse))}
            </div>
            <div className="pb-row">
              <label className={`pb-row-label${nightCls}`}>
                {tp.endingVerse}
              </label>
              {renderVersePicker(endVerse, (v) => pickVerses(startVerse, v))}
            </div>
          </div>
        </section>

        <section className="pb-section" {...tourAttr("viewer.playbackSheet.reciter")}>
          <h2 className={`pb-section-title${nightCls}`}>{tp.reciter}</h2>
          <div className={`pb-card${nightCls}`}>
            <InlineSelect
              value={prefs.reciter}
              options={reciters}
              onChange={(v) => updatePref("reciter", v)}
              night={isNight}
              fullWidth
            />
            <button
              type="button"
              className={`pb-link-row${nightCls}`}
              onClick={() => setDownloadsOpen(true)}
              {...tourAttr("viewer.listenSheet.downloads")}
            >
              <span>{tp.manageDownloads}</span>
              <span className="pb-link-chev">{isRTL ? "‹" : "›"}</span>
            </button>
          </div>
        </section>

        <section className="pb-section" {...tourAttr("viewer.playbackSheet.speed")}>
          <h2 className="pb-section-title">{tp.playSpeed} / {tp.playEachVerse} / {tp.playTheRange}</h2>
          <div className="pb-card pb-card--controls">
            <div className="pb-ctrl-row">
              <span className="pb-ctrl-label">{tp.playSpeed}</span>
              {renderSpeedBtns()}
            </div>
            {renderRepeatStepper("repeatVerse", tp.playEachVerse)}
            {renderRepeatStepper("repeatRange", tp.playTheRange)}
            {renderGapBtns()}
          </div>
        </section>

        <section className="pb-section" {...tourAttr("viewer.playbackSheet.quick")}>
          <h2 className="pb-section-title">{tp.quickSelect}</h2>
          <div className={`pb-segmented pb-segmented--two-col${nightCls}`}>
            <button
              type="button"
              className={`pb-seg-btn${nightCls}${
                activeQuick === "page" ? " is-active" : ""
              }`}
              {...quickTap(() => setRangeToPage(currentPage))}
            >
              {tp.quickPage(num(currentPage))}
            </button>
            <button
              type="button"
              className={`pb-seg-btn${nightCls}${
                activeQuick === "fromPage" ? " is-active" : ""
              }`}
              {...quickTap(() => setRangeFromPage(currentPage))}
            >
              {tp.quickFromPage(num(currentPage))}
            </button>
            {surahPastPage !== null && (
              <button
                type="button"
                className={`pb-seg-btn${nightCls}${
                  activeQuick === "fromPageToSurahEnd" ? " is-active" : ""
                }`}
                {...quickTap(() => setRangeFromPageToSurahEnd(currentPage, surahPastPage))}
              >
                {tp.quickFromPageToSurahEnd(num(currentPage))}
              </button>
            )}
            {surahsOnPage.map((s) => (
              <button
                key={s}
                type="button"
                className={`pb-seg-btn${nightCls}${
                  activeQuick === `surah-${s}` ? " is-active" : ""
                }`}
                {...quickTap(() => {
                  setRangeToSurah(s);
                  setActiveQuick(`surah-${s}`);
                })}
              >
                {tp.quickSurah(
                  lang === "ar"
                    ? getSurahNameArabic(s)
                    : getSurahNameEnglish(s),
                )}
              </button>
            ))}
            <button
              type="button"
              className={`pb-seg-btn${nightCls}${
                activeQuick === "juz" ? " is-active" : ""
              }`}
              {...quickTap(() => setRangeToJuz(currentJuz))}
            >
              {tp.quickJuz(num(currentJuz))}
            </button>
            <button
              type="button"
              className={`pb-seg-btn${nightCls}${
                activeQuick === "hizb" ? " is-active" : ""
              }`}
              {...quickTap(() => setRangeToHizb(currentHizb))}
            >
              {tp.quickHizb(num(currentHizb))}
            </button>
            <button
              type="button"
              className={`pb-seg-btn${nightCls}${
                activeQuick === "rub" ? " is-active" : ""
              }`}
              {...quickTap(() => setRangeToRub(currentRub))}
            >
              {lang === "ar"
                ? `ربع ${toHindiNumbers(currentRub)}`
                : `Rub‛ ${currentRub}`}
            </button>
            <button
              type="button"
              className={`pb-seg-btn${nightCls}${
                activeQuick === "all" ? " is-active" : ""
              }`}
              {...quickTap(setRangeToAll)}
            >
              {tp.quickAll}
            </button>
            <button
              type="button"
              className={`pb-seg-btn pb-seg-btn--custom${nightCls}${
                activeQuick === "custom" ? " is-active" : ""
              }`}
              disabled={!customRange}
              {...quickTap(setRangeToCustom)}
            >
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
              </svg>
              <span>{customRange ? tp.quickCustom(formatRange(customRange)) : tp.quickCustomEmpty}</span>
            </button>
          </div>
        </section>
        </div>

        <div className="pb-footer">
          <button
            type="button"
            className="pb-cta"
            onClick={handleCta}
            disabled={queue.state.isLoading}
          >
            {ctaLabel}
          </button>
        </div>
      </div>
    </div>
  );

  if (onClose) return content;

  return (
    <IonPage>
      <IonContent>{content}</IonContent>
    </IonPage>
  );
};

export default PlaybackSettings;
