/**
 * PRAYER TIMES SERVICE
 * The only module that talks to the native prayer plugin.
 *
 * On Android, calculation is native (PrayerTimesEngine.kt) because the
 * home-screen widget renders in the launcher process with no WebView. On iOS
 * the app's own times come from the JavaScript port (prayer-engine.ts) over
 * settings kept in prayer-local.ts; the widgets get those settings from
 * widget-bridge.ts and work the times out in Swift (RafeeqCore). This service hides the difference:
 * it acquires a location and hands every caller Dates, whichever backend
 * produced them.
 *
 * The app cannot add a widget to the iPhone's home screen, so on iOS those
 * calls answer as they do in a browser: unsupported. Reminders exist on both:
 * native alarms on Android, notifications booked ahead from JavaScript on iOS
 * (ios-reminders.ts). The ringing alarms are prayer-alarms.service.ts.
 */

import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import type { Address } from "@capgo/nativegeocoder";
import type {
  PrayerDay,
  PrayerKey,
  PrayerMadhab,
  PrayerMethod,
  RawPrayerDay,
} from "./prayer-times.types";
import { ADDITIONAL_KEYS, PRAYER_KEYS, PRAYERS_ONLY } from "./prayer-times.types";
import type { PrayerAlarmPlugin } from "./prayer-alarms.types";
import { nextAfter, timesFor } from "./prayer-engine";
import {
  DEFAULT_STREAK_REMINDER_MINUTE,
  localConfig,
  localCoords,
  localPlaceName,
  localReminderSettings,
  localVisibleTimes,
  prayerBackend,
  setLocalConfig,
  setLocalCoords,
  setLocalPlaceNames,
  setLocalReminderSettings,
  setLocalVisibleTimes,
} from "./prayer-local";
import {
  notificationsAllowed,
  onReminderTap,
  refreshRemindersInBackground,
  requestReminderPermission,
  rescheduleReminders,
} from "./ios-reminders";

interface RafeeqPrayerPlugin extends PrayerAlarmPlugin {
  getTimes(options?: { date?: string }): Promise<RawPrayerDay>;
  setLocation(options: { lat: number; lng: number }): Promise<void>;
  getConfig(): Promise<{
    method: PrayerMethod;
    madhab: PrayerMadhab;
    use24Hour: boolean;
    hasLocation: boolean;
  }>;
  setConfig(options: {
    method?: PrayerMethod;
    madhab?: PrayerMadhab;
    use24Hour?: boolean;
    appNight?: boolean;
  }): Promise<void>;
  getReminders(): Promise<{ enabled: boolean; prayers: PrayerKey[] }>;
  setReminders(options: {
    enabled?: boolean;
    prayers?: PrayerKey[];
  }): Promise<void>;
  getAzkarReminders(): Promise<{ enabled: boolean }>;
  setAzkarReminders(options: { enabled: boolean }): Promise<void>;
  getFastingReminders(): Promise<{ enabled: boolean }>;
  setFastingReminders(options: { enabled: boolean }): Promise<void>;
  getStreakReminder(): Promise<StreakReminder>;
  setStreakReminder(options: Partial<StreakReminder>): Promise<void>;
  getReminderHealth(): Promise<ReminderHealth>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  requestExactAlarm(): Promise<{ granted: boolean }>;
  getVisibleTimes(): Promise<{ times: string[] }>;
  setVisibleTimes(options: { times: string[] }): Promise<void>;
  getWidgetInfo(options?: { kind?: WidgetKind }): Promise<WidgetInfo>;
  requestPinWidget(options?: {
    kind?: WidgetKind;
  }): Promise<{ requested: boolean; alreadyPlaced: boolean }>;
  openAppSettings(): Promise<{ opened: boolean }>;
  openHomeScreen(): Promise<{ opened: boolean }>;
  openWidgetSettings(options?: { kind?: WidgetKind }): Promise<{ opened: boolean }>;
  getPlace(): Promise<{ name: string | null }>;
  /** Fired when a place name resolves after setLocation has returned. */
  addListener(
    eventName: "placeChanged",
    listener: () => void
  ): Promise<PluginListenerHandle>;
  locationServicesEnabled(): Promise<{ enabled: boolean }>;
  promptEnableLocation(): Promise<{ enabled: boolean }>;
}

