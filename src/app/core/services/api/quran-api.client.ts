/**
 * Quran Foundation Content API client.
 *
 * Auth model:
 *   - The token-broker (separate Cloudflare Worker) holds the OAuth client
 *     credentials and returns short-lived access tokens.
 *   - This client fetches a token from the broker, caches it in memory,
 *     and refreshes when a content call returns 401 OR when the cached
 *     token is within 60 s of expiry.
 *
 * Endpoint shapes reflect the live behavior of api.quran.foundation/content/api/v4
 * which mirrors the legacy /api/v4 on api.quran.com. If the prelive content
 * host turns out to differ, override REACT_APP_CONTENT_API_BASE in .env.local
 * — no code change needed.
 */

import type { VerseWord } from "../../../shared/models/verse.model";
import { idb } from "../storage/idb.service";
import { streamRecords } from "../sync/stream-records";
import { htmlToText } from "../../utils/html-text.util";

const TOKEN_BROKER_URL = process.env.REACT_APP_TOKEN_BROKER_URL ?? "";
const CONTENT_API_BASE =
  process.env.REACT_APP_CONTENT_API_BASE ??
  "https://apis.quran.foundation/content/api/v4";
const CLIENT_ID_HEADER = process.env.REACT_APP_QF_CLIENT_ID ?? "";

if (!TOKEN_BROKER_URL) {
  console.warn(
    "[quran-api] REACT_APP_TOKEN_BROKER_URL is not set — API calls will fail.",
  );
}
if (!CLIENT_ID_HEADER) {
  console.warn(
    "[quran-api] REACT_APP_QF_CLIENT_ID is not set — x-client-id header will be " +
      "omitted, which the QF API rejects with 403 (access denied).",
  );
}

// ─── Token cache ──────────────────────────────────────────────────────────────

interface TokenState {
  accessToken: string;
  /** Unix seconds. */
  expiresAt: number;
}

let tokenState: TokenState | null = null;
let tokenInflight: Promise<string> | null = null;

// ─── Timeouts & offline circuit breaker ──────────────────────────────────────

/**
 * Max wait for any single request. Without this a dead connection hangs on the
 * OS-level TCP timeout (30 s+ on Android), which is what made offline cold
 * start feel frozen. Long enough for a slow-but-real 3G handshake.
 */
const REQUEST_TIMEOUT_MS = 4000;

/**
 * Once a request fails for want of a network, every later call would rediscover
 * the same timeout one at a time. Latch that state so subsequent calls fail
 * instantly, and clear it when the browser reports connectivity is back.
 *
 * The latch also EXPIRES after OFFLINE_LATCH_MS. A single timeout is not proof
 * of being offline (e.g. a burst of parallel requests queued behind the
 * WebView's per-host connection limit), and the "online" event never fires if
 * the device never actually lost its connection — so an unbounded latch made
 * every later audio lookup fail until the app was restarted.
 */
const OFFLINE_LATCH_MS = 10000;
let offlineLatchedAt: number | null = null;

if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    offlineLatchedAt = null;
  });
}

function isOfflineLatched(): boolean {
  if (offlineLatchedAt === null) return false;
  if (Date.now() - offlineLatchedAt >= OFFLINE_LATCH_MS) {
    offlineLatchedAt = null;
    return false;
  }
  return true;
}

/** True when the failure means "no usable connection", not "server said no". */
function isNetworkFailure(err: unknown): boolean {
  return (
    err instanceof TypeError || // fetch's own "Failed to fetch"
    (err instanceof DOMException && err.name === "AbortError") ||
    (err instanceof QuranApiError && err.status === 0)
  );
}

/** Marks the client offline so later calls short-circuit instead of hanging. */
function markOffline(): void {
  offlineLatchedAt = Date.now();
}

/**
 * Best-guess connectivity, read-only.
 *
 * Same caveat as assertMaybeOnline(): only trustworthy in the negative. Used
 * by the cache-refresh policy to decide whether a stale entry can be
 * refreshed — never to decide whether cached content may be shown.
 */
