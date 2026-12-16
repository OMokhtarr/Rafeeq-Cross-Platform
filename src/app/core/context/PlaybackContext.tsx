import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  usePlaybackQueue,
  type PlaybackControls,
  type RepeatMode,
  type UsePlaybackQueueOptions,
  type VerseKey,
} from "../hooks/usePlaybackQueue";
import { DrivingMode } from "../services/native/driving-mode.plugin";
import {
  getSurahNameArabic,
  getSurahNameEnglish,
  getSurahNameIn,
  estimatePageForVerse,
} from "../services/data/metadata.service";
import { useLang } from "./LanguageContext";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";

const PlaybackContext = createContext<PlaybackControls | null>(null);

const DEFAULT_OPTS: UsePlaybackQueueOptions = {
  reciter: "minshawi-murattal",
  playbackRate: 1,
  repeatVerse: 1,
  repeatRange: "loop",
};

// A verse-end event younger than this was delivered before native's 1.5 s stall watchdog could
// fire, so it cannot be stale (margin left for clock jitter and bridge delay).
const FRESH_TRACK_END_MS = 1000;

// All 114 surahs for Android Auto's browse tree
const ALL_SURAHS = Array.from({ length: 114 }, (_, i) => ({
  number: i + 1,
  name: getSurahNameEnglish(i + 1),
  arabicName: getSurahNameArabic(i + 1),
}));

// Subset of popular reciters exposed in the car UI.
// Keys must match the reciter IDs your audio service uses.
// Bilingual labels (Arabic — English) so the car list reads the same on any phone language.
// Android Auto follows the PHONE'S system language, not the app's in-app language, so a single
// bilingual string is the reliable way to show both. Every reciter has a HEAD-verified public CDN
// folder (see RafeeqAudioUrls.kt RECITER_PATH). Duplicates carry their style (Murattal/Mujawwad).
// Keep in sync with RafeeqContentDefaults.kt.
const CAR_RECITERS = [
  { id: "minshawi-murattal", name: "المنشاوي (مرتل) — Al-Minshawi (Murattal)" },
  { id: "minshawi", name: "المنشاوي (مجود) — Al-Minshawi (Mujawwad)" },
  { id: "abdul_basit_murattal", name: "عبد الباسط (مرتل) — Abdul Basit (Murattal)" },
  { id: "abdul_basit_mujawwad", name: "عبد الباسط (مجود) — Abdul Basit (Mujawwad)" },
  { id: "sudais", name: "السديس — As-Sudais" },
  { id: "shatri", name: "الشاطري — Al-Shatri" },
  { id: "rifai", name: "الرفاعي — Ar-Rifai" },
  { id: "husary", name: "الحصري — Al-Husary" },
  { id: "alafasy", name: "العفاسي — Al-Afasy" },
];

// Keyed by BOTH the car slug AND the numeric recitation id, because the displayed reciter
// (currentReciterId) can be either: the in-app dropdown sets numeric ids, and the car→phone
// handoff now resolves to the numeric id too. Missing the numeric keys made the notification show
// the raw id (e.g. "7") as the reciter name.
const RECITER_DISPLAY_NAME: Record<string, string> = {
  "minshawi-murattal": "المنشاوي (مرتل) — Al-Minshawi (Murattal)",
  "9": "المنشاوي (مرتل) — Al-Minshawi (Murattal)",
  minshawi: "المنشاوي (مجود) — Al-Minshawi (Mujawwad)",
  "8": "المنشاوي (مجود) — Al-Minshawi (Mujawwad)",
  abdul_basit_murattal: "عبد الباسط (مرتل) — Abdul Basit (Murattal)",
  "2": "عبد الباسط (مرتل) — Abdul Basit (Murattal)",
  abdul_basit_mujawwad: "عبد الباسط (مجود) — Abdul Basit (Mujawwad)",
  "1": "عبد الباسط (مجود) — Abdul Basit (Mujawwad)",
  sudais: "السديس — As-Sudais",
  "3": "السديس — As-Sudais",
  shatri: "الشاطري — Al-Shatri",
  "4": "الشاطري — Al-Shatri",
  rifai: "الرفاعي — Ar-Rifai",
  "5": "الرفاعي — Ar-Rifai",
  husary: "الحصري — Al-Husary",
  "6": "الحصري — Al-Husary",
  alafasy: "العفاسي — Al-Afasy",
  "7": "العفاسي — Al-Afasy",
  // In the in-app catalog only (not offered in the car's reciter list).
  "10": "الشريم — Ash-Shuraym",
  "11": "الطبلاوي — At-Tablawi",
  "12": "الحصري (معلم) — Al-Husary (Muallim)",
};

