/**
 * RECITATIONS — the recordings of recite sessions, kept on this phone only.
 *
 * The native side owns the files (RecitationStore.kt/.swift): one unsaved
 * recording, deleted unless it is saved, and up to MAX_SAVED saved ones, each
 * with its details beside it. Nothing here is synced or backed up, and no
 * detail is kept anywhere else.
 */

import { Capacitor } from "@capacitor/core";
import type { AyahSpan } from "../../hooks/recite/shared/ayahTimeline";
import type { SlipKind } from "../../hooks/recite/shared/tajweedNotes";
import { logText } from "./stt/log-text";
import { RafeeqRecite } from "./stt/ondevice.plugin";
import { activeReciteEngine } from "./stt/recite-engine.setting";

export const MAX_SAVED = 10;

const VERSION = 1;

export interface AyahRef {
  sura: number;
  aya: number;
}

/** What is saved beside the sound. */
export interface SavedRecitation {
  version: typeof VERSION;
  id: string;
  /** ISO. */
  recordedAt: string;
  durationMs: number;
  from: AyahRef;
  to: AyahRef;
  /** `key` is `sura:aya:wordIndex`, which does not depend on the mushaf type. */
  slips: { key: string; kind: SlipKind }[];
  ayahs: AyahSpan[];
}

/** Only Tasmee records, so not the web. */
export function recordingSupported(): boolean {
  return activeReciteEngine() === "tasmee";
}

/** Ends the recording and makes its sound file. Null when there is none. */
export async function finishRecording(): Promise<{ id: string; durationMs: number } | null> {
  return (await RafeeqRecite.finishRecording()).recording ?? null;
}

/** Deletes the recording that was not saved. One left behind is deleted by the
 *  next session or launch, so a failure is only logged. */
export async function discardRecording(): Promise<void> {
  try {
    await RafeeqRecite.discardRecording();
  } catch (err) {
    console.log("[recitations] discard failed", logText(err));
  }
}

/** `action` runs when a call, or whatever took the microphone, is over. Only the
 *  iPhone says so. Returns what stops it. */
export function onMicFree(action: () => void): () => void {
  const added = RafeeqRecite.addListener("reciteMicFree", action).catch(() => null);
  return () => void added.then((handle) => handle?.remove());
}

function parse(text: string): SavedRecitation | null {
  try {
    const it = JSON.parse(text) as SavedRecitation | null;
    const whole =
      it?.version === VERSION &&
      typeof it.id === "string" &&
      typeof it.recordedAt === "string" &&
      typeof it.durationMs === "number" &&
      typeof it.from?.sura === "number" &&
      typeof it.to?.sura === "number" &&
      Array.isArray(it.slips) &&
      Array.isArray(it.ayahs);
    return whole ? it : null;
  } catch {
    return null;
  }
}

/** Newest first; entries of an unknown version or that cannot be read are left out. */
export async function listRecitations(): Promise<SavedRecitation[]> {
  const { details } = await RafeeqRecite.listRecordings();
  return details
    .map(parse)
    .filter((it): it is SavedRecitation => it !== null)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
}

/** Saves, and only then deletes `replaceId`. Rejects when nothing was saved. */
export async function saveRecitation(details: SavedRecitation, replaceId?: string): Promise<void> {
  await RafeeqRecite.saveRecording({ id: details.id, details: JSON.stringify(details) });
  if (replaceId === undefined) return;
  try {
    await deleteRecitation(replaceId);
  } catch (err) {
    // The new one is saved. One too many is better than telling the user it was not.
    console.log("[recitations] the oldest stays", logText(err));
  }
}

export async function deleteRecitation(id: string): Promise<void> {
  await RafeeqRecite.deleteRecording({ id });
}

/** An object URL to play; the caller revokes it. Rejects when the sound is gone.
 *  A blob can be sought in any WebView, which a file served in one piece cannot. */
export async function loadSound(id: string): Promise<string> {
  const { path } = await RafeeqRecite.recordingPath({ id });
  const response = await fetch(Capacitor.convertFileSrc(path));
  // Capacitor's iOS file server gives a sound file no HTTP status, which reads as 0.
  if (!response.ok && response.status !== 0) throw new Error(`no sound: ${response.status}`);
  const sound = await response.arrayBuffer();
  if (sound.byteLength === 0) throw new Error("no sound: empty");
  const type = path.endsWith(".wav") ? "audio/wav" : "audio/mp4";
  return URL.createObjectURL(new Blob([sound], { type }));
}
