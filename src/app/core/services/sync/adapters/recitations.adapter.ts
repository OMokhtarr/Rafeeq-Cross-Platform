/**
 * Recitation adapter — WRITE SIDE ONLY.
 *
 * Playback is unchanged: fetchAudioForAyah remains the source of truth for
 * audio URLs, and the rows stored here are an eviction index, not a lookup
 * table. Putting the sync store on the audio hot path is deliberately out of
 * scope — see docs/superpowers/specs/2026-08-21-content-sync-design.md.
 *
 * Recitations are the one group that actually retains content past a week
 * today, so this is what brings them under §3.1(3)(b).
 */

import { idb } from "../../storage/idb.service";
import { Capacitor } from "@capacitor/core";
import { deleteCachedReciterFiles } from "../../audio/audio-file-cache.service";
import { registerAdapter } from "../content-sync.service";
import { SyncRow } from "../content-sync.types";

interface RecitationRecord {
  recitation_id?: number;
  verse_key?: string;
  url?: string;
  duration?: number;
  format?: string;
  mime_type?: string;
  segments?: unknown;
}

export function recitationRowsFrom(
  records: unknown[],
  resourceId: number,
  sequence: number,
): SyncRow[] {
  const rows: SyncRow[] = [];
  for (const raw of records as RecitationRecord[]) {
    if (!raw.verse_key) continue;
    rows.push({
      id: `recitations:${resourceId}:audio_file:${raw.verse_key}`,
      resourceGroup: "recitations",
      resourceId,
      recordType: "audio_file",
      recordKey: raw.verse_key,
      data: {
        url: raw.url ?? "",
        duration: raw.duration ?? 0,
        format: raw.format ?? "mp3",
        mimeType: raw.mime_type ?? "audio/mpeg",
        segments: raw.segments ?? null,
      },
      sequence,
    });
  }
  return rows;
}

/**
 * Drop every cached blob for one reciter so the next play re-downloads
 * corrected audio.
 *
 * The web keeps blobs in the IDB `audio` store keyed `${reciter}:${sura}:${aya}`.
 * The apps keep one file per verse under `quran-audio/` instead. Android keeps
 * its files: deleting a listener's downloads there hasn't been tried on a
 * device yet.
 */
export async function evictRecitation(resourceId: number): Promise<void> {
  const prefix = `${resourceId}:`;
  const keys = await idb.getAllKeys("audio");
  for (const key of keys) {
    if (typeof key === "string" && key.startsWith(prefix)) {
      await idb.delete("audio", key);
    }
  }

  if (Capacitor.getPlatform() === "ios") await deleteCachedReciterFiles(String(resourceId));
}

registerAdapter("recitations", {
  toRows: recitationRowsFrom,
  onInvalidate: evictRecitation,
});