// The car browse tree exposes reciters by SLUG (see CAR_RECITERS), but the audio API
// resolves verses by NUMERIC recitation id. Map the car's slug → numeric id so a surah
// selected from Android Auto resolves audio correctly (without this, fetchAudioForAyah
// gets the slug and 404s). Numbers verified against /resources/recitations.
// Car browse slug → numeric recitation id (from api.quran.com /resources/recitations). The audio
// API resolves verses by numeric id; without this the slug 404s.
const CAR_RECITER_SLUG_TO_ID: Record<string, string> = {
  "minshawi-murattal": "9",
  minshawi: "8",
  abdul_basit_murattal: "2",
  abdul_basit_mujawwad: "1",
  sudais: "3",
  shatri: "4",
  rifai: "5",
  husary: "6",
  alafasy: "7",
};

/**
 * Given a queue that is entirely within one surah, returns one {page, aya} marker
 * per Mushaf page that contains at least one verse from the queue.
 *
 * `aya` is the first queue aya on that page (used to compute the jump index).
 *
 * Rules:
 *  - Only produced when every verse in the queue belongs to the same surah.
 *  - The first marker always uses the queue's first aya (aya 1 of the surah or
 *    wherever the queue starts), even if the surah begins mid-page.
 *  - For subsequent pages, the aya is the first queue verse whose page number
 *    equals that page (i.e. the first aya of the surah that appears on that page).
 *  - Returns [] for single-page surahs or any multi-surah queue.
 */
function getQueuePageMarkers(
  queue: VerseKey[],
): Array<{ page: number; aya: number }> {
  if (queue.length === 0) return [];
  // Only show page navigation for single-surah queues
  const sura = queue[0].sura;
  if (queue.some((v) => v.sura !== sura)) return [];

  const markers: Array<{ page: number; aya: number }> = [];
  let lastPage = -1;

  for (const verse of queue) {
    const page = estimatePageForVerse(verse.sura, verse.aya);
    if (page !== lastPage) {
      markers.push({ page, aya: verse.aya });
      lastPage = page;
    }
  }

  // Single page — no navigation needed
  if (markers.length <= 1) return [];
  return markers;
}

/** Merge into the saved settings the playback sheet reads when it opens. */
function savePlaybackSettings(patch: { reciter?: string; playbackRate?: number }) {
  try {
    const raw = localStorage.getItem("rafiq_settings_v1");
    const base = raw ? JSON.parse(raw) : {};
    localStorage.setItem("rafiq_settings_v1", JSON.stringify({ ...base, ...patch }));
  } catch {}
}

/** "2:142,2:143" → [{sura: 2, aya: 142}, {sura: 2, aya: 143}] */
function parseVerseKeys(keys: string): VerseKey[] {
  return keys.split(",").map((key) => {
    const [sura, aya] = key.split(":").map(Number);
    return { sura, aya };
  });
}

/** A repeat as native reads it: a count, or -1 for endless. */
const nativeRepeat = (mode: RepeatMode): number => (mode === "loop" ? -1 : mode);

/** The repeats native goes on by when it plays without this brain, to see whether it heard them. */
const repeatsOf = (q: PlaybackControls): string =>
  `${nativeRepeat(q.getRepeatVerse())}/${q.getRangeRemainingPasses()}`;

