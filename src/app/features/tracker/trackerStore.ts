/**
 * WORSHIP TRACKER STORE
 * Local-only persistence: which items were ticked on each tracking day, and
 * which sections count. Every day is kept (a few bytes each) so the
 * calendar can show any past day.
 */
import { ItemId, SectionId, OPTIONAL_SECTIONS } from "./trackerCatalog";

const DAYS_KEY = "rafeeq.tracker.days";
const SETTINGS_KEY = "rafeeq.tracker.settings";
const SINCE_KEY = "rafeeq.tracker.since";
const WEIGHTS_KEY = "rafeeq.tracker.weights";

export const WEIGHT_MIN = 1;
export const WEIGHT_MAX = 10;
export const WEIGHT_DEFAULT = 5;

function readObject(key: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) ?? "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function loadDays(): Record<string, ItemId[]> {
  const raw = readObject(DAYS_KEY);
  const days: Record<string, ItemId[]> = {};
  Object.entries(raw).forEach(([k, v]) => {
    if (!Array.isArray(v)) return;
    // Witr used to be its own item; it now shares the Qiyam card.
    const ids = v
      .filter((x): x is string => typeof x === "string")
      .map((x) => (x === "witr" ? "qiyam" : x)) as ItemId[];
    days[k] = Array.from(new Set(ids));
  });
  return days;
}

export function toggleItem(dayKey: string, id: ItemId): Record<string, ItemId[]> {
  const current = loadDays()[dayKey] ?? [];
  return setItemDone(dayKey, id, !current.includes(id));
}

/**
 * Sets an item's state outright rather than flipping it. For ticks made on
 * the home-screen widget, which arrive as "done" / "not done": applying one
 * twice must not undo it.
 */
export function setItemDone(dayKey: string, id: ItemId, done: boolean): Record<string, ItemId[]> {
  const days = loadDays();
  const current = days[dayKey] ?? [];
  if (current.includes(id) === done) return days;
  days[dayKey] = done ? [...current, id] : current.filter((x) => x !== id);
  try {
    localStorage.setItem(DAYS_KEY, JSON.stringify(days));
  } catch {
    // Storage full or blocked: the tick still shows for this session.
  }
  return days;
}

export function loadSettings(): Record<SectionId, boolean> {
  const raw = readObject(SETTINGS_KEY);
  const settings = { prayers: true } as Record<SectionId, boolean>;
  OPTIONAL_SECTIONS.forEach((id) => (settings[id] = raw[id] !== false));
  return settings;
}

export function saveSettings(s: Record<SectionId, boolean>): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...s, prayers: true }));
  } catch {
    // Non-fatal: settings fall back to defaults next launch.
  }
}

/** How much each optional section counts relative to the others. */
export function loadWeights(): Record<SectionId, number> {
  const raw = readObject(WEIGHTS_KEY);
  const weights = {} as Record<SectionId, number>;
  OPTIONAL_SECTIONS.forEach((id) => {
    const v = raw[id];
    weights[id] = typeof v === "number" && v >= WEIGHT_MIN && v <= WEIGHT_MAX ? Math.round(v) : WEIGHT_DEFAULT;
  });
  return weights;
}

export function saveWeights(w: Record<SectionId, number>): void {
  try {
    localStorage.setItem(WEIGHTS_KEY, JSON.stringify(w));
  } catch {
    // Non-fatal: weights fall back to equal next launch.
  }
}

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The day the app first ran with the tracker, recorded once. The calendar
 * uses it as its floor, since no day before it can hold data.
 */
export function ensureSince(todayKey: string): string {
  try {
    const stored = localStorage.getItem(SINCE_KEY);
    if (stored && DAY_KEY_RE.test(stored)) return stored;
    localStorage.setItem(SINCE_KEY, todayKey);
  } catch {
    // Storage blocked: the floor falls back to the oldest logged day.
  }
  return todayKey;
}
