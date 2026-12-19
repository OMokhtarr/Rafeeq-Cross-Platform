/**
 * iOS REMINDERS
 * Prayer, azkar, Sunnah-fasting and hifz-streak reminders on iOS, as local
 * notifications booked ahead from JavaScript.
 *
 * Android keeps one alarm per reminder kind pending and re-arms it from a
 * native receiver each time it fires (the *ReminderScheduler.kt files). iOS
 * runs no app code when a notification is delivered, so here the coming
 * notifications are booked in advance instead, as many as iOS keeps pending,
 * and re-booked whenever the app opens or a setting they depend on changes.
 * That is about a week ahead with every reminder on (64 at roughly eight a
 * day), two weeks with fewer; someone who does not open the app for longer
 * stops getting reminders until they next do.
 *
 * On iPhones before iOS 26 the ringing prayer alarms are notifications too,
 * booked natively (AlarmBooker.swift); they count towards the same limit and
 * the reminders take what they leave.
 *
 * Times and wording follow the Android schedulers, so both platforms remind
 * at the same moments with the same words.
 */

import { STRINGS, type AppStrings, type Lang } from "../../i18n/strings";
import { fastingReminderFor, type FastingOccasion } from "../../../features/tracker/trackerLogic";
import { timesFor, type DayTimes } from "./prayer-engine";
import {
  localConfig,
  localCoords,
  localReminderSettings,
  setLocalReminderSettings,
  type LocalReminderSettings,
} from "./prayer-local";
import type { PrayerMadhab, PrayerMethod } from "./prayer-times.types";

/** The most notifications iOS keeps pending for one app; later ones are dropped. */
export const IOS_PENDING_LIMIT = 64;

/** How far ahead to look; the pending limit usually ends the list sooner. */
const HORIZON_DAYS = 14;

/** Long enough for the prayer itself to be done (AzkarReminderScheduler). */
const AFTER_PRAYER_MINUTES = 30;
const FALLBACK_MORNING_HOUR = 7;
const FALLBACK_EVENING_HOUR = 17;
/** FastingReminderScheduler.FALLBACK_HOUR. */
const FALLBACK_FASTING_HOUR = 21;

export interface PlannedReminder {
  at: Date;
  title: string;
  body: string;
  /** The rafeeq:// link a tap opens (App.tsx routes it); absent opens the app. */
  url?: string;
}

export interface ReminderPlanInput {
  now: Date;
  settings: LocalReminderSettings;
  coords: { lat: number; lng: number } | null;
  calculation: { method: PrayerMethod; madhab: PrayerMadhab; use24Hour: boolean };
  /** How many may be booked; all that iOS keeps unless told. */
  limit?: number;
}

/** A notification's day as the times of that day and the day's own date. */
interface PlanDay {
  date: Date;
  times: DayTimes | null;
}

const minutesLater = (at: Date, minutes: number) => new Date(at.getTime() + minutes * 60_000);

/** `day` at a local clock time; Date's own arithmetic handles DST. */
const atClock = (day: Date, hour: number, minute = 0) =>
  new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute);

/** The phone's own language-and-region (e.g. "en-GB", "ar-EG"); undefined leaves it to Intl. */
const deviceLocale = (): string | undefined =>
  (typeof navigator !== "undefined" && navigator.language) || undefined;

/**
 * The prayer's own clock time ("h:mm a" / "H:mm") in the phone's region: its
 * digits and am/pm follow the device, not the app's language. 12/24-hour stays
 * the app's own setting.
 */
function formatClock(at: Date, use24Hour: boolean): string {
  return at.toLocaleTimeString(deviceLocale(), { hour: "numeric", minute: "2-digit", hour12: !use24Hour });
}

function prayerReminders(day: PlanDay, input: ReminderPlanInput, s: AppStrings): PlannedReminder[] {
  const { settings, calculation } = input;
  return settings.prayerKeys.flatMap((key) => {
    const at = day.times?.[key];
    if (!at) return [];
    return [{ at, title: s.prayerTimes[key], body: formatClock(at, calculation.use24Hour) }];
  });
}

/** After Fajr and after Asr; fixed hours without a location or where either is undefined. */
function azkarReminders(day: PlanDay, s: AppStrings): PlannedReminder[] {
  const t = s.reminderNotifications;
  const after = (prayer: "fajr" | "asr", fallbackHour: number) => {
    const at = day.times?.[prayer];
    return at ? minutesLater(at, AFTER_PRAYER_MINUTES) : atClock(day.date, fallbackHour);
  };
  return [
    {
      at: after("fajr", FALLBACK_MORNING_HOUR),
      title: t.azkarMorningTitle,
      body: t.azkarMorningText,
      url: "rafeeq://azkar/morning",
    },
    {
      at: after("asr", FALLBACK_EVENING_HOUR),
      title: t.azkarEveningTitle,
      body: t.azkarEveningText,
      url: "rafeeq://azkar/evening",
    },
  ];
}

const FASTING_TITLE: Record<Exclude<FastingOccasion, "ramadan">, keyof AppStrings["reminderNotifications"]> = {
  monday: "fastingMondayTitle",
  thursday: "fastingThursdayTitle",
  whiteDays: "fastingWhiteDaysTitle",
  arafah: "fastingArafahTitle",
  ashura: "fastingAshuraTitle",
  tasua: "fastingTasuaTitle",
  shawwal: "fastingShawwalTitle",
};

/**
 * On the eve `day`, when tomorrow is a Sunnah fast: Isha + 30 min, or 21:00
 * without Isha or when Isha + 30 would already be the fasting day itself
 * (FastingReminderScheduler.slotFor).
 */