export const PlaybackProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  // Refs the onQueueEnded callback reads (defined before usePlaybackQueue so the option
  // can reference them; assigned to real values further down).
  const activeQueueRef = useRef<VerseKey[]>([]);
  const queueRef = useRef<ReturnType<typeof usePlaybackQueue> | null>(null);

  // Auto-play the NEXT surah when the current one finishes and the user is NOT looping it.
  // Returns true if it started the next surah (so the hook doesn't stop). Stops after 114.
  const handleQueueEnded = React.useCallback((): boolean => {
    const q = queueRef.current;
    const aq = activeQueueRef.current;
    if (!q || aq.length === 0) return false;
    // Only meaningful for a single-surah queue (the normal case for surah playback).
    const sura = aq[0].sura;
    if (aq.some((v) => v.sura !== sura)) return false;
    const nextSura = sura + 1;
    if (nextSura > 114) return false; // after An-Nas, stop
    const count = SURAH_VERSE_COUNTS[nextSura] ?? 0;
    if (count <= 0) return false;
    const nextQueue: VerseKey[] = Array.from({ length: count }, (_, i) => ({
      sura: nextSura,
      aya: i + 1,
    }));
    q.start(nextQueue).catch(() => {});
    return true;
  }, []);

  // The surah on the playback card and in the car is named in the app's language.
  const { lang } = useLang();
  const queue = usePlaybackQueue({ ...DEFAULT_OPTS, onQueueEnded: handleQueueEnded, lang });
  const listenerRef = useRef<{ remove: () => void } | null>(null);
  // The apps play natively, with a media card and the car (Android Auto, CarPlay). The website
  // plays through <audio> with the Media Session API.
  const hasNativePlayer = Capacitor.isNativePlatform();
  const [currentReciterId, setCurrentReciterId] = useState(
    DEFAULT_OPTS.reciter,
  );
  // Whether repeat-page mode is toggled on by the user
  const [repeatPageEnabled, setRepeatPageEnabled] = useState(false);
  const repeatPageEnabledRef = useRef(false);
  // Sessions taken over from the native player, which may be on another page than this brain was.
  const [adoptions, setAdoptions] = useState(0);
  // Cached page markers for the current queue (recomputed only when queue identity changes)
  const pageMarkersCache = useRef<{
    firstAya: number;
    lastAya: number;
    len: number;
    markers: Array<{ page: number; aya: number }>;
  } | null>(null);
  // Tracks whether anything is currently loaded so "play" from a cold car start falls back to start()
  const currentVerseRef = useRef<string | null>(null);
  // (activeQueueRef and queueRef are declared above so handleQueueEnded can reference them.)
  const setCurrentReciterIdRef = useRef(setCurrentReciterId);
  useEffect(() => {
    queueRef.current = queue;
  });
  useEffect(() => {
    setCurrentReciterIdRef.current = setCurrentReciterId;
  });
  useEffect(() => {
    repeatPageEnabledRef.current = repeatPageEnabled;
  }, [repeatPageEnabled]);

  // Keep activeQueueRef and currentVerseRef current so listener closures always see the latest state
  useEffect(() => {
    activeQueueRef.current = queue.queue;
  }, [queue.queue]);
  useEffect(() => {
    currentVerseRef.current = queue.state.currentVerse;
  }, [queue.state.currentVerse]);

  // Push content tree once on mount so Android Auto can browse reciters/surahs
  useEffect(() => {
    if (!hasNativePlayer) return;
    DrivingMode.setContentTree({
      reciters: CAR_RECITERS,
      surahs: ALL_SURAHS,
    }).catch(() => {});
  }, [hasNativePlayer]);

  // When repeat-page is enabled and the current verse changes, recompute the page
  // range (first..last queue index for the current page) and push it to the hook.
  // Also clears the range when the toggle is turned off.
  //
  // Depends on `setRepeatPageRange` (a stable useCallback), NOT the whole `queue`
  // object — `queue` is a fresh object literal every render, and depending on it
  // here re-fired this effect on every render → setRepeatPageRange → setState →
  // re-render → loop (the "Maximum update depth exceeded" warning).
  const setRepeatPageRange = queue.setRepeatPageRange;
  useEffect(() => {
    const q = activeQueueRef.current;
    const currentVerse = currentVerseRef.current;
    if (!repeatPageEnabled || q.length === 0 || !currentVerse) {
      setRepeatPageRange(null);
      return;
    }
    const suraNum = parseInt(currentVerse.split(":")[0], 10);
    const ayaNum = parseInt(currentVerse.split(":")[1], 10);
    if (isNaN(suraNum) || isNaN(ayaNum)) {
      setRepeatPageRange(null);
      return;
    }
    const currentPage = estimatePageForVerse(suraNum, ayaNum);
    let first = -1;
    let last = -1;
    for (let i = 0; i < q.length; i++) {
      const p = estimatePageForVerse(q[i].sura, q[i].aya);
      if (p === currentPage) {
        if (first === -1) first = i;
        last = i;
      } else if (first !== -1) {
        break;
      }
    }
    if (first !== -1) {
      setRepeatPageRange({ first, last });
    }
  }, [repeatPageEnabled, setRepeatPageRange, adoptions]);

  // Latest position, read inside the sync push WITHOUT being a dependency. We seed the
  // notification's position only on verse/play-pause/duration changes (and explicit seeks);
  // Android's PlaybackStateCompat interpolates the seconds in between (STATE_PLAYING +
  // speed 1f). Pushing a fresh position every second instead would (a) be redundant with
  // the native interpolation and (b) fight the user while they drag the notification's seek
  // scrubber, snapping the thumb back to the playing position ("moves right and left").
  const latestPositionMsRef = useRef(0);
  // The repeats native was last told of. Changing one in the playback sheet pushes nothing by itself.
  const pushedRepeatsRef = useRef("");
  useEffect(() => {
    latestPositionMsRef.current = queue.state.positionMs;
  }, [queue.state.positionMs]);

  // Push the current playback state to the native notification / Android Auto. When
  // `positionOverride` is given (a seek), that exact position is sent instead of the
  // last live position, so the scrubber settles where the user dropped it.
  const pushPlaybackState = React.useCallback(
    (positionOverride?: number) => {
      if (!hasNativePlayer) return;
      const { currentVerse, isPlaying, durationMs, repeatPageActive } =
        queue.state;
      const positionMs = positionOverride ?? latestPositionMsRef.current;
      const verseKey = currentVerse ?? "";
      let surahName = "";
      let suraNum = NaN;
      if (verseKey) {
        suraNum = parseInt(verseKey.split(":")[0], 10);
        if (!isNaN(suraNum)) surahName = getSurahNameIn(suraNum, lang);
      }
      const ayaNum = verseKey ? parseInt(verseKey.split(":")[1], 10) : NaN;

      // Recompute page markers only when the queue identity changes
      let pageMarkers: Array<{ page: number; aya: number }> | undefined;
      const q = queue.queue;
      if (q.length > 0) {
        const firstAya = q[0].aya;
        const lastAya = q[q.length - 1].aya;
        const len = q.length;
        const cached = pageMarkersCache.current;
        if (
          !cached ||
          cached.firstAya !== firstAya ||
          cached.lastAya !== lastAya ||
          cached.len !== len
        ) {
          const markers = getQueuePageMarkers(q);
          pageMarkersCache.current = { firstAya, lastAya, len, markers };
          pageMarkers = markers;
        }
      }

      const currentPage =
        !isNaN(suraNum) && !isNaN(ayaNum)
          ? estimatePageForVerse(suraNum, ayaNum)
          : 0;

      pushedRepeatsRef.current = repeatsOf(queue);
      DrivingMode.updatePlaybackState({
        isPlaying,
        surahName,
        verseKey,
        // Read from the queue: it's the reciter actually playing, however it was chosen.
        reciterName: RECITER_DISPLAY_NAME[queue.getReciter()] ?? queue.getReciter(),
        positionMs,
        durationMs,
        pageMarkers,
        currentPage,
        repeatPageActive,
        // Range info so a native stall fallback (screen locked / app backgrounded) continues the
        // SELECTED RANGE and stops/loops at its end, instead of running past it into the surah.
        queueIndex: queue.state.currentIndex,
        queueLength: queue.queue.length,
        rangeLoops: queue.getRepeatRange() === "loop",
        // Remaining full passes for a finite Nx range (-1 = loop), so native stops after exactly N.
        rangeRemainingPasses: queue.getRangeRemainingPasses(),
        repeatVerse: nativeRepeat(queue.getRepeatVerse()),
        // Current speed, so the car's speed-button label follows an in-app speed change.
        speed: queue.getPlaybackRate(),
      }).catch(() => {});
    },
    [hasNativePlayer, currentReciterId, queue.queue, queue.state, lang],
  );

  // Always-current reference to pushPlaybackState. Both the sync effect and the seek
  // handler call through this ref so neither has to list pushPlaybackState as a dependency
  // — pushPlaybackState changes on every queue.state update, and depending on it would
  // re-fire the sync effect every second (the exact per-tick push we're avoiding).
  const pushSeekedPositionRef = useRef(pushPlaybackState);
  useEffect(() => {
    pushSeekedPositionRef.current = pushPlaybackState;
  }, [pushPlaybackState]);

  // Sync the notification on verse/play-pause/duration changes (NOT on every position tick).
  // Nothing is pushed until this brain has a session: native may still hold one from before the app
  // was closed, and this brain's defaults would erase its speed, repeat and range-pass state.
  const hasSessionRef = useRef(false);
  useEffect(() => {
    if (queue.state.currentVerse) hasSessionRef.current = true;
    if (!hasSessionRef.current) return;
    pushSeekedPositionRef.current();
  }, [
    hasNativePlayer,
    currentReciterId,
    queue.queue,
    queue.state.isPlaying,
    queue.state.currentVerse,
    queue.state.durationMs,
    queue.state.repeatPageActive,
    // A language switch renames the surah on the card and in the car.
    lang,
  ]);

  // Listen for car control events (play/pause/next/prev/selectSurah).
  // Registered once on mount — uses stable refs so re-renders don't tear down
  // and re-register the listener (which caused the handler to be silently removed).
  useEffect(() => {
    if (!hasNativePlayer) return;

    DrivingMode.addListener("carAction", (event) => {
      const q = queueRef.current;
      if (!q) return;
      // Native is playing this reciter (a car slug OR a numeric id, whichever was persisted). Resolve
      // it to the numeric recitation id and use it for audio, display and the saved setting, so
      // opening the app or its playback sheet can't switch to a different voice.
      const adoptReciter = (reciter: string) => {
        const numericId = CAR_RECITER_SLUG_TO_ID[reciter] ?? reciter;
        q.setReciter(numericId);
        setCurrentReciterIdRef.current(numericId);
        if (/^\d+$/.test(numericId)) savePlaybackSettings({ reciter: numericId });
      };
      switch (event.action) {
        case "play":
          if (currentVerseRef.current) {
            // Something is already loaded — just resume
            q.resume().catch(() => {});
          } else {
            // Cold start from Android Auto: nothing loaded yet, start the queue.
            // If no queue exists either (e.g. app just opened), default to Al-Fatiha.
            const coldQueue =
              activeQueueRef.current.length > 0
                ? activeQueueRef.current
                : Array.from({ length: 7 }, (_, i) => ({ sura: 1, aya: i + 1 }));
            // `aya` carries the index ExoPlayer is already playing on cold start, so the
            // brain adopts that position instead of restarting from the beginning.
            const startIdx =
              event.aya != null && event.aya >= 0 && event.aya < coldQueue.length
                ? event.aya
                : 0;
            if (startIdx > 0) {
              q.startAt(coldQueue, startIdx).catch(() => {});
            } else {
              q.start(coldQueue).catch(() => {});
            }
          }
          break;
        case "pause":
          q.pause();
          break;
        case "next":
          q.next();
          break;
        case "prev":
          q.prev();
          break;
        case "stop":
          q.stop();
          break;
        case "adoptNative": {
          // The app was closed and reopened while native kept playing: continue that exact
          // session (range, verse, reciter, repeat, speed) instead of starting anything.
          if (!event.verses) break;
          if (event.reciter) adoptReciter(event.reciter);
          if (event.speed != null && event.speed > 0) {
            q.setPlaybackRate(event.speed);
            savePlaybackSettings({ playbackRate: event.speed });
          }
          const remainingPasses = event.rangeRemainingPasses ?? -1;
          const repeatRange =
            remainingPasses < 0 ? "loop" : Math.max(1, remainingPasses);
          const repeatVerse: RepeatMode | undefined =
            event.repeatVerse == null ? undefined : event.repeatVerse < 0 ? "loop" : event.repeatVerse;
          const verses = parseVerseKeys(event.verses);
          const index = event.aya ?? 0;
          if (event.started === false) {
            // The closed app had chosen this queue but never reached its first verse (the audio
            // is its bismillah or the previous queue), so there's no position to keep: start it.
            q.setRepeatRange(repeatRange);
            if (repeatVerse != null) q.setRepeatVerse(repeatVerse);
            const begin = index > 0 ? q.startAt(verses, index) : q.start(verses);
            begin.catch(() => {});
            break;
          }
          q.adoptNative({
            queue: verses,
            index,
            positionMs: event.positionMs ?? 0,
            playing: event.playing ?? false,
            repeatRange,
            needsUrls: event.needsUrls ?? false,
            replace: event.replace,
            repeatVerse,
            versePlay: event.versePlay,
          });
          if (event.repeatPageActive || event.replace) setRepeatPageEnabled(event.repeatPageActive ?? false);
          setAdoptions((n) => n + 1);
          break;
        }
        case "selectSurah": {
          if (event.surah == null) break;
          const surahNum = event.surah;
          const count = SURAH_VERSE_COUNTS[surahNum] ?? 7;
          const verseQueue: VerseKey[] = Array.from(
            { length: count },
            (_, i) => ({
              sura: surahNum,
              aya: i + 1,
            }),
          );
          if (event.reciter) adoptReciter(event.reciter);
          // `aya` carries the cold-list index the native player is already on. When the brain
          // wakes up later (e.g. the user opens the phone app after selecting in the car), adopt
          // that position via startAt() so playback continues from where the car is — NOT a
          // restart from verse 1. Falls back to start() only for a genuine fresh selection.
          const adoptIdx =
            event.aya != null && event.aya > 0 && event.aya < verseQueue.length
              ? event.aya
              : 0;
          if (adoptIdx > 0) {
            q.startAt(verseQueue, adoptIdx).catch(() => {});
          } else {
            q.start(verseQueue).catch(() => {});
          }
          break;
        }
        case "jumpToAya": {
          if (event.aya == null) break;
          const targetAya = event.aya;
          const targetIndex = activeQueueRef.current.findIndex(
            (v) => v.aya === targetAya && (event.surah == null || v.sura === event.surah),
          );
          if (targetIndex !== -1) q.jumpToIndex(targetIndex);
          break;
        }
        case "replayPage": {
          // Toggle repeat-page mode on/off
          const next = !repeatPageEnabledRef.current;
          setRepeatPageEnabled(next);
          break;
        }
        case "seekTo": {
          if (event.positionMs == null) break;
          const seekPos = event.positionMs;
          q.seekToMs(seekPos);
          // Immediately re-seed the notification's position to the seeked spot. The sync
          // effect doesn't fire on a same-verse position change (it intentionally omits
          // positionMs from its deps to avoid fighting the scrubber), so without this the
          // notification thumb would snap back to where playback was before the seek.
          pushSeekedPositionRef.current(seekPos);
          break;
        }
        case "setSpeed": {
          // The car's speed button cycled the playback speed. Native already applied it to the
          // ExoPlayer output; here we keep the JS brain's rate in sync and persist it so the
          // in-app speed control shows the same value next time it opens. The rate is carried in
          // positionMs as (speed × 1000) since CarActionEvent has no dedicated speed field.
          if (event.positionMs == null) break;
          const rate = event.positionMs / 1000;
          if (rate <= 0) break;
          q.setPlaybackRate(rate);
          savePlaybackSettings({ playbackRate: rate });
          break;
        }
        case "nativeTrackEnded": {
          // Immediately tell native we're alive (before any async verse resolution below), so its
          // stall watchdog doesn't self-advance the persisted queue just because the next verse's
          // download is slow — which made playback jump to a different range on uncached pages.
          // An event delivered well inside native's stall timeout (1.5 s) can't have been handled by
          // its watchdog yet, so advance right away — no bridge round-trip between verses.
          const ageMs = event.sentAtMs ? Date.now() - event.sentAtMs : Infinity;
          if (ageMs < FRESH_TRACK_END_MS) {
            DrivingMode.ackTrackEnded().catch(() => {});
            q.notifyTrackEnded();
            break;
          }
          // A late event sat queued while the WebView was frozen. The ack tells us if it is STALE:
          // native's watchdog already handled this verse-end (continued or finished the range).
          // Acting on it would replay a range that already stopped, so re-sync to native instead.
          DrivingMode.ackTrackEnded()
            .then((r) => {
              if (r?.stale) q.syncFromNative({ afterStall: true }).catch(() => {});
              else q.notifyTrackEnded();
            })
            // The native ExoPlayer finished the current verse. Let the brain apply
            // repeat/range/page logic and feed the next verse.
            .catch(() => q.notifyTrackEnded());
          break;
        }
        case "nativePosition": {
          // Live position tick from ExoPlayer: positionMs is per-verse, durationMs is
          // the current verse's duration, and `surah` carries the track index this tick
          // belongs to (so the brain can drop stale ticks after a jump).
          q.notifyNativePosition(
            event.positionMs ?? 0,
            event.durationMs ?? 0,
            event.surah ?? -1,
          );
          break;
        }
        case "nativePlaying":
          // ExoPlayer's actual play/pause state changed (e.g. paused from the
          // notification). Sync the in-app play/pause button. surah: 1=playing, 0=paused.
          q.notifyNativePlaying(event.surah === 1);
          break;
        case "nativeIntroEnded":
          // Handled by the one-time listener in nativeBismillahIntro; ignore here.
          break;
      }
    })
      .then((handle) => {
        listenerRef.current = handle;
        // Tell native the listener is live. If a car event arrived before JS was
        // ready (cold launch), native queued it — jsReady() flushes it now.
        DrivingMode.jsReady().catch(() => {});
      })
      .catch(() => {});

    return () => {
      listenerRef.current?.remove();
      listenerRef.current = null;
    };
  }, [hasNativePlayer]);

  // On app resume (phone unlocked / brought back to foreground), the native player may have
  // advanced the range while the WebView was frozen. Re-sync the brain to native's actual
  // position so playback continues from where it IS now — not where it was when locked.
  useEffect(() => {
    if (!hasNativePlayer) return;
    let handle: { remove: () => void } | null = null;
    // Fire on both the Capacitor app resume and the WebView becoming visible; syncFromNative is
    // idempotent (no-ops when native isn't driving), so double-firing is harmless.
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        queueRef.current?.syncFromNative().catch(() => {});
      } else if (hasSessionRef.current) {
        // About to be suspended, and the native player plays on by the repeats it last heard of.
        // Android takes the whole state from any push, and may have moved on from this brain's verse
        // (paused behind the lock screen), so it only hears of a repeat that really changed.
        const q = queueRef.current;
        const changed = q?.state.currentVerse && repeatsOf(q) !== pushedRepeatsRef.current;
        if (changed || Capacitor.getPlatform() === "ios") pushSeekedPositionRef.current();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    CapApp.addListener("resume", () => {
      queueRef.current?.syncFromNative().catch(() => {});
    })
      .then((h) => {
        handle = h;
      })
      .catch(() => {});
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      handle?.remove();
    };
  }, [hasNativePlayer]);

  return (
    <PlaybackContext.Provider value={queue}>
      {children}
    </PlaybackContext.Provider>
  );
};

