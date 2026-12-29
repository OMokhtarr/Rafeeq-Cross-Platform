/**
 * Bridge to the native `RafeeqRecite` plugin: on-device recitation engines that
 * stream word-level results instead of a transcript. Android has three engines
 * (RafeeqRecitePlugin.kt), iOS only Tasmee (RafeeqRecitePlugin.swift).
 */

import { registerPlugin } from "@capacitor/core";
import type { PluginListenerHandle } from "@capacitor/core";
import type { TajweedChange } from "./types";

/** A word the engine placed in the Qur'an. `word` is the engine's own index. */
export interface NativeWord {
  surah: number;
  ayah: number;
  word: number;
  ok: boolean;
  heard?: string;
}

export interface NativeReciteEvent {
  isFinal: boolean;
  words?: NativeWord[];
  text?: string;
  /** On finals, from Tasmee only. */
  tajweed?: TajweedChange[];
  /** Milliseconds into the recording. Only while recording. */
  at?: number;
}

export interface NativeReciteError {
  code:
    | "mic-denied"
    | "mic-unavailable"
    | "model-missing"
    | "model-load-failed"
    | "engine-crashed"
    | "cancelled"
    /** iOS: a call, or another app, took the microphone. `reciteMicFree` follows. */
    | "interrupted"
    /** iOS: the app was left. */
    | "left"
    | "no-key";
  message: string;
}

export interface NativeReciteProgress {
  loaded: number;
  total: number;
}

export interface NativeEngineArgs {
  engine: string;
}

export interface RafeeqRecitePlugin {
  isAvailable(
    args: NativeEngineArgs,
  ): Promise<{ available: boolean; reason?: "no-key" | "needs-download" }>;
  prepare(args: NativeEngineArgs): Promise<void>;
  start(
    args: NativeEngineArgs & {
      hint?: { surah: number; ayah: number; word: number };
      /** Tasmee only: a new recording, or on in the current one after a pause. */
      record?: "new" | "continue";
    },
  ): Promise<void>;
  stop(): Promise<void>;
  /** Closes the mic and resolves once the run has ended; its last finals still
   *  arrive until then. A stop or a new start ends it at once. */
  finish(): Promise<void>;
  /** Closes the recording and makes its sound file. Null when nothing was recorded. */
  finishRecording(): Promise<{ recording: { id: string; durationMs: number } | null }>;
  /** Keeps the unsaved recording `id`, with its details as JSON text. */
  saveRecording(args: { id: string; details: string }): Promise<void>;
  /** The details of every saved recording, in no order. */
  listRecordings(): Promise<{ details: string[] }>;
  deleteRecording(args: { id: string }): Promise<void>;
  /** Deletes the recording that was not saved, if any. */
  discardRecording(): Promise<void>;
  /** The sound file of a recording, saved or not. Rejects when it is gone. */
  recordingPath(args: { id: string }): Promise<{ path: string }>;
  addListener(
    name: "reciteEvent",
    cb: (e: NativeReciteEvent) => void,
  ): Promise<PluginListenerHandle>;
  /** Something is being recited, placed or not, about once a second. Tasmee only. */
  addListener(name: "reciteHeard", cb: () => void): Promise<PluginListenerHandle>;
  /** iOS: what took the microphone ("interrupted") is over. */
  addListener(name: "reciteMicFree", cb: () => void): Promise<PluginListenerHandle>;
  addListener(
    name: "reciteError",
    cb: (e: NativeReciteError) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    name: "reciteProgress",
    cb: (e: NativeReciteProgress) => void,
  ): Promise<PluginListenerHandle>;
}

export const RafeeqRecite = registerPlugin<RafeeqRecitePlugin>("RafeeqRecite");