/** What may stop reminders arriving on time on this device. */
export interface ReminderHealth {
  /** Exact alarms allowed — denied by default on Android 14+. */
  exactAlarms: boolean;
  /** Exempt from battery optimisation. */
  batteryUnrestricted: boolean;
  /** A brand (Xiaomi, Huawei, Oppo…) whose battery manager delays or kills
   *  background alarms unless the app may autostart and run unrestricted. */
  aggressiveBattery: boolean;
  /**
   * iOS only: whether notifications are allowed in iPhone Settings. Turning
   * them off there leaves the app's switches on with nothing arriving.
   * Android's native check does not report it.
   */
  notifications?: boolean;
}

/** Exported for prayer-alarms.service, so the plugin is registered once. */
export const RafeeqPrayer = registerPlugin<RafeeqPrayerPlugin>("RafeeqPrayer");

/**
 * The plugin is Kotlin-only, so it is called on Android alone. Anywhere else
 * every call throws `"RafeeqPrayer" plugin is not implemented on <platform>`.
 *
 * iOS calculates in JavaScript instead (`isLocal`). A desktop browser
 * (`npm start`) reports "no location", which the page renders as its
 * permission prompt.
 */
const backend = prayerBackend();
const isNative = backend === "native";
const isLocal = backend === "local";

const NO_DAY: PrayerDay = { hasLocation: false, times: null, next: null };

/** A `yyyy-MM-dd` day as a local Date at noon, or now when absent or unreadable. */
function localDay(date?: string): Date {
  const match = date ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(date) : null;
  if (!match) return new Date();
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
}

/** The iOS path: the same shape getTimes gives on Android, computed here. */
function loadLocalPrayerDay(date?: string): PrayerDay {
  const coords = localCoords();
  if (!coords) return NO_DAY;
  const { method, madhab } = localConfig();
  return {
    hasLocation: true,
    times: timesFor(coords.lat, coords.lng, localDay(date), method, madhab),
    // Measured from now, whatever day is shown, as on Android.
    next: nextAfter(new Date(), coords.lat, coords.lng, method, madhab),
  };
}

/** Today's times, or a hasLocation:false day when none has been granted. */
export async function loadPrayerDay(date?: string): Promise<PrayerDay> {
  if (isLocal) return loadLocalPrayerDay(date);
  if (!isNative) return NO_DAY;

  const raw = await RafeeqPrayer.getTimes(date ? { date } : undefined);

  if (!raw.hasLocation || !raw.times) {
    return { hasLocation: false, times: null, next: null };
  }

  // Individual entries may be absent at high latitude during the
  // midnight-sun window (see PrayerTimesEngine); skip rather than construct
  // an Invalid Date for a key that was never returned.
  // Both lists, so the supplementary times survive the boundary alongside the
  // timetable — iterating PRAYER_KEYS alone would silently drop them.
  const times: Partial<Record<PrayerKey, Date>> = {};
  [...PRAYER_KEYS, ...ADDITIONAL_KEYS].forEach((key) => {
    const iso = raw.times![key];
    if (iso) {
      times[key] = new Date(iso);
    }
  });

  return {
    hasLocation: true,
    times,
    next: raw.next ? { name: raw.next.name, at: new Date(raw.next.at) } : null,
  };
}

/**
 * The code @capacitor/geolocation's iOS side rejects with when the device's
 * location services are switched off (GeolocationError.swift), even from
 * checkPermissions.
 */
const IOS_LOCATION_SERVICES_OFF = "OS-PLUG-GLOC-0007";

/** Whether the device's location services are switched on. */
export async function locationServicesEnabled(): Promise<boolean> {
  if (isLocal) {
    // iOS has no call that only asks this; a permission check refuses with
    // the services-off code instead.
    try {
      await Geolocation.checkPermissions();
      return true;
    } catch (e) {
      return (e as { code?: string } | null)?.code !== IOS_LOCATION_SERVICES_OFF;
    }
  }
  if (!isNative) return false;
  try {
    const { enabled } = await RafeeqPrayer.locationServicesEnabled();
    return enabled;
  } catch {
    return false;
  }
}

