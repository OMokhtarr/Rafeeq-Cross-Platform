/**
 * AUDIO FILE CACHE (Android and iOS)
 *
 * In the apps, verse audio is stored ONCE on the device filesystem under
 * `quran-audio/{reciter}_{sura}_{aya}.mp3`. Both playback engines read this single copy:
 *   - The native player (ExoPlayer, or AVPlayer on iOS) reads the `file://` path directly.
 *   - The in-app JS <audio> element reads it via Capacitor.convertFileSrc(), which
 *     yields a `capacitor://localhost/_capacitor_file_...` URL the WebView can play
 *     without copying bytes into a blob.
 *
 * This avoids the duplicate-file problem: there is exactly one MP3 per verse on disk,
 * shared by the phone player and the car. The website uses the IndexedDB blob cache in
 * audio-cache.service.ts.
 */

import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { fetchAudioForAyah } from "../data/quran.service";

const DIR = "quran-audio";

/** True in the apps, where the shared file cache is used. */
export function usesFileCache(): boolean {
  return Capacitor.isNativePlatform();
}

// iOS: not the Documents folder, which the Files app shows and iCloud backs up. The native player
// finds and adds files here by itself (RecitationFiles.swift).
const directory = () =>
  Capacitor.getPlatform() === "ios" ? Directory.LibraryNoCloud : Directory.Data;

// Reciter ids can contain characters that are awkward in filenames; keep it simple
// and deterministic by replacing anything non-alphanumeric.
function safeReciterName(reciter: string): string {
  return reciter.replace(/[^a-zA-Z0-9_-]/g, "_");
}

function fileName(reciter: string, sura: number, aya: number): string {
  return `${DIR}/${safeReciterName(reciter)}_${sura}_${aya}.mp3`;
}

// `{reciter}_{sura}_{aya}.mp3`. The reciter part may itself hold "_", so the sura and aya are
// read from the end.
const FILE_NAME = /^(.+)_(\d+)_(\d+)\.mp3$/;

interface CachedFile {
  name: string;
  reciter: string;
  sura: number;
}

/** Every verse file in the cache. No folder yet means nothing has been saved. */
async function listCachedFiles(): Promise<CachedFile[]> {
  let names: string[];
  try {
    const { files } = await Filesystem.readdir({ path: DIR, directory: directory() });
    names = files.map((f) => f.name);
  } catch {
    return [];
  }
  const out: CachedFile[] = [];
  for (const name of names) {
    const m = FILE_NAME.exec(name);
    if (m) out.push({ name, reciter: m[1], sura: parseInt(m[2], 10) });
  }
  return out;
}

/** Sura → number of saved verses, for one reciter. */
export async function getCachedFileCountsPerSurah(
  reciter: string,
): Promise<Record<number, number>> {
  const safe = safeReciterName(reciter);
  const counts: Record<number, number> = {};
  for (const f of await listCachedFiles()) {
    if (f.reciter === safe) counts[f.sura] = (counts[f.sura] ?? 0) + 1;
  }
  return counts;
}

/** Saved verse files across every reciter. */
export async function countCachedFiles(): Promise<number> {
  return (await listCachedFiles()).length;
}

/** Delete one surah's saved audio for one reciter. */
export async function deleteCachedSurahFiles(reciter: string, sura: number): Promise<void> {
  const safe = safeReciterName(reciter);
  await deleteFiles((await listCachedFiles()).filter((f) => f.reciter === safe && f.sura === sura));
}

async function deleteFiles(files: CachedFile[]): Promise<void> {
  await Promise.all(
    files.map((f) =>
      Filesystem.deleteFile({ path: `${DIR}/${f.name}`, directory: directory() }).catch(() => {}),
    ),
  );
}

/** Delete every saved verse file of one reciter. */
export async function deleteCachedReciterFiles(reciter: string): Promise<void> {
  const safe = safeReciterName(reciter);
  await deleteFiles((await listCachedFiles()).filter((f) => f.reciter === safe));
}

/** Delete every saved verse file, for every reciter. */
export async function clearAllCachedFiles(): Promise<void> {
  try {
    await Filesystem.rmdir({ path: DIR, directory: directory(), recursive: true });
  } catch {
    // No folder: nothing was saved.
  }
}

async function ensureDir(): Promise<void> {
  try {
    await Filesystem.mkdir({
      path: DIR,
      directory: directory(),
      recursive: true,
    });
  } catch {
    // Already exists — Filesystem.mkdir rejects if the directory is present.
  }
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await Filesystem.stat({ path, directory: directory() });
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolve the absolute device path (`file:///...`) for a verse, downloading and caching
 * it first if needed. This is what the native player plays.
 */
export async function getNativeFileUri(
  reciter: string,
  sura: number,
  aya: number,
  signal?: AbortSignal,
): Promise<string> {
  await ensureDir();
  const path = fileName(reciter, sura, aya);

  if (!(await fileExists(path))) {
    const remoteUrl = await fetchAudioForAyah(sura, aya, reciter);
    const res = await fetch(remoteUrl, { signal });
    if (!res.ok) throw new Error(`audio download failed (${res.status})`);
    const blob = await res.blob();
    const base64 = await blobToBase64(blob);
    await Filesystem.writeFile({
      path,
      directory: directory(),
      data: base64,
    });
  }

  const { uri } = await Filesystem.getUri({ path, directory: directory() });
  return uri; // file:///data/user/0/.../quran-audio/..._..._...mp3
}

/**
 * A WebView-playable URL for the same cached file, for the in-app <audio> element.
 * Converts the file:// path to capacitor://localhost/_capacitor_file_... so the
 * WebView can stream it directly (no base64 blob in memory).
 */
export async function getWebPlayableUri(
  reciter: string,
  sura: number,
  aya: number,
  signal?: AbortSignal,
): Promise<string> {
  const fileUri = await getNativeFileUri(reciter, sura, aya, signal);
  return Capacitor.convertFileSrc(fileUri);
}

/** Download + cache without returning a URL (for background prefetch). */
export async function ensureCachedFile(
  reciter: string,
  sura: number,
  aya: number,
  signal?: AbortSignal,
): Promise<void> {
  await getNativeFileUri(reciter, sura, aya, signal);
}

export async function hasCachedFile(
  reciter: string,
  sura: number,
  aya: number,
): Promise<boolean> {
  return fileExists(fileName(reciter, sura, aya));
}

/**
 * Resolve a source the native player can play for the cold-start persisted queue, WITHOUT
 * forcing a download. Prefers an already-cached local file (offline, instant); falls
 * back to the remote https:// URL (always available), which the player streams directly.
 *
 * This is used to persist the whole queue up front: the live path downloads verses as
 * they play, so most aren't cached yet when the queue is first pushed — we must NOT
 * drop those, or the persisted cold-start list would be nearly empty.
 */
export async function getColdStartUri(
  reciter: string,
  sura: number,
  aya: number,
): Promise<string> {
  const path = fileName(reciter, sura, aya);
  if (await fileExists(path)) {
    const { uri } = await Filesystem.getUri({ path, directory: directory() });
    return uri;
  }
  return fetchAudioForAyah(sura, aya, reciter);
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      // Strip the "data:audio/mpeg;base64," prefix — Filesystem wants raw base64.
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}