export function usePlayback(): PlaybackControls {
  const ctx = useContext(PlaybackContext);
  if (!ctx) throw new Error("usePlayback must be used inside PlaybackProvider");
  return ctx;
}

// Static verse counts per surah (1-indexed). Source: standard Quran.
const SURAH_VERSE_COUNTS: Record<number, number> = {
  1: 7,
  2: 286,
  3: 200,
  4: 176,
  5: 120,
  6: 165,
  7: 206,
  8: 75,
  9: 129,
  10: 109,
  11: 123,
  12: 111,
  13: 43,
  14: 52,
  15: 99,
  16: 128,
  17: 111,
  18: 110,
  19: 98,
  20: 135,
  21: 112,
  22: 78,
  23: 118,
  24: 64,
  25: 77,
  26: 227,
  27: 93,
  28: 88,
  29: 69,
  30: 60,
  31: 34,
  32: 30,
  33: 73,
  34: 54,
  35: 45,
  36: 83,
  37: 182,
  38: 88,
  39: 75,
  40: 85,
  41: 54,
  42: 53,
  43: 89,
  44: 59,
  45: 37,
  46: 35,
  47: 38,
  48: 29,
  49: 18,
  50: 45,
  51: 60,
  52: 49,
  53: 62,
  54: 55,
  55: 78,
  56: 96,
  57: 29,
  58: 22,
  59: 24,
  60: 13,
  61: 14,
  62: 11,
  63: 11,
  64: 18,
  65: 12,
  66: 12,
  67: 30,
  68: 52,
  69: 52,
  70: 44,
  71: 28,
  72: 28,
  73: 20,
  74: 56,
  75: 40,
  76: 31,
  77: 50,
  78: 40,
  79: 46,
  80: 42,
  81: 29,
  82: 19,
  83: 36,
  84: 25,
  85: 22,
  86: 17,
  87: 19,
  88: 26,
  89: 30,
  90: 20,
  91: 15,
  92: 21,
  93: 11,
  94: 8,
  95: 8,
  96: 19,
  97: 5,
  98: 8,
  99: 8,
  100: 11,
  101: 11,
  102: 8,
  103: 3,
  104: 9,
  105: 5,
  106: 4,
  107: 7,
  108: 3,
  109: 6,
  110: 3,
  111: 5,
  112: 4,
  113: 5,
  114: 6,
};