/**
 * Asks the device to switch location on through its own one-tap dialog.
 * True once location is on; false if the user declined or no dialog exists.
 */
async function promptEnableLocation(): Promise<boolean> {
  try {
    const { enabled } = await RafeeqPrayer.promptEnableLocation();
    return enabled;
  } catch {
    return false;
  }
}

/**
 * Why a location attempt ended. A bare boolean could not distinguish a
 * refused permission from switched-off location services, and those have
 * different remedies — asking a user to grant a permission they already hold
 * is a dead end.
 */
export type LocationOutcome = "granted" | "denied" | "services-off" | "failed";

/**
 * Acquire a coarse fix and hand it to the native side.
 *
 * Never throws: every failure is a state the page renders as a message.
 */
export async function requestLocation(): Promise<LocationOutcome> {
  // Nothing to store a fix into off-device, and no way to tell why — so this
  // is "failed" rather than a more specific claim it cannot support.
  if (!isNative && !isLocal) return "failed";

  // Location off is fixable in place on Android, so offer the system's switch
  // first. It must come before any Geolocation call: the plugin rejects even
  // checkPermissions/requestPermissions while location is off. iOS has no
  // such switch to offer; there the permission check below refuses instead,
  // and the catch reports services-off.
  if (
    isNative &&
    !(await locationServicesEnabled()) &&
    !(await promptEnableLocation())
  ) {
    return "services-off";
  }

  try {
    let status = await Geolocation.checkPermissions();
    if (status.location !== "granted" && status.coarseLocation !== "granted") {
      status = await Geolocation.requestPermissions({
        permissions: ["coarseLocation"],
      });
    }
    if (status.location !== "granted" && status.coarseLocation !== "granted") {
      return "denied";
    }

    const pos = await Geolocation.getCurrentPosition({
      enableHighAccuracy: false,
      timeout: 10_000,
    });
    if (isLocal) {
      setLocalCoords(pos.coords.latitude, pos.coords.longitude);
      // Not awaited: the name is decoration, and the lookup is a network call
      // that must not hold up the times. The page hears about it through
      // onPlaceChanged, as on Android.
      void resolveLocalPlaceName(pos.coords.latitude, pos.coords.longitude);
      // Prayer and azkar reminders follow the times of the new place.
      refreshRemindersInBackground();
    } else {
      await RafeeqPrayer.setLocation({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      });
    }
    return "granted";
  } catch {
    // The permission is held by this point, so a failure here is either the
    // device's location services being off or a fix that did not arrive.
    const on = await locationServicesEnabled();
    return on ? "failed" : "services-off";
  }
}

/**
 * The most human field of an address, in descending specificity; blank counts
 * as absent (PlaceNameResolver.pick).
 */
function pickPlaceName(address: Address | undefined): string | null {
  if (!address) return null;
  const name = [
    address.locality,
    address.subAdministrativeArea,
    address.administrativeArea,
    address.countryName,
  ].find((field) => field?.trim());
  return name?.trim() ?? null;
}

/** Two decimals, about 1 km: enough to name a town. */
const coarse = (degrees: number) => Math.round(degrees * 100) / 100;

/**
 * One reverse lookup through Apple's geocoder. It gets rounded coordinates:
 * the App Store privacy answers declare approximate location only, which
 * Apple defines as fewer than three decimal places. A failure is null: offline is
 * a normal outcome, and the page then shows its own title. The plugin is
 * loaded here, on first use, because only iOS ever needs it.
 */
async function lookUpPlaceName(lat: number, lng: number, locale: string): Promise<string | null> {
  try {
    const { NativeGeocoder } = await import("@capgo/nativegeocoder");
    const { addresses } = await NativeGeocoder.reverseGeocode({
      latitude: coarse(lat),
      longitude: coarse(lng),
      defaultLocale: locale,
      maxResults: 1,
    });
    return pickPlaceName(addresses[0]);
  } catch {
    return null;
  }
}

const placeListeners = new Set<() => void>();

/**
 * Names the iOS fix in English and Arabic, one after the other (Apple's
 * geocoder handles one request at a time), and tells listeners if a name
 * was stored.
 */
