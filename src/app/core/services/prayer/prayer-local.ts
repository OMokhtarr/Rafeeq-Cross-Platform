/**
 * PRAYER LOCAL STORE
 * Where prayer settings live on platforms without the native plugin (iOS),
 * and the one place that decides which platform uses which backend.
 *
 * On Android the same values live natively in PrayerConfig.kt, because the
 * widget and the alarms read them without a WebView. iOS has neither yet, so
 * plain localStorage is enough. Defaults and the visible-times rule mirror
 * PrayerConfig.kt, so a user sees the same page on both platforms.
 */

import { Capacitor } from "@capacitor/core";
import type { PrayerKey, PrayerMadhab, PrayerMethod } from "./prayer-times.types";
import {
  ADDITIONAL_KEYS,
  PRAYER_KEYS,
  PRAYER_METHODS,
  PRAYERS_ONLY,
} from "./prayer-times.types";

/**
 * - native: Android's RafeeqPrayer plugin (Kotlin), which also feeds the
 *   widget, alarms and reminders.
 * - local: this store plus prayer-engine.ts, in JavaScript (iOS).
 * - none: a desktop browser (`npm start`), which reports no location.
 */
export type PrayerBackend = "native" | "local" | "none";

export function prayerBackend(): PrayerBackend {
  const platform = Capacitor.getPlatform();
  if (platform === "android") return "native";
  if (platform === "ios") return "local";
  return "none";
}

const STORAGE_KEY = "rafiq_prayer_v1";

export const DEFAULT_METHOD: PrayerMethod = "egyptian";
export const DEFAULT_MADHAB: PrayerMadhab = "shafi";

/** The five prayers can never be hidden; sunrise starts shown (PrayerConfig.kt). */
const DEFAULT_VISIBLE: PrayerKey[] = [...PRAYERS_ONLY, "sunrise"];

/** Display order for every time there is. */
const ALL_KEYS: PrayerKey[] = [...PRAYER_KEYS, ...ADDITIONAL_KEYS];

interface Stored {
  lat?: number;
  lng?: number;
  method?: string;
  madhab?: string;
  use24Hour?: boolean;
  visibleTimes?: string[];
}

function read(): Stored {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as Stored) : {};
  } catch {
    return {};
  }
}

function write(patch: Stored): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...read(), ...patch }));
}

const isCoordinate = (value: unknown, limit: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit;

export function localCoords(): { lat: number; lng: number } | null {
  const { lat, lng } = read();
  return isCoordinate(lat, 90) && isCoordinate(lng, 180) ? { lat, lng } : null;
}

export function setLocalCoords(lat: number, lng: number): void {
  write({ lat, lng });
}

export function localConfig(): {
  method: PrayerMethod;
  madhab: PrayerMadhab;
  use24Hour: boolean;
  hasLocation: boolean;
} {
  const stored = read();
  const method = PRAYER_METHODS.includes(stored.method as PrayerMethod)
    ? (stored.method as PrayerMethod)
    : DEFAULT_METHOD;
  return {
    method,
    madhab: stored.madhab === "hanafi" ? "hanafi" : DEFAULT_MADHAB,
    use24Hour: stored.use24Hour === true,
    hasLocation: localCoords() !== null,
  };
}

export function setLocalConfig(patch: {
  method?: PrayerMethod;
  madhab?: PrayerMadhab;
  use24Hour?: boolean;
}): void {
  // Only the fields given: spreading an explicit `undefined` over the stored
  // value would erase it, since JSON.stringify then drops the key.
  const next: Stored = {};
  if (patch.method !== undefined) next.method = patch.method;
  if (patch.madhab !== undefined) next.madhab = patch.madhab;
  if (patch.use24Hour !== undefined) next.use24Hour = patch.use24Hour;
  write(next);
}

/** Forces the five prayers in, drops anything that is not a real time, and
 *  returns display order (PrayerConfig.sanitiseVisibleTimes). */
export function sanitiseVisibleTimes(times: readonly string[]): PrayerKey[] {
  const chosen = new Set<string>([...times, ...PRAYERS_ONLY]);
  return ALL_KEYS.filter((key) => chosen.has(key));
}

export function localVisibleTimes(): PrayerKey[] {
  const { visibleTimes } = read();
  return Array.isArray(visibleTimes)
    ? sanitiseVisibleTimes(visibleTimes)
    : sanitiseVisibleTimes(DEFAULT_VISIBLE);
}

export function setLocalVisibleTimes(times: readonly string[]): void {
  write({ visibleTimes: sanitiseVisibleTimes(times) });
}
