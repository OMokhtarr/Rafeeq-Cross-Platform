/**
 * PRAYER LOCAL STORE
 * Where prayer settings live on platforms without the native plugin (iOS),
 * and the one place that decides which platform uses which backend.
 *
 * On Android the same values live natively in PrayerConfig.kt, because the
 * widget and the alarms read them without a WebView. iOS books its reminders
 * from JavaScript (ios-reminders.ts), so the values live in localStorage, and
 * its widgets are sent a copy on every change (widget-bridge.ts). Defaults and the visible-times rule mirror
 * PrayerConfig.kt, so a user sees the same page on both platforms.
 */

import { Capacitor } from "@capacitor/core";
import type { Lang } from "../../i18n/strings";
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
  placeEn?: string;
  placeAr?: string;
  reminders?: boolean;
  reminderPrayers?: string[];
  azkarReminders?: boolean;
  fastingReminders?: boolean;
  streakReminder?: boolean;
  streakMinute?: number;
  appLang?: string;
}

function read(): Stored {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    return parsed && typeof parsed === "object" ? (parsed as Stored) : {};
  } catch {
    return {};
  }
}

const listeners = new Set<() => void>();

function write(patch: Stored): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...read(), ...patch }));
  listeners.forEach((listener) => listener());
}

/** Calls [listener] after every change here. Returns a stop function. */
export function onLocalPrayerChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const isCoordinate = (value: unknown, limit: number): value is number =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= limit;

export function localCoords(): { lat: number; lng: number } | null {
  const { lat, lng } = read();
  return isCoordinate(lat, 90) && isCoordinate(lng, 180) ? { lat, lng } : null;
}

/** A re-fix this close is the same place (PrayerConfig.SAME_PLACE_KM). */
const SAME_PLACE_KM = 5;

/** Great-circle (haversine) distance in kilometres. */
export function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const a =
    Math.sin(rad(lat2 - lat1) / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}

/**
 * A name belongs to the coordinates it was resolved for, so a real move drops
 * it: someone who travels is never shown the city they left, even if the new
 * lookup fails. A re-fix in the same place keeps it, so the heading does not
 * blank while the fresh lookup is on the network. (PrayerConfig.setCoords)
 */
export function setLocalCoords(lat: number, lng: number): void {
  const old = localCoords();
  const samePlace = old !== null && distanceKm(old.lat, old.lng, lat, lng) <= SAME_PLACE_KM;
  write(samePlace ? { lat, lng } : { lat, lng, placeEn: undefined, placeAr: undefined });
}

/**
 * Stores the names looked up for (`lat`, `lng`), unless a newer fix has landed
 * meanwhile: those names would label the new place with the old city. A
 * missing name keeps the one already stored. Returns whether anything was kept.
 */
export function setLocalPlaceNames(
  lat: number,
  lng: number,
  names: { en: string | null; ar: string | null },
): boolean {
  const current = localCoords();
  if (current?.lat !== lat || current.lng !== lng) return false;
  if (!names.en && !names.ar) return false;
  const next: Stored = {};
  if (names.en) next.placeEn = names.en;
  if (names.ar) next.placeAr = names.ar;
  write(next);
  return true;
}

/**
 * The stored name in the device's language, falling back to the other one
 * rather than showing nothing (PrayerConfig.placeName).
 */
export function localPlaceName(): string | null {
  const { placeEn, placeAr } = read();
  const arabic = navigator.language.toLowerCase().startsWith("ar");
  return (arabic ? placeAr ?? placeEn : placeEn ?? placeAr) ?? null;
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

/** What the iPhone's widgets need to work out the times themselves
 *  (PrayerSettings.swift). Without a location they ask for one. */
export function localWidgetSettings() {
  const { method, madhab, use24Hour } = localConfig();
  const { placeEn, placeAr } = read();
  return { ...localCoords(), method, madhab, use24Hour, visibleTimes: localVisibleTimes(), placeEn, placeAr };
}

/** 21:00, before the user picks a time (PrayerConfig.DEFAULT_STREAK_REMINDER_MINUTE). */
export const DEFAULT_STREAK_REMINDER_MINUTE = 21 * 60;

const MINUTES_PER_DAY = 24 * 60;

/** Which reminders are on, and what they need to be worded and timed (iOS). */
export interface LocalReminderSettings {
  prayers: boolean;
  /** The prayers that get a reminder; all five unless narrowed. */
  prayerKeys: PrayerKey[];
  azkar: boolean;
  fasting: boolean;
  streak: boolean;
  /** Minutes since local midnight for the daily hifz-streak reminder. */
  streakMinute: number;
  /** The app's language, which the notifications speak. */
  lang: Lang;
}

const isMinuteOfDay = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < MINUTES_PER_DAY;

export function localReminderSettings(): LocalReminderSettings {
  const stored = read();
  const prayerKeys = Array.isArray(stored.reminderPrayers)
    ? PRAYERS_ONLY.filter((key) => stored.reminderPrayers!.includes(key))
    : [...PRAYERS_ONLY];
  return {
    prayers: stored.reminders === true,
    prayerKeys,
    azkar: stored.azkarReminders === true,
    fasting: stored.fastingReminders === true,
    streak: stored.streakReminder === true,
    streakMinute: isMinuteOfDay(stored.streakMinute)
      ? stored.streakMinute
      : DEFAULT_STREAK_REMINDER_MINUTE,
    // Arabic until told otherwise, as LanguageContext defaults.
    lang: stored.appLang === "en" ? "en" : "ar",
  };
}

/** Stores only the fields given, for the same reason as setLocalConfig. */
export function setLocalReminderSettings(patch: Partial<LocalReminderSettings>): void {
  const next: Stored = {};
  if (patch.prayers !== undefined) next.reminders = patch.prayers;
  if (patch.prayerKeys !== undefined) next.reminderPrayers = patch.prayerKeys;
  if (patch.azkar !== undefined) next.azkarReminders = patch.azkar;
  if (patch.fasting !== undefined) next.fastingReminders = patch.fasting;
  if (patch.streak !== undefined) next.streakReminder = patch.streak;
  if (patch.streakMinute !== undefined) next.streakMinute = patch.streakMinute;
  if (patch.lang !== undefined) next.appLang = patch.lang;
  write(next);
}