async function resolveLocalPlaceName(lat: number, lng: number): Promise<void> {
  const en = await lookUpPlaceName(lat, lng, "en_US");
  const ar = await lookUpPlaceName(lat, lng, "ar");
  if (setLocalPlaceNames(lat, lng, { en, ar })) {
    placeListeners.forEach((listener) => listener());
  }
}

export async function getPrayerConfig(): Promise<{
  method: PrayerMethod;
  madhab: PrayerMadhab;
  /** Clock the home-screen widget renders its times in. 12-hour by default. */
  use24Hour: boolean;
  hasLocation: boolean;
}> {
  if (isLocal) return localConfig();
  if (!isNative) {
    return {
      method: "egyptian",
      madhab: "shafi",
      use24Hour: false,
      hasLocation: false,
    };
  }
  return RafeeqPrayer.getConfig();
}

export async function setPrayerConfig(patch: {
  method?: PrayerMethod;
  madhab?: PrayerMadhab;
  use24Hour?: boolean;
  appNight?: boolean;
}): Promise<void> {
  if (isLocal) {
    // On iOS appNight goes to the widgets through useWidgetTheme.
    setLocalConfig(patch);
    // The method and madhab move reminder times; the clock style is in their text.
    refreshRemindersInBackground();
    return;
  }
  if (!isNative) return;
  await RafeeqPrayer.setConfig(patch);
}

/**
 * Mirrors the app's theme into native storage.
 *
 * The widget's appearance screen is a real Activity and cannot read the
 * theme from localStorage, where it lives. Without this it would follow the
 * device instead of the app and render white inside a dark Rafeeq.
 *
 * Called before opening that screen rather than on every theme change: it is
 * the only native surface that needs the value, so one write at the point of
 * use beats a listener that fires on every toggle.
 */
export async function syncAppTheme(isNight: boolean): Promise<void> {
  if (!isNative) return;
  await RafeeqPrayer.setConfig({ appNight: isNight });
}

/** Current reminder state, or a disabled default off-device. */
export async function getReminders(): Promise<{
  enabled: boolean;
  prayers: PrayerKey[];
}> {
  if (isLocal) {
    const { prayers, prayerKeys } = localReminderSettings();
    return { enabled: prayers, prayers: prayerKeys };
  }
  if (!isNative) return { enabled: false, prayers: [...PRAYERS_ONLY] };
  return RafeeqPrayer.getReminders();
}

export async function setReminders(patch: {
  enabled?: boolean;
  prayers?: PrayerKey[];
}): Promise<void> {
  if (isLocal) {
    setLocalReminderSettings({ prayers: patch.enabled, prayerKeys: patch.prayers });
    await rescheduleReminders();
    return;
  }
  if (!isNative) return;
  await RafeeqPrayer.setReminders(patch);
}

/**
 * Ask for permission to post notifications: POST_NOTIFICATIONS on Android
 * 13+ (resolved true below that, where it is implicitly granted), the
 * system's notification prompt on iOS. A browser has no notification system
 * to grant anything from, so there this reports false.
 */
export async function requestNotificationPermission(): Promise<boolean> {
  if (!isNative && !isLocal) return false;

  try {
    if (isLocal) return await requestReminderPermission();
    const { granted } = await RafeeqPrayer.requestNotificationPermission();
    return granted;
  } catch {
    return false;
  }
}

/**
 * Best effort, Android only: without exact alarms a reminder can arrive a few
 * minutes late under Doze, but it still arrives, so a refusal does not block.
 * iOS has no such permission; its notifications are on time.
 */
async function requestExactAlarmIfNative(): Promise<void> {
  if (!isNative) return;
  try {
    await RafeeqPrayer.requestExactAlarm();
  } catch {
    // Reminders stay inexact.
  }
}

/**
 * Re-books iOS reminders from the stored settings; nothing to do on Android,
 * where native alarms re-arm themselves. For the app opening or coming back,
 * since iOS keeps only a week or two of them booked.
 */
export function refreshReminders(): void {
  if (isLocal) refreshRemindersInBackground();
}

/**
 * Calls `open` with the rafeeq:// link of a tapped iOS reminder. Android's
 * reminders deliver theirs as an app URL instead (appUrlOpen). Returns the
 * unsubscribe.
 */
export function onReminderOpened(open: (url: string) => void): () => void {
  return isLocal ? onReminderTap(open) : () => {};
}