export function isLikelyOffline(): boolean {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return true;
  }
  return isOfflineLatched();
}

/** Cheap pre-flight: skip the request entirely when we know it cannot succeed. */
function assertMaybeOnline(): void {
  // navigator.onLine is only trustworthy in the negative: false definitely
  // means no connection, while true merely means an interface exists (WiFi
  // with no internet, captive portal, dead mobile data all report true).
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new QuranApiOffline();
  }
  if (isOfflineLatched()) throw new QuranApiOffline();
}

/** fetch() that gives up after `ms` instead of hanging on a dead socket. */
async function timedFetch(
  url: string,
  init: RequestInit = {},
  ms = REQUEST_TIMEOUT_MS,
): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function getAccessToken(forceRefresh = false): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000);
  if (!forceRefresh && tokenState && tokenState.expiresAt - 60 > nowSec) {
    return tokenState.accessToken;
  }
  if (tokenInflight) return tokenInflight;

  assertMaybeOnline();

  tokenInflight = (async () => {
    let res: Response;
    try {
      res = await timedFetch(TOKEN_BROKER_URL, { method: "POST" });
    } catch (err) {
      // Timed out or could not reach the broker at all — treat as offline so
      // callers stop retrying and fall back to cached data straight away.
      if (isNetworkFailure(err)) {
        markOffline();
        throw new QuranApiOffline();
      }
      throw err;
    }
    if (!res.ok) {
      throw new QuranApiError(
        res.status,
        `token broker failed: ${await res.text()}`,
      );
    }
    const tok = (await res.json()) as {
      access_token: string;
      expires_in: number;
    };
    tokenState = {
      accessToken: tok.access_token,
      expiresAt: Math.floor(Date.now() / 1000) + tok.expires_in,
    };
    return tok.access_token;
  })();

  try {
    return await tokenInflight;
  } finally {
    tokenInflight = null;
  }
}

// ─── Errors ───────────────────────────────────────────────────────────────────

export class QuranApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "QuranApiError";
  }
}

/** Resource exists conceptually but isn't served by the current creds. */
export class QuranApiNotFound extends QuranApiError {
  constructor(message: string) {
    super(404, message);
    this.name = "QuranApiNotFound";
  }
}

/**
 * No usable network. Thrown without touching the wire, so callers that have an
 * offline fallback (IDB cache, bundled corpus) reach it immediately.
 */
export class QuranApiOffline extends QuranApiError {
  constructor() {
    super(0, "offline: no usable network connection");
    this.name = "QuranApiOffline";
  }
}

// ─── Generic fetch with retry ─────────────────────────────────────────────────