function fastingReminder(day: PlanDay, s: AppStrings): PlannedReminder[] {
  const fastDay = atClock(day.date, 12);
  fastDay.setDate(fastDay.getDate() + 1);
  const occasion = fastingReminderFor(fastDay);
  if (!occasion) return [];

  const midnight = atClock(fastDay, 0);
  const isha = day.times?.isha;
  const afterIsha = isha ? minutesLater(isha, AFTER_PRAYER_MINUTES) : null;
  const at = afterIsha && afterIsha < midnight ? afterIsha : atClock(day.date, FALLBACK_FASTING_HOUR);
  const t = s.reminderNotifications;
  return [{ at, title: t[FASTING_TITLE[occasion]], body: t.fastingText, url: "rafeeq://tracker" }];
}

function streakReminder(day: PlanDay, settings: LocalReminderSettings, s: AppStrings): PlannedReminder {
  const minute = settings.streakMinute;
  return {
    at: atClock(day.date, Math.floor(minute / 60), minute % 60),
    title: s.reminderNotifications.streakTitle,
    body: s.reminderNotifications.streakText,
    url: "rafeeq://hifz",
  };
}

function remindersOn(day: PlanDay, input: ReminderPlanInput): PlannedReminder[] {
  const { settings } = input;
  const s = STRINGS[settings.lang];
  return [
    ...(settings.prayers ? prayerReminders(day, input, s) : []),
    ...(settings.azkar ? azkarReminders(day, s) : []),
    ...(settings.fasting ? fastingReminder(day, s) : []),
    ...(settings.streak ? [streakReminder(day, settings, s)] : []),
  ];
}

/**
 * Every reminder due after `now`, earliest first, cut at what iOS keeps
 * pending. Prayer reminders need a location; the others fall back to fixed
 * hours without one, as on Android.
 */
export function planReminders(input: ReminderPlanInput): PlannedReminder[] {
  const { now, coords, calculation, limit = IOS_PENDING_LIMIT } = input;
  const planned: PlannedReminder[] = [];
  for (let offset = 0; offset < HORIZON_DAYS; offset++) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12);
    const times = coords
      ? timesFor(coords.lat, coords.lng, date, calculation.method, calculation.madhab)
      : null;
    planned.push(...remindersOn({ date, times }, input));
  }
  return planned
    .filter((reminder) => reminder.at > now)
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, limit);
}

/**
 * The plugin's module, loaded on first use: only iOS ever calls it, and its
 * web half needs Capacitor's WebPlugin at load time.
 *
 * The module and never the plugin itself: a Capacitor plugin answers to any
 * method name, "then" included, so a promise that resolves to one takes it
 * for another promise and never settles.
 */
const loadNotifications = () => import("@capacitor/local-notifications");

/** Replaces every pending reminder with the current plan. */
async function bookReminders(): Promise<void> {
  const { LocalNotifications } = await loadNotifications();
  const { notifications } = await LocalNotifications.getPending();
  // The plugin numbers what it booked itself; the native alarms come as -1.
  const pending = notifications.filter(({ id }) => id > 0);
  const alarms = notifications.length - pending.length;
  if (pending.length > 0) {
    await LocalNotifications.cancel({ notifications: pending.map(({ id }) => ({ id })) });
  }
  if (!(await notificationsAllowed())) return;

  const { method, madhab, use24Hour } = localConfig();
  const planned = planReminders({
    now: new Date(),
    settings: localReminderSettings(),
    coords: localCoords(),
    calculation: { method, madhab, use24Hour },
    limit: IOS_PENDING_LIMIT - alarms,
  });
  if (planned.length === 0) return;
  await LocalNotifications.schedule({
    notifications: planned.map((reminder, index) => ({
      id: index + 1,
      title: reminder.title,
      body: reminder.body,
      schedule: { at: reminder.at },
      extra: reminder.url ? { url: reminder.url } : undefined,
    })),
  });
}

let booking: Promise<void> = Promise.resolve();

/**
 * Re-books the reminders from the stored settings. Calls run one after
 * another, so two quick toggles cannot interleave a cancel with a booking.
 */
export function rescheduleReminders(): Promise<void> {
  const run = booking.then(bookReminders);
  booking = run.catch(() => undefined);
  return run;
}

/**
 * For triggers no one is waiting on (the app opening, the location or
 * language changing). A failed booking is not shown anywhere; the next
 * trigger books again.
 */
export function refreshRemindersInBackground(): void {
  rescheduleReminders().catch(() => undefined);
}

/** The notifications speak the app's language, so a new one re-books them. */
export function setReminderLanguage(lang: Lang): void {
  setLocalReminderSettings({ lang });
  refreshRemindersInBackground();
}

/** Whether iOS will show Rafeeq's notifications, without asking. */
export async function notificationsAllowed(): Promise<boolean> {
  const { LocalNotifications } = await loadNotifications();
  const { display } = await LocalNotifications.checkPermissions();
  return display === "granted";
}

/** Asks iOS to allow notifications; true once they are. */
export async function requestReminderPermission(): Promise<boolean> {
  const { LocalNotifications } = await loadNotifications();
  const { display } = await LocalNotifications.requestPermissions();
  return display === "granted";
}

/**
 * Calls `open` with the link of a tapped reminder. iOS holds a tap that
 * launched the app until this listener is added, so a cold start is covered.
 * Returns the unsubscribe.
 */
export function onReminderTap(open: (url: string) => void): () => void {
  const handle = loadNotifications().then(({ LocalNotifications }) =>
    LocalNotifications.addListener("localNotificationActionPerformed", ({ notification }) => {
      const url: unknown = notification.extra?.url;
      if (typeof url === "string") open(url);
    }),
  );
  return () => {
    handle.then((h) => h.remove()).catch(() => undefined);
  };
}