/**
 * Turn reminders on, acquiring a location first, then the notification
 * permission.
 *
 * Returns false when either step is refused: without coordinates there is
 * nothing to schedule, and without the notification permission the alarm
 * still fires but NotificationManager.notify() is silently discarded on
 * Android 13+ — a toggle whose notifications can never appear is exactly the
 * bug this order exists to prevent, so reminders are not enabled in that case
 * either.
 */
export async function enableReminders(): Promise<boolean> {
  if (!isNative && !isLocal) return false;

  const config = await getPrayerConfig();
  if (!config.hasLocation) {
    const outcome = await requestLocation();
    if (outcome !== "granted") return false;
  }

  const notificationsGranted = await requestNotificationPermission();
  if (!notificationsGranted) return false;

  await setReminders({ enabled: true });
  await requestExactAlarmIfNative();
  return true;
}

/** Whether morning/evening azkar reminders are on; false off-device. */
export async function getAzkarReminders(): Promise<boolean> {
  if (isLocal) return localReminderSettings().azkar;
  if (!isNative) return false;
  const { enabled } = await RafeeqPrayer.getAzkarReminders();
  return enabled;
}

export async function setAzkarReminders(enabled: boolean): Promise<void> {
  if (isLocal) {
    setLocalReminderSettings({ azkar: enabled });
    await rescheduleReminders();
    return;
  }
  if (!isNative) return;
  await RafeeqPrayer.setAzkarReminders({ enabled });
}

/**
 * Turn azkar reminders on: after Fajr and after Asr when a location is
 * stored, at fixed morning/evening hours otherwise — so unlike
 * enableReminders no location is asked for. The notification permission is
 * still required, for the same reason it is there.
 */
export async function enableAzkarReminders(): Promise<boolean> {
  if (!isNative && !isLocal) return false;

  const notificationsGranted = await requestNotificationPermission();
  if (!notificationsGranted) return false;

  await setAzkarReminders(true);
  await requestExactAlarmIfNative();
  return true;
}

/** Whether evening-before Sunnah fasting reminders are on; false off-device. */
export async function getFastingReminders(): Promise<boolean> {
  if (isLocal) return localReminderSettings().fasting;
  if (!isNative) return false;
  const { enabled } = await RafeeqPrayer.getFastingReminders();
  return enabled;
}

export async function setFastingReminders(enabled: boolean): Promise<void> {
  if (isLocal) {
    setLocalReminderSettings({ fasting: enabled });
    await rescheduleReminders();
    return;
  }
  if (!isNative) return;
  await RafeeqPrayer.setFastingReminders({ enabled });
}

/**
 * Turn fasting reminders on: the evening before each Sunnah fasting day,
 * after Isha when a location is stored and at a fixed evening hour otherwise
 * — so, like azkar reminders, no location is asked for. The notification
 * permission is still required.
 */
export async function enableFastingReminders(): Promise<boolean> {
  if (!isNative && !isLocal) return false;

  const notificationsGranted = await requestNotificationPermission();
  if (!notificationsGranted) return false;

  await setFastingReminders(true);
  await requestExactAlarmIfNative();
  return true;
}

/** The daily hifz-streak reminder: on/off and minutes since local midnight. */
export interface StreakReminder {
  enabled: boolean;
  minuteOfDay: number;
}

/** 21:00, what native also falls back to before the user picks a time. */
export { DEFAULT_STREAK_REMINDER_MINUTE };

/** Reminders exist on Android (native alarms) and iOS (booked notifications). */
export function remindersSupported(): boolean {
  return isNative || isLocal;
}

export async function getStreakReminder(): Promise<StreakReminder> {
  if (isLocal) {
    const { streak, streakMinute } = localReminderSettings();
    return { enabled: streak, minuteOfDay: streakMinute };
  }
  if (!isNative) {
    return { enabled: false, minuteOfDay: DEFAULT_STREAK_REMINDER_MINUTE };
  }
  return RafeeqPrayer.getStreakReminder();
}

/**
 * Changes only the fields given: each screen sends just what the user
 * changed, so one showing stale state cannot overwrite the other field.
 */