async function apiFetch<T>(
  path: string,
  query: Record<string, string | number | undefined>,
): Promise<T> {
  const url = new URL(CONTENT_API_BASE + path);
  for (const [k, v] of Object.entries(query)) {
    if (v !== undefined) url.searchParams.set(k, String(v));
  }
  if (process.env.NODE_ENV !== "production") {
    console.log("[quran-api]", url.toString());
  }

  assertMaybeOnline();

  let attempt = 0;
  let lastErr: unknown = null;

  while (attempt < 3) {
    attempt++;
    try {
      const token = await getAccessToken(attempt > 1);
      const res = await timedFetch(url.toString(), {
        headers: {
          accept: "application/json",
          authorization: `Bearer ${token}`,
          "x-auth-token": token,
          ...(CLIENT_ID_HEADER ? { "x-client-id": CLIENT_ID_HEADER } : {}),
        },
      });

      if (res.status === 401 && attempt === 1) {
        // Token expired/invalid → drop it and retry once with a fresh token.
        tokenState = null;
        continue;
      }
      if (res.status === 403) {
        // Access denied — almost always bad/missing client credentials. This is
        // not recoverable by retrying, so fail fast with a clear message.
        const body = await res.text();
        console.error(
          "[quran-api] 403 Forbidden — check x-client-id / token-broker client credentials.",
          body,
        );
        throw new QuranApiError(403, `access denied: ${body}`);
      }
      if (res.status >= 500 || res.status === 429) {
        // Server error / rate limit → exponential backoff, then retry.
        await sleep(250 * attempt * attempt);
        continue;
      }
      if (res.status === 404) {
        throw new QuranApiNotFound(await res.text());
      }
      if (!res.ok) {
        const body = await res.text();
        // QF returns 400 invalid_request when the token is missing/malformed —
        // treat it like 401 on the first attempt so we force-refresh and retry.
        if (
          res.status === 400 &&
          attempt === 1 &&
          body.includes("invalid_request")
        ) {
          tokenState = null;
          continue;
        }
        throw new QuranApiError(res.status, body);
      }
      return (await res.json()) as T;
    } catch (err) {
      lastErr = err;
      if (err instanceof QuranApiError && err.status < 500) throw err;
      // A timeout or "failed to fetch" means there is no usable connection —
      // retrying just pays the same wait again. Latch offline and give up now.
      if (isNetworkFailure(err)) {
        markOffline();
        throw new QuranApiOffline();
      }
      await sleep(250 * attempt * attempt);
    }
  }

  throw lastErr instanceof Error
    ? lastErr
    : new QuranApiError(0, "network failure");
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// ─── Public API: verses by page ───────────────────────────────────────────────

interface ApiWord {
  position: number;
  char_type_name: "word" | "end";
  text_uthmani?: string;
  code_v2?: string;
  v2_page?: number;
  line_number?: number;
  page_number?: number;
  translation?: { text?: string; language_name?: string };
  transliteration?: { text?: string; language_name?: string };
}

interface ApiVerse {
  id: number;
  verse_number: number;
  verse_key: string;
  text_uthmani?: string;
  page_number: number;
  juz_number: number;
  words: ApiWord[];
}

interface VersesByPageResponse {
  verses: ApiVerse[];
  pagination?: { total_records: number; total_pages: number };
}

export interface PageVerseDTO {
  sura: number;
  aya: number;
  text_uthmani: string;
  page: number;
  juz: number;
  words: VerseWord[];
}

export async function fetchVersesByPage(
  page: number,
  wordFields: string,
  mushafId?: number,
): Promise<PageVerseDTO[]> {
  const data = await apiFetch<VersesByPageResponse>(`/verses/by_page/${page}`, {
    words: "true",
    word_fields: wordFields,
    fields: "text_uthmani,page_number,juz_number",
    per_page: 50,
    mushaf: mushafId,
  });

  return data.verses.map((v) => {
    const [suraStr, ayaStr] = v.verse_key.split(":");
    const sura = parseInt(suraStr, 10);
    const aya = parseInt(ayaStr, 10);

    let text_uthmani = v.text_uthmani || "";
    if (!text_uthmani && v.words && v.words.length) {
      text_uthmani = v.words
        .filter((w) => w.char_type_name === "end")
        .map((w) => w.text_uthmani || "")
        .join(" ");
    }

    const words: VerseWord[] = v.words.map((w) => ({
      position: w.position,
      charType: w.char_type_name === "end" ? "word" : "end",
      text_uthmani: w.text_uthmani || "",
      codeV2: w.code_v2 || "",
      glyphPage: w.v2_page,
      lineNumber: w.line_number || 0,
      pageNumber: w.page_number || page,
      translation: w.translation?.text,
      transliteration: w.transliteration?.text,
    }));

    return {
      sura,
      aya,
      text_uthmani,
      page: v.page_number,
      juz: v.juz_number,
      words,
    };
  });
}

export async function fetchVersesByJuz(
  juz: number,
  wordFields?: string,
  mushafId?: number,
): Promise<PageVerseDTO[]> {
  const data = await apiFetch<VersesByPageResponse>(`/verses/by_juz/${juz}`, {
    words: "true",
    word_fields: wordFields,
    fields: "text_uthmani,page_number,juz_number",
    per_page: 300,
    mushaf: mushafId,
  });

  return data.verses.map((v) => {
    const [suraStr, ayaStr] = v.verse_key.split(":");
    const sura = parseInt(suraStr, 10);
    const aya = parseInt(ayaStr, 10);

    let text_uthmani = v.text_uthmani || "";
    if (!text_uthmani && v.words && v.words.length) {
      text_uthmani = v.words
        .filter((w) => w.char_type_name === "end")
        .map((w) => w.text_uthmani || "")
        .join(" ");
    }

    const words: VerseWord[] = (v.words ?? []).map((w) => ({
      position: w.position,
      charType: w.char_type_name === "end" ? "word" : "end",
      text_uthmani: w.text_uthmani || "",
      codeV2: w.code_v2 || "",
      glyphPage: w.v2_page,
      lineNumber: w.line_number || 0,
      pageNumber: w.page_number || 0,
      translation: w.translation?.text,
      transliteration: w.transliteration?.text,
    }));

    return {
      sura,
      aya,
      text_uthmani,
      page: v.page_number,
      juz: v.juz_number,
      words,
    };
  });
}

// ─── Pages lookup ─────────────────────────────────────────────────────────────
// GET /pages/lookup — authoritative page boundaries for a given mushaf layout.
//   - Scope with ONE of: chapter_number / juz_number / hizb_number /
//     rub_el_hizb_number / page_number, or a `from`+`to` verse-key range.
//   - `mushaf` selects the layout; boundaries differ between layouts, so it
//     should be the same id used to fetch the verses themselves.
//   - Returns `pages` keyed by page NUMBER AS A STRING, each carrying the
//     first/last verse key on that page.

export interface PageBoundary {
  page: number;
  firstVerseKey: string;
  lastVerseKey: string;
}

export interface PagesLookupResult {
  from: string;
  to: string;
  totalPages: number;
  pages: PageBoundary[];
}

export interface PagesLookupScope {
  chapterNumber?: number;
  juzNumber?: number;
  hizbNumber?: number;
  rubElHizbNumber?: number;
  pageNumber?: number;
  from?: string;
  to?: string;
}

interface ApiPagesLookupResponse {
  total_page?: number;
  lookup_range?: { from?: string; to?: string };
  pages?: Record<
    string,
    {
      first_verse_key?: string;
      last_verse_key?: string;
      from?: string;
      to?: string;
    }
  >;
}

export async function fetchPagesLookup(
  scope: PagesLookupScope,
  mushafId?: number,
): Promise<PagesLookupResult> {
  const data = await apiFetch<ApiPagesLookupResponse>("/pages/lookup", {
    chapter_number: scope.chapterNumber,
    juz_number: scope.juzNumber,
    hizb_number: scope.hizbNumber,
    rub_el_hizb_number: scope.rubElHizbNumber,
    page_number: scope.pageNumber,
    from: scope.from,
    to: scope.to,
    mushaf: mushafId,
  });

  const pages: PageBoundary[] = Object.entries(data.pages ?? {})
    .map(([pageStr, v]) => ({
      page: parseInt(pageStr, 10),
      firstVerseKey: v.first_verse_key ?? v.from ?? "",
      lastVerseKey: v.last_verse_key ?? v.to ?? "",
    }))
    .filter((p) => Number.isFinite(p.page))
    .sort((a, b) => a.page - b.page);

  return {
    from: data.lookup_range?.from ?? "",
    to: data.lookup_range?.to ?? "",
    totalPages: data.total_page ?? pages.length,
    pages,
  };
}

// ─── Chapters / Juzs ─────────────────────────────────────────────────────────
export async function fetchChapters(): Promise<any[]> {
  const data = await apiFetch<{ chapters: any[] }>("/chapters?language=en", {});
  return data.chapters;
}

export async function fetchJuzs(): Promise<any[]> {
  const data = await apiFetch<{ juzs: any[] }>("/juzs", {});
  return data.juzs;
}

// ─── Audio ────────────────────────────────────────────────────────────────────

interface AudioApiResponse {
  audio_file?: { audio_url?: string; url?: string };
  audio_files?: Array<{ audio_url?: string; url?: string }>;
  url?: string;
  audio_url?: string;
}

export async function fetchAudioForAyah(
  sura: number,
  aya: number,
  reciter: string, // now a numeric ID string
): Promise<string> {
  const verseKey = `${sura}:${aya}`;
  const reciterId = reciter; // no mapping needed, already an ID

  try {
    const data = await apiFetch<AudioApiResponse>(
      `/recitations/${encodeURIComponent(reciterId)}/by_ayah/${verseKey}`,
      {},
    );
    const url = pickAudioUrl(data);
    if (url) return url;
  } catch (err) {
    if (!(err instanceof QuranApiNotFound)) throw err;
  }

  const data = await apiFetch<AudioApiResponse>(
    `/ayah/${verseKey}/audio/${encodeURIComponent(reciterId)}`,
    {},
  );
  const url = pickAudioUrl(data);
  if (!url) throw new QuranApiError(0, "no audio_url in response");
  return url;
}

function pickAudioUrl(d: AudioApiResponse): string | null {
  const direct =
    d.audio_url ?? d.url ?? d.audio_file?.audio_url ?? d.audio_file?.url;
  if (direct) return absoluteAudioUrl(direct);
  const first = d.audio_files?.[0];
  if (first?.audio_url) return absoluteAudioUrl(first.audio_url);
  if (first?.url) return absoluteAudioUrl(first.url);
  return null;
}

export function absoluteAudioUrl(u: string): string {
  if (/^https?:\/\//i.test(u)) return u;
  // Protocol-relative (the API uses this for reciters hosted on the everyayah mirror).
  if (u.startsWith("//")) return `https:${u}`;
  return `https://verses.quran.foundation/${u.replace(/^\/+/, "")}`;
}

// ─── Audio timestamps ──────────────────────────────────────────────────────────
// GET /audio/reciters/{reciter_id}/timestamp
//   - reciter_id is a CHAPTER-reciter id (from /resources/chapter_reciters), NOT an
//     ayah-by-ayah recitation id. For the reciters this app ships, the two id spaces
//     happen to share the same numbers (AbdulBaset Murattal = 2, Minshawi = 9, Sudais
//     = 3, Husary = 6, Afasy = 7), so the stored numeric reciter id is passed straight
//     through. See AUDIO_RECITER_ID_MAP in audio-duration.service if that ever diverges.
//   - Scope with `chapter_number` (whole surah in ONE call) OR `verse_key` (one verse).
//   - Returns timestamps in MILLISECONDS on the reciter's full-surah timeline; a verse's
//     duration is `timestamp_to - timestamp_from`.
// Auth + 401/403/429/5xx handling is provided by apiFetch (the headers x-auth-token /
// authorization / x-client-id are injected on every request, token refresh on 401,
// exponential backoff on 429/5xx).

export interface AudioTimestampResult {
  timestampFrom: number;
  timestampTo: number;
}

interface AudioTimestampResponse {
  result?: { timestamp_from?: number; timestamp_to?: number };
  timestamp_from?: number;
  timestamp_to?: number;
}

export async function fetchAudioTimestamp(
  reciterId: string | number,
  scope: {
    chapterNumber?: number;
    verseKey?: string;
    verseId?: number;
    word?: number;
    wordFrom?: number;
    wordTo?: number;
  },
): Promise<AudioTimestampResult> {
  const data = await apiFetch<AudioTimestampResponse>(
    `/audio/reciters/${encodeURIComponent(String(reciterId))}/timestamp`,
    {
      chapter_number: scope.chapterNumber,
      verse_key: scope.verseKey,
      verse_id: scope.verseId,
      word: scope.word,
      word_from: scope.wordFrom,
      word_to: scope.wordTo,
    },
  );
  const r = data.result ?? data;
  const from = r.timestamp_from ?? 0;
  const to = r.timestamp_to ?? 0;
  return { timestampFrom: from, timestampTo: to };
}

/**
 * How long each verse of a surah is, in ms by "sura:aya": `files` for the separate verse files,
 * which is what plays, and `recording` for the reciter's whole-surah recording. One request each;
 * one that fails comes back empty.
 */
export async function fetchChapterVerseDurations(
  reciterId: string,
  sura: number,
): Promise<{ files: Map<string, number>; recording: Map<string, number> }> {
  const files = new Map<string, number>();
  const recording = new Map<string, number>();
  const readFiles = async () => {
    const data = await apiFetch<{
      audio_files?: { verse_key: string; duration?: number | null }[];
    }>(`/recitations/${encodeURIComponent(reciterId)}/by_chapter/${sura}`, {
      fields: "duration",
      per_page: 300,
    });
    // Whole seconds, rounded down: half of one keeps a long surah's total right.
    for (const f of data.audio_files ?? [])
      if (f.duration != null) files.set(f.verse_key, f.duration * 1000 + 500);
  };
  const readRecording = async () => {
    // From 10 up, a chapter-reciter id is not the same reciter as the recitation id.
    if (!(Number(reciterId) < 10)) return;
    const data = await apiFetch<{
      audio_file?: {
        timestamps?: { verse_key: string; timestamp_from: number; timestamp_to: number }[];
      };
    }>(`/chapter_recitations/${encodeURIComponent(reciterId)}/${sura}`, { segments: "true" });
    for (const t of data.audio_file?.timestamps ?? []) {
      const ms = t.timestamp_to - t.timestamp_from;
      if (ms > 0) recording.set(t.verse_key, ms);
    }
  };
  await Promise.allSettled([readFiles(), readRecording()]);
  return { files, recording };
}

// ─── Tafsir ───────────────────────────────────────────────────────────────────

export interface TafsirResource {
  id: string;
  name: string;
  authorName?: string;
  languageName?: string;
}

export interface TafsirText {
  verseKey: string;
  text: string;
}

interface ApiTafsirResourceItem {
  id?: number;
  name?: string;
  author_name?: string;
  language_name?: string;
  translated_name?: { name?: string; language_name?: string };
}

interface ApiTafsirResourcesResponse {
  tafsirs?: ApiTafsirResourceItem[];
}

export async function fetchTafsirResources(): Promise<TafsirResource[]> {
  const data = await apiFetch<ApiTafsirResourcesResponse>(
    "/resources/tafsirs",
    {},
  );
  return (data.tafsirs ?? []).map((r) => ({
    id: String(r.id ?? ""),
    name: r.translated_name?.name ?? r.name ?? String(r.id ?? ""),
    authorName: r.author_name,
    languageName: r.language_name ?? r.translated_name?.language_name,
  }));
}

const DEFAULT_TAFSIR_ID = "169"; // Ibn Kathir (en)

interface ApiTafsirResponse {
  tafsir?: {
    verse_key?: string;
    text?: string;
  };
}

export async function fetchTafsirForAyah(
  sura: number,
  aya: number,
  tafsirId?: string,
): Promise<TafsirText> {
  const verseKey = `${sura}:${aya}`;
  const id = tafsirId || DEFAULT_TAFSIR_ID;
  const data = await apiFetch<ApiTafsirResponse>(
    `/tafsirs/${encodeURIComponent(id)}/by_ayah/${verseKey}`,
    {},
  );
  const raw = data.tafsir?.text ?? "";
  return { verseKey, text: htmlToText(raw) };
}

// ─── Recitations (dynamic, cached in IDB) ────────────────────────────────────

export interface ApiRecitation {
  id: number;
  reciter_name: string;
  style?: string;
  translated_name?: { name?: string; language_name?: string };
}

interface RecitationsResponse {
  recitations: ApiRecitation[];
}

// The cache key is per-language: the API returns localized reciter names, so caching under a
// single key made the first-fetched language (usually English) stick for every later call,
// leaving the dropdown in English even in Arabic mode.
function recitationsIdbKey(language: string): string {
  return `recitations_v1_${language}`;
}

export async function fetchRecitations(
  language = "en",
): Promise<ApiRecitation[]> {
  const cacheKey = recitationsIdbKey(language);
  // 1. Try IDB cache first (works offline), scoped to THIS language.
  try {
    const cached = await idb.get<{ key: string; value: ApiRecitation[] }>(
      "meta",
      cacheKey,
    );
    if (cached?.value?.length) return cached.value;
  } catch {}

  // 2. Try network
  try {
    const data = await apiFetch<RecitationsResponse>("/resources/recitations", {
      language,
    });
    const list = data.recitations ?? [];
    if (list.length > 0) {
      // Persist to IDB (per-language) for offline use
      idb.put("meta", { key: cacheKey, value: list }).catch(() => {});
    }
    return list;
  } catch (err) {
    // 3. Network failed, check IDB one more time (may have been populated by another tab)
    try {
      const cached = await idb.get<{ key: string; value: ApiRecitation[] }>(
        "meta",
        cacheKey,
      );
      if (cached?.value?.length) return cached.value;
    } catch {}
    // 4. Return empty – caller will fall back to hardcoded list
    return [];
  }
}

// ─── Hizbs ────────────────────────────────────────────────────────────────────

interface ApiHizb {
  hizb_number: number;
  verse_mapping: Record<string, string>;
}

export async function fetchHizbs(): Promise<ApiHizb[]> {
  // QF v4 has returned this list under different keys across versions
  // ("hizbs" / "chapters_hizbs" / etc.); accept whichever array is present.
  const data = await apiFetch<Record<string, unknown>>("/hizbs", {});
  const arr =
    (data.hizbs as ApiHizb[]) ??
    (data.chapters_hizbs as ApiHizb[]) ??
    (Object.values(data).find((v) => Array.isArray(v)) as ApiHizb[]) ??
    [];
  return arr;
}

export async function fetchHizb(hizbNumber: number): Promise<ApiHizb | null> {
  try {
    const data = await apiFetch<{ hizb: ApiHizb }>(`/hizbs/${hizbNumber}`, {});
    return data.hizb ?? null;
  } catch (err) {
    if (err instanceof QuranApiNotFound) return null;
    throw err;
  }
}

// ─── Rub el‑Hizbs ─────────────────────────────────────────────────────────────

interface ApiRub {
  rub_el_hizb_number: number;
  verse_mapping: Record<string, string>;
}

/** Optional query parameters accepted by the rub' el-hizb endpoints. */
export interface RubElHizbParams {
  /** ISO language code for localized fields, e.g. "en", "ar". */
  language?: string;
  [key: string]: string | number | undefined;
}

/**
 * GET /rub_el_hizbs — list all rub' el-hizb.
 * Auth headers (x-auth-token, x-client-id) and 401/403/429 handling are applied
 * by the shared apiFetch. Accepts optional query parameters (e.g. language).
 */
export async function fetchRubElHizbs(
  params: RubElHizbParams = {},
): Promise<ApiRub[]> {
  // The QF v4 payload key for this list is "rub_el_hizbs" (not "rubs"); accept
  // any of the known key names, falling back to the first array in the object.
  const data = await apiFetch<Record<string, unknown>>("/rub_el_hizbs", params);
  const arr =
    (data.rub_el_hizbs as ApiRub[]) ??
    (data.rubs as ApiRub[]) ??
    (Object.values(data).find((v) => Array.isArray(v)) as ApiRub[]) ??
    [];
  return arr;
}

/**
 * GET /rub_el_hizbs/{id} — one rub' el-hizb by number (1..240).
 * Returns null on 404. Auth headers and 401/403/429 handling come from apiFetch.
 * Accepts optional query parameters (e.g. language).
 */
export async function fetchRubElHizb(
  rubNumber: number,
  params: RubElHizbParams = {},
): Promise<ApiRub | null> {
  try {
    const data = await apiFetch<Record<string, unknown>>(
      `/rub_el_hizbs/${rubNumber}`,
      params,
    );
    // Accept either the wrapped ("rub_el_hizb"/"rub") shape or a bare object.
    return (
      (data.rub_el_hizb as ApiRub) ??
      (data.rub as ApiRub) ??
      ((data as any).rub_el_hizb_number !== undefined ? (data as unknown as ApiRub) : null)
    );
  } catch (err) {
    if (err instanceof QuranApiNotFound) return null;
    throw err;
  }
}

// ─── Content Sync ─────────────────────────────────────────────────────────────

/** Exposed so callers can resolve the API's relative snapshot_url values. */
export const CONTENT_API_BASE_URL = CONTENT_API_BASE;

/**
 * One page of the sync feed. Returns the raw body — parsing lives in
 * parse-mutation.ts, the single wire boundary.
 *
 * `resources` is required by the endpoint; omitting it is a 422.
 */
export async function fetchSyncPage(params: {
  resources: string;
  bootstrap?: boolean;
  syncToken?: string;
  perPage?: number;
}): Promise<unknown> {
  return apiFetch<unknown>("/resources/sync", {
    resources: params.resources,
    bootstrap: params.bootstrap ? "true" : undefined,
    sync_token: params.syncToken,
    per_page: params.perPage,
  });
}

/**
 * A resource snapshot: every current row for one resource.
 *
 * Takes an absolute URL (from resolveSnapshotUrl) rather than a path, so it
 * cannot go through apiFetch. Payloads are large — a tafsir snapshot measured
 * ~11.8 MB — so the module's 4 s default timeout would abort every call.
 */
export async function fetchSnapshot(
  url: string,
  onBatch?: (records: unknown[]) => Promise<void>,
): Promise<{ records: unknown[]; syncSequence: number }> {
  assertMaybeOnline();

  let attempt = 0;
  let lastErr: unknown = null;

  while (attempt < 2) {
    attempt++;
    try {
      const token = await getAccessToken(attempt > 1);
      const res = await timedFetch(
        url,
        {
          headers: {
            accept: "application/json",
            authorization: `Bearer ${token}`,
            "x-auth-token": token,
            ...(CLIENT_ID_HEADER ? { "x-client-id": CLIENT_ID_HEADER } : {}),
          },
        },
        120000,
      );

      if (res.status === 401 && attempt === 1) {
        tokenState = null;
        continue;
      }
      if (!res.ok) {
        throw new QuranApiError(res.status, `snapshot failed: ${res.status}`);
      }
      if (onBatch) {
        // Streamed path: the caller maps and discards each batch, so the whole
        // decoded body is never resident. Used for the mushaf snapshot, which
        // decodes to ~22 MB — see stream-records.ts.
        let syncSequence = 0;
        for await (const batch of streamRecords(res)) {
          if (batch.syncSequence !== undefined) syncSequence = batch.syncSequence;
          if (batch.records.length) await onBatch(batch.records);
        }
        return { records: [], syncSequence };
      }

      const body = (await res.json()) as {
        records?: unknown[];
        sync_sequence?: number;
      };
      return {
        records: body.records ?? [],
        syncSequence: Number(body.sync_sequence ?? 0),
      };
    } catch (err) {
      lastErr = err;
      if (isNetworkFailure(err)) {
        markOffline();
        throw new QuranApiOffline();
      }
      if (attempt >= 2) throw err;
    }
  }
  throw lastErr ?? new QuranApiError(0, "snapshot failed");
}
