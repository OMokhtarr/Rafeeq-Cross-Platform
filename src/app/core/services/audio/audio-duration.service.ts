/**
 * AUDIO DURATION SERVICE
 *
 * Resolves accurate per-verse and total durations for a playback range from the Quran
 * Foundation API instead of probing downloaded audio files. Probing was unreliable on Android
 * (the WebView often never fires loadedmetadata for capacitor:// file URLs), which left the
 * duration bar's total wrong and growing one verse at a time.
 *
 * Two requests give every verse of a surah: the lengths of the verse files, and the timings on
 * the reciter's whole-surah recording. Neither is right for every verse (see bestDurationMs).
 * Results are cached per (reciter, verse) in IDB, so replays are instant and offline.
 *
 * Reciter id: the timestamp endpoint wants a CHAPTER-reciter id. For every reciter this
 * app ships, that id equals the ayah-recitation id we already store, so the stored id is
 * passed through. AUDIO_RECITER_ID_MAP overrides any reciter whose ids ever diverge.
 */

import { fetchAudioTimestamp, fetchChapterVerseDurations } from "../api/quran-data-provider";
import { idb } from "../storage/idb.service";

export interface VerseRef {
  sura: number;
  aya: number;
}

export interface RangeDurations {
  /** Per-verse durations in seconds, aligned to the input queue order (index → seconds). */
  perVerseSec: number[];
  /** Total range duration in seconds (sum of per-verse durations). */
  totalSec: number;
}

/**
 * Overrides for reciters whose chapter-reciter id differs from their ayah-recitation id.
 * Key = stored reciter id (ayah recitation id), value = chapter-reciter id for timestamps.
 * Empty today because the app's reciters share the same id in both id spaces.
 */
const AUDIO_RECITER_ID_MAP: Record<string, string> = {};

/**
 * The timestamp endpoint wants a NUMERIC reciter id, but some code paths (notably the Android
 * Auto browse tree / cold-start adopt) carry the reciter as a SLUG. If a slug slips through
 * (e.g. the queue was started from the car without an explicit numeric setReciter), map it to
 * the numeric id so duration lookups don't silently fail and leave the total at 0.
 */
const RECITER_SLUG_TO_ID: Record<string, string> = {
  // Car browse slugs
  "minshawi-murattal": "9",
  abdul_basit_murattal: "2",
  abdul_basit_mujawwad: "1",
  sudais: "3",
  shatri: "4",
  rifai: "5",
  husary: "6",
  alafasy: "7",
  // Legacy in-app settings slugs (strings.ts) — aliases in case a slug (not a numeric id) ever
  // reaches here; the timestamp endpoint needs numeric, so map them.
  afasy: "7",
  minshawi: "8", // Al-Minshawi Mujawwad
};

function chapterReciterId(reciterId: string): string {
  const numeric = RECITER_SLUG_TO_ID[reciterId] ?? reciterId;
  return AUDIO_RECITER_ID_MAP[numeric] ?? numeric;
}

// ─── IDB cache (meta store) ─────────────────────────────────────────────────────
// One record per (reciter, verse) holding the verse's duration in ms.

interface DurationRecord {
  key: string;
  ms: number;
}

function cacheKey(reciterId: string, sura: number, aya: number): string {
  return `verse-dur:${reciterId}:${sura}:${aya}`;
}

async function getCachedMs(
  reciterId: string,
  sura: number,
  aya: number,
): Promise<number | null> {
  try {
    const rec = await idb.get<DurationRecord>(
      "meta",
      cacheKey(reciterId, sura, aya),
    );
    return rec && rec.ms > 0 ? rec.ms : null;
  } catch {
    return null;
  }
}

function putCachedMs(
  reciterId: string,
  sura: number,
  aya: number,
  ms: number,
): Promise<unknown> {
  if (ms <= 0) return Promise.resolve();
  return idb
    .put("meta", { key: cacheKey(reciterId, sura, aya), ms })
    .catch(() => {});
}