export async function setStreakReminder(change: Partial<StreakReminder>): Promise<void> {
  if (isLocal) {
    setLocalReminderSettings({ streak: change.enabled, streakMinute: change.minuteOfDay });
    await rescheduleReminders();
    return;
  }
  if (!isNative) return;
  await RafeeqPrayer.setStreakReminder(change);
}

/**
 * Turn the streak reminder on at the time already stored. Needs only the
 * notification permission: it is a fixed clock time, so no location.
 */
export async function enableStreakReminder(): Promise<boolean> {
  if (!remindersSupported()) return false;

  const notificationsGranted = await requestNotificationPermission();
  if (!notificationsGranted) return false;

  await setStreakReminder({ enabled: true });
  await requestExactAlarmIfNative();
  return true;
}

/**
 * What could stop reminders arriving. iOS has no exact alarms or battery
 * managers, so it reports only the notification permission; in a browser
 * there is nothing to warn about.
 */
export async function getReminderHealth(): Promise<ReminderHealth> {
  const healthy = { exactAlarms: true, batteryUnrestricted: true, aggressiveBattery: false };
  if (isLocal) return { ...healthy, notifications: await notificationsAllowed() };
  if (!isNative) return healthy;
  try {
    return await RafeeqPrayer.getReminderHealth();
  } catch {
    return healthy;
  }
}

/** Opens the system "Alarms & reminders" page when exact alarms are off. */
export async function requestExactAlarms(): Promise<void> {
  if (!isNative) return;
  try {
    await RafeeqPrayer.requestExactAlarm();
  } catch {
    // No such screen on this device.
  }
}

export async function getVisibleTimes(): Promise<PrayerKey[]> {
  if (isLocal) return localVisibleTimes();
  if (!isNative) return [...PRAYER_KEYS];
  const { times } = await RafeeqPrayer.getVisibleTimes();
  return times as PrayerKey[];
}

export async function setVisibleTimes(times: PrayerKey[]): Promise<void> {
  if (isLocal) {
    setLocalVisibleTimes(times);
    return;
  }
  if (!isNative) return;
  await RafeeqPrayer.setVisibleTimes({ times });
}

/**
 * The home-screen widgets the app can offer to add: the prayer strip, and
 * the daily widgets (verse of the day, Hifz streak, morning/evening azkar,
 * worship tracker). Matches RafeeqPrayerPlugin.widgetProvider.
 */
export type WidgetKind =
  | "prayer"
  | "prayerList"
  | "prayerWide"
  | "verse"
  | "hifz"
  | "azkar"
  | "tracker";

export interface WidgetInfo {
  supported: boolean;
  placed: number;
  /** The phone's maker, lowercase. Absent off-device. */
  maker?: string;
}

/**
 * Whether a home-screen widget can be offered from inside the app, and how
 * many copies are already placed.
 *
 * Pinning is the launcher's decision: not every launcher implements it, and
 * there is no way to force one that doesn't. `supported: false` is the honest
 * answer off-device too — a browser has no home screen — and the page renders
 * that by omitting its button rather than showing a dead control.
 */
export async function getWidgetInfo(kind: WidgetKind = "prayer"): Promise<WidgetInfo> {
  if (!isNative) return { supported: false, placed: 0 };

  try {
    return await RafeeqPrayer.getWidgetInfo({ kind });
  } catch {
    // A bridge failure is indistinguishable from an unsupported launcher as
    // far as the page is concerned: either way there is no button to show.
    return { supported: false, placed: 0 };
  }
}

/**
 * The outcome of asking the launcher to pin the widget.
 *
 * `requested` means the system accepted the request — it says nothing about
 * whether a widget appeared, which only the launcher knows.
 *
 * `blocked` means the system itself refused, which is the one failure the app
 * can actually see. Some launchers (MIUI) additionally gate pinning behind a
 * per-app permission and drop the request in their own process, logging
 *
 *   E AddItemActivity-PinShortcutRequestUtils:
 *     add widget failed, <package> has no permission
 *
 * That variety is invisible from here and is deliberately not guessed at: a
 * silent refusal and a pin the user has not answered yet look identical, and
 * claiming the former would put a false warning under a working button.
 */
