/**
 * The app's side of the home-screen widgets that show the app's own data
 * (android/…/widgets, ios/App/RafeeqWidgets): the Hifz streak and the worship
 * tracker, and on iOS the prayer settings too.
 *
 * Those widgets run in the launcher's process, with no WebView, so they
 * cannot read localStorage. The app sends them what they need:
 * - on start and on every return to the app, it first takes the prayers
 *   ticked on the tracker widget into the tracker store, then sends both
 *   widgets fresh data;
 * - on going to the background, it sends fresh data again, so the widgets
 *   show what was just done in the app by the time the home screen is back.
 *
 * The widgets work out "today" themselves, so the data never has to be
 * re-sent just because the clock moved on.
 *
 * The verse and azkar widgets need nothing from here: their data is bundled
 * or computed natively. So are prayer times, from settings that Android
 * already keeps natively; iOS keeps them in localStorage (prayer-local.ts), so
 * there they are sent on every change. In a browser every call is a no-op.
 */
import { Capacitor, registerPlugin } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { hifzWidgetSnapshot, loadPlanAsync } from "../../../features/hifz/hifz.service";
import { loadLastPage } from "../../../features/viewer/lastPage";
import { loadDays, setItemDone } from "../../../features/tracker/trackerStore";
import { toDayKey, trackingDate } from "../../../features/tracker/trackerLogic";
import type { ItemId } from "../../../features/tracker/trackerCatalog";
import { loadPrayerDay } from "../prayer/prayer-times.service";
import { localWidgetSettings, onLocalPrayerChange } from "../prayer/prayer-local";
import { estimatePageForVerse } from "../data/metadata.service";
import { SYNC_APPLIED_EVENT } from "../sync/sync-events";

interface WidgetChange {
  day: string;
  item: string;
  done: boolean;
}

interface RafeeqWidgetPlugin {
  setHifzWidget(options: { json: string }): Promise<void>;
  setTrackerWidget(options: { json: string }): Promise<void>;
  /** iOS only. */
  setPrayerWidget(options: { json: string }): Promise<void>;
  takeTrackerWidgetChanges(): Promise<{ changes: WidgetChange[] }>;
}

const RafeeqPrayer = registerPlugin<RafeeqWidgetPlugin>("RafeeqPrayer");

/** The prayers the tracker widget shows: the tracker's own item ids. */
const WIDGET_PRAYERS: readonly string[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

const hasWidgets = () => Capacitor.getPlatform() !== "web";
const isIos = () => Capacitor.getPlatform() === "ios";

/**
 * Where a widget's `rafeeq://` link opens the Mushaf, or null when the link
 * is not one of those:
 * - rafeeq://verse/2:255 → that verse, on its page in the reader's mushaf;
 * - rafeeq://page/123 → that page;
 * - rafeeq://page → where the reader left off.
 */
export function widgetViewerPath(url: string | undefined): string | null {
  if (!url) return null;
  if (url === "rafeeq://page") return "/viewer";
  const page = /^rafeeq:\/\/page\/(\d+)$/.exec(url);
  if (page) {
    const n = Number(page[1]);
    return n >= 1 && n <= 604 ? `/viewer?page=${n}` : "/viewer";
  }
  const verse = /^rafeeq:\/\/verse\/(\d+):(\d+)$/.exec(url);
  if (verse) {
    const surah = Number(verse[1]);
    const ayah = Number(verse[2]);
    if (surah < 1 || surah > 114 || ayah < 1) return "/viewer";
    const key = `${surah}:${ayah}`;
    return `/viewer?page=${estimatePageForVerse(surah, ayah)}&v=${encodeURIComponent(key)}`;
  }
  return null;
}

/**
 * Writes the widget's ticks into the tracker store. Each change sets a state
 * rather than flipping it, so one applied twice is harmless. Anything
 * malformed is dropped. Returns whether the store changed.
 */
export function applyTrackerChanges(changes: WidgetChange[]): boolean {
  let changed = false;
  for (const c of changes) {
    if (!DAY_KEY_RE.test(c.day) || !WIDGET_PRAYERS.includes(c.item)) continue;
    const before = (loadDays()[c.day] ?? []).includes(c.item as ItemId);
    if (before === c.done) continue;
    setItemDone(c.day, c.item as ItemId, c.done);
    changed = true;
  }
  return changed;
}

async function takeTrackerChanges(): Promise<void> {
  const { changes } = await RafeeqPrayer.takeTrackerWidgetChanges();
  if (!applyTrackerChanges(changes ?? [])) return;
  // The tracker page keeps its days in state and reloads them on this event
  // (useSyncRefresh), the same as after a cloud sync wrote them.
  window.dispatchEvent(
    new CustomEvent(SYNC_APPLIED_EVENT, { detail: { collections: ["trackerDays"] } }),
  );
}

/** The tracking day now, as the tracker page computes it: from Fajr when a location is set. */
async function currentTrackerDay(): Promise<string> {
  const now = new Date();
  try {
    const prayer = await loadPrayerDay();
    return toDayKey(trackingDate(now, prayer.times?.fajr ?? undefined));
  } catch {
    return toDayKey(now);
  }
}

async function sendTracker(): Promise<void> {
  const day = await currentTrackerDay();
  const done = (loadDays()[day] ?? []).filter((id) => WIDGET_PRAYERS.includes(id));
  await RafeeqPrayer.setTrackerWidget({ json: JSON.stringify({ day, done }) });
}

async function sendHifz(): Promise<void> {
  const plan = await loadPlanAsync();
  const snapshot = { ...hifzWidgetSnapshot(plan), lastPage: loadLastPage() };
  await RafeeqPrayer.setHifzWidget({ json: JSON.stringify(snapshot) });
}

async function sendPrayer(): Promise<void> {
  await RafeeqPrayer.setPrayerWidget({ json: JSON.stringify(localWidgetSettings()) });
}

/** Sends the widgets fresh data. Failures are dropped: a widget a little stale beats an error. */
export async function sendWidgetData(): Promise<void> {
  if (!hasWidgets()) return;
  await Promise.allSettled([sendHifz(), sendTracker(), ...(isIos() ? [sendPrayer()] : [])]);
}

/** Takes the tracker widget's ticks, then sends the widgets fresh data. */
export async function syncWidgets(): Promise<void> {
  if (!hasWidgets()) return;
  try {
    await takeTrackerChanges();
  } catch {
    // Left on the native side; the next sync takes them.
  }
  await sendWidgetData();
}

/** Syncs now and on every return to the app, and sends data on going to the background. Returns a stop function. */
export function startWidgetBridge(): () => void {
  if (!hasWidgets()) return () => {};
  void syncWidgets();
  const stopPrayer = isIos() ? onLocalPrayerChange(() => void sendPrayer().catch(() => {})) : () => {};
  const handle = CapApp.addListener("appStateChange", ({ isActive }) => {
    if (isActive) void syncWidgets();
    else void sendWidgetData();
  });
  return () => {
    stopPrayer();
    handle.then((h) => h.remove());
  };
}
