/**
 * AUDIO CACHE SERVICE
 *
 * Stores per-ayah recitation audio in the `audio` IndexedDB store keyed by
 * `${reciter}:${sura}:${aya}`. The Playback screen calls `getOrFetch` to
 * resolve a playable URL — when a blob is cached, we return an
 * object URL so `<audio>` plays instantly even offline; otherwise we fall
 * back to the streaming URL from `fetchAudioForAyah`.
 */

import { idb } from "../storage/idb.service";
import { fetchAudioForAyah } from "../data/quran.service";
import {
  usesFileCache,
  getWebPlayableUri,
  getNativeFileUri,
  ensureCachedFile,
  hasCachedFile,
  getCachedFileCountsPerSurah,
  countCachedFiles,
  deleteCachedSurahFiles,
  clearAllCachedFiles,
} from "./audio-file-cache.service";
import { isTracked } from "../sync/sync-state.service";
import { bootstrapResource } from "../sync/content-sync.service";

const STORE = "audio";

interface AudioRecord {
  id: string;
  blob: Blob;
  mime: string;
}

function key(reciter: string, sura: number, aya: number): string {
  return `${reciter}:${sura}:${aya}`;
}

/**
 * Bring a reciter under Content Sync the first time we keep audio for it.
 * Fire-and-forget: playback must never wait on this, and being offline here is
 * fine — the resource is tracked and the next successful run bootstraps it.
 */
function ensureRecitationTracked(reciter: string): void {
  const id = Number(reciter);
  if (!Number.isFinite(id)) return;
  isTracked("recitations", id)
    .then((tracked) => {
      if (!tracked) return bootstrapResource("recitations", id);
    })
    .catch(() => {});
}

export async function hasCached(
  reciter: string,
  sura: number,
  aya: number,
): Promise<boolean> {
  if (usesFileCache()) return hasCachedFile(reciter, sura, aya);
  const rec = await idb.get<AudioRecord>(STORE, key(reciter, sura, aya));
  return !!rec;
}

/**
 * Resolve the native file:// URI for a verse (downloading + caching if needed).
 * This is what the native player plays. In the apps only; throws on the web.
 */
export async function getNativeAudioUri(
  reciter: string,
  sura: number,
  aya: number,
  signal?: AbortSignal,
): Promise<string> {
  if (!usesFileCache()) {
    throw new Error("getNativeAudioUri needs the app");
  }
  return getNativeFileUri(reciter, sura, aya, signal);
}

export async function getCachedBlob(
  reciter: string,
  sura: number,
  aya: number,
): Promise<Blob | null> {
  const rec = await idb.get<AudioRecord>(STORE, key(reciter, sura, aya));
  return rec ? rec.blob : null;
}

/**
 * Returns a playable URL for the verse. Cached blobs become `blob:` URLs;
 * otherwise we return the streaming URL from the API. Callers should
 * `URL.revokeObjectURL` returned blob URLs when done — the queue does this
 * after each verse to avoid leaks.
 */
export async function getPlayableUrl(
  reciter: string,
  sura: number,
  aya: number,
): Promise<{ url: string; cached: boolean }> {
  const blob = await getCachedBlob(reciter, sura, aya);
  if (blob) {
    return { url: URL.createObjectURL(blob), cached: true };
  }
  const url = await fetchAudioForAyah(sura, aya, reciter);
  return { url, cached: false };
}

/**
 * Download a verse's audio and persist it. Returns true on success.
 * If a blob is already cached, returns true without refetching.
 */
export async function downloadAndCache(
  reciter: string,
  sura: number,
  aya: number,
  signal?: AbortSignal,
): Promise<boolean> {
  if (usesFileCache()) {
    await ensureCachedFile(reciter, sura, aya, signal);
    ensureRecitationTracked(reciter);
    return true;
  }
  if (await hasCached(reciter, sura, aya)) return true;
  const url = await fetchAudioForAyah(sura, aya, reciter);
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`audio download failed (${res.status})`);
  const blob = await res.blob();
  const rec: AudioRecord = {
    id: key(reciter, sura, aya),
    blob,
    mime: blob.type || "audio/mpeg",
  };
  await idb.put(STORE, rec);
  ensureRecitationTracked(reciter);
  return true;
}

/** Delete all saved audio, for every reciter. */
export async function clearAllCachedAudio(): Promise<void> {
  if (usesFileCache()) await clearAllCachedFiles();
  await idb.clear(STORE);
}

/** Saved verses across every reciter. */
export async function countCachedAudio(): Promise<number> {
  if (usesFileCache()) return countCachedFiles();
  return idb.count(STORE);
}

/** Delete one surah's saved audio for one reciter. */
export async function deleteCachedSurah(reciter: string, sura: number): Promise<void> {
  if (usesFileCache()) {
    await deleteCachedSurahFiles(reciter, sura);
    return;
  }
  const prefix = `${reciter}:${sura}:`;
  const keys = await idb.getAllKeys(STORE);
  await Promise.all(keys.filter((k) => k.startsWith(prefix)).map((k) => idb.delete(STORE, k)));
}

/**
 * Returns a map of sura → number of cached verses for the given reciter.
 * Scans only key strings (no blob data) so it's fast even with many entries.
 */
export async function getCachedCountsPerSurah(
  reciter: string,
): Promise<Record<number, number>> {
  if (usesFileCache()) return getCachedFileCountsPerSurah(reciter);
  const keys = await idb.getAllKeys(STORE);
  const prefix = `${reciter}:`;
  const counts: Record<number, number> = {};
  for (const k of keys) {
    if (!k.startsWith(prefix)) continue;
    const parts = k.split(":");
    if (parts.length !== 3) continue;
    const sura = parseInt(parts[1], 10);
    if (!isNaN(sura)) counts[sura] = (counts[sura] ?? 0) + 1;
  }
  return counts;
}

export async function deleteCached(
  reciter: string,
  sura: number,
  aya: number,
): Promise<void> {
  await idb.delete(STORE, key(reciter, sura, aya));
}

/**
 * Returns a blob URL for the verse. If it’s already cached, returns instantly;
 * otherwise downloads it first, caches it, then returns the blob URL.
 * Use this in the playback queue so that uncached verses are downloaded before
 * playback begins.
 */
export async function getCachedOrDownload(
  reciter: string,
  sura: number,
  aya: number,
  signal?: AbortSignal,
): Promise<string> {
  // In the apps, use the shared file cache. The returned URL is a capacitor:// URL the
  // WebView <audio> element can play; the SAME file is read by the native player via its
  // file:// path (see getNativeFileUri). One copy on disk, both engines share it.
  if (usesFileCache()) {
    return getWebPlayableUri(reciter, sura, aya, signal);
  }

  const blob = await getCachedBlob(reciter, sura, aya);
  if (blob) {
    return URL.createObjectURL(blob);
  }
  // Not cached → download, then cache
  const success = await downloadAndCache(reciter, sura, aya, signal);
  if (!success) {
    // Fallback: fetch the streaming URL directly if downloadAndCache fails
    const url = await fetchAudioForAyah(sura, aya, reciter);
    return url;
  }
  const newBlob = await getCachedBlob(reciter, sura, aya);
  if (newBlob) return URL.createObjectURL(newBlob);
  // Absolute last resort
  return fetchAudioForAyah(sura, aya, reciter);
}