export interface PinWidgetOutcome {
  requested: boolean;
  blocked: boolean;
  /**
   * A widget is already on the home screen, so nothing was requested. Not a
   * failure: the page takes the user to it instead of adding a second copy
   * of a widget showing the same timetable.
   */
  alreadyPlaced: boolean;
}

/**
 * Ask the launcher to add the prayer widget to the home screen.
 *
 * The outcome cannot be observed from here, and it is important not to
 * pretend otherwise. The launcher's confirmation dialog is asynchronous: the
 * request returns immediately, the dialog goes up, and the user answers it
 * seconds later with this app in the background. Comparing the placed count
 * across the call therefore proves nothing — it is always unchanged at that
 * instant, including on a pin that is about to succeed.
 *
 * So only a refusal the *system* reports is treated as blocked:
 * `requested: false` from requestPinAppWidget, or a bridge error. Everything
 * else is left alone, and the refreshed count on the next
 * `useIonViewWillEnter` is what actually confirms placement.
 */
export async function requestPinWidget(kind: WidgetKind = "prayer"): Promise<PinWidgetOutcome> {
  if (!isNative) return { requested: false, blocked: false, alreadyPlaced: false };

  try {
    const { requested, alreadyPlaced } = await RafeeqPrayer.requestPinWidget({ kind });
    // Already placed is neither a request nor a refusal — the page shows the
    // widget rather than warning about something that did not go wrong.
    if (alreadyPlaced) {
      return { requested: false, blocked: false, alreadyPlaced: true };
    }
    return { requested, blocked: !requested, alreadyPlaced: false };
  } catch {
    return { requested: false, blocked: true, alreadyPlaced: false };
  }
}

/**
 * Leave the app for the home screen, so the widget is visible.
 *
 * No Android API can scroll a launcher to a particular widget or highlight
 * one — the launcher owns its pages and exposes nothing for pointing at a
 * placed item. Going home is the whole of what is possible.
 */
export async function openHomeScreen(): Promise<boolean> {
  if (!isNative) return false;

  try {
    const { opened } = await RafeeqPrayer.openHomeScreen();
    return opened;
  } catch {
    return false;
  }
}

/** Open a placed widget's appearance settings. False when none is placed. */
export async function openWidgetSettings(kind: WidgetKind = "prayer"): Promise<boolean> {
  if (!isNative) return false;

  try {
    const { opened } = await RafeeqPrayer.openWidgetSettings({ kind });
    return opened;
  } catch {
    return false;
  }
}

/**
 * Open this app's system settings page.
 *
 * The only move available for a launcher-gated permission: it cannot be
 * requested through any API, so the app can do no more than take the user to
 * the screen that holds it.
 */
export async function openAppSettings(): Promise<boolean> {
  if (isLocal) {
    // Capacitor hands URLs it does not serve to iOS, which opens Rafeeq's
    // page in the Settings app for this one.
    window.open("app-settings:", "_blank");
    return true;
  }
  if (!isNative) return false;

  try {
    const { opened } = await RafeeqPrayer.openAppSettings();
    return opened;
  } catch {
    return false;
  }
}

/**
 * The cached name for the stored location, or null.
 *
 * Resolved when a fix is taken, because the geocoder (Android's, or Apple's
 * on iOS) is a network call — so this is a read from storage, not a lookup,
 * and works offline. Null is a normal outcome (offline fix, no geocoder
 * backend, or coordinates with no named place), which the page renders as
 * its own title.
 */
export async function getPlace(): Promise<string | null> {
  if (isLocal) return localPlaceName();
  if (!isNative) return null;
  try {
    const { name } = await RafeeqPrayer.getPlace();
    return name ?? null;
  } catch {
    return null;
  }
}

/**
 * Calls `onChange` whenever a place name lands in storage. The name resolves
 * on the network after `requestLocation` has already returned, so a page that
 * read `getPlace` straight after a fix needs this to pick the name up.
 * Returns the unsubscribe.
 */
export function onPlaceChanged(onChange: () => void): () => void {
  if (isLocal) {
    placeListeners.add(onChange);
    return () => {
      placeListeners.delete(onChange);
    };
  }
  if (!isNative) return () => {};
  const handle = RafeeqPrayer.addListener("placeChanged", onChange);
  return () => {
    handle.then((h) => h.remove()).catch(() => {});
  };
}