/**
 * The best length of one verse. The verse files are what plays, so their lengths win, except for
 * the few the API lists at 3 or 6 times the real length, which the recording gives away. The same
 * rule as RafeeqSeek.bestDurations on Android.
 */
export function bestDurationMs(fileMs?: number, recordingMs?: number): number {
  if (!fileMs) return recordingMs ?? 0;
  return recordingMs && fileMs > recordingMs * 2 ? recordingMs : fileMs;
}

/** Look up and cache every verse of the surahs in [queue] that has a verse not cached yet. */
async function cacheMissingSurahs(reciterId: string, queue: VerseRef[], signal?: AbortSignal) {
  const cached = await Promise.all(queue.map((v) => getCachedMs(reciterId, v.sura, v.aya)));
  const suras = new Set(queue.filter((_, i) => cached[i] == null).map((v) => v.sura));
  for (const sura of suras) {
    if (signal?.aborted) return;
    const { files, recording } = await fetchChapterVerseDurations(chapterReciterId(reciterId), sura);
    await Promise.all(
      [...new Set([...files.keys(), ...recording.keys()])].map((key) =>
        putCachedMs(
          reciterId,
          sura,
          Number(key.split(":")[1]),
          bestDurationMs(files.get(key), recording.get(key)),
        ),
      ),
    );
  }
}

/** Max timestamp requests in flight at once (stays under the WebView's per-host limit). */
const DURATION_CONCURRENCY = 4;

// ─── Public API ─────────────────────────────────────────────────────────────────

/**
 * Resolve the duration of a single verse (seconds), using the IDB cache first and the
 * timestamp endpoint otherwise. Returns 0 if it can't be resolved.
 */
export async function getVerseDurationSec(
  reciterId: string,
  sura: number,
  aya: number,
  signal?: AbortSignal,
): Promise<number> {
  const cached = await getCachedMs(reciterId, sura, aya);
  if (cached != null) return cached / 1000;
  if (signal?.aborted) return 0;
  try {
    const r = await fetchAudioTimestamp(chapterReciterId(reciterId), {
      verseKey: `${sura}:${aya}`,
    });
    const ms = Math.max(0, r.timestampTo - r.timestampFrom);
    if (ms > 0) void putCachedMs(reciterId, sura, aya, ms);
    return ms / 1000;
  } catch {
    return 0;
  }
}

/**
 * Resolve per-verse + total durations for a whole playback range.
 *
 * Each surah's verses are looked up together; a verse that lookup didn't cover is then looked up
 * on its own.
 *
 * Always returns an array aligned to `queue`; unresolved verses are 0 (callers fall back
 * to the live ExoPlayer-reported duration for those).
 */
export async function getRangeDurations(
  reciterId: string,
  queue: VerseRef[],
  signal?: AbortSignal,
): Promise<RangeDurations> {
  const perVerseSec = new Array<number>(queue.length).fill(0);
  if (queue.length === 0) return { perVerseSec, totalSec: 0 };

  await cacheMissingSurahs(reciterId, queue, signal).catch(() => {});

  // Resolve every verse's duration cache-first, with bounded concurrency. Firing one
  // request per verse at once (up to 286 for a long surah) queues most of them behind the
  // WebView's per-host connection limit, where they hit the API client's request timeout
  // and trip its offline latch — which then blocks the audio URL lookups playback needs.
  let next = 0;
  const worker = async () => {
    while (next < queue.length && !signal?.aborted) {
      const i = next++;
      perVerseSec[i] = await getVerseDurationSec(
        reciterId,
        queue[i].sura,
        queue[i].aya,
        signal,
      );
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(DURATION_CONCURRENCY, queue.length) }, worker),
  );

  // Total is ALWAYS the sum of the selected verses' durations — i.e. range-relative. A
  // partial range (page / hizb / rub) shows only its own length, and the bar starts at
  // 0:00, never the whole-surah duration.
  const totalSec = perVerseSec.reduce((a, b) => a + b, 0);

  return { perVerseSec, totalSec };
}
