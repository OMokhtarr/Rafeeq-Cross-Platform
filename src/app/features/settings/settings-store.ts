/**
 * App preferences persisted under STORAGE_KEY, shared by Settings and the
 * Mushaf type screen so both read and write them the same way.
 */

import {
  MUSHAFS,
  DEFAULT_MUSHAF,
  type MushafKind,
} from "../../core/services/api/mushaf.config";

export interface AppSettings {
  // Display
  arabicFontSize: number; // 14–32
  showTransliteration: boolean;
  // Quran
  mushaf: MushafKind;
  reciter: string;
  showTajweedColors: boolean;
  /** Mark madd, ghunnah and qalqalah slips in recite mode. */
  tajweedNotes: boolean;
  autoNextPage: boolean;
  // Quiz
  quizDifficulty: string;
  showHintsDefault: boolean;
  soundEffects: boolean;
  // Azkar
  azkarVibration: boolean;
  azkarCounterSound: boolean;
  // Notifications — native owns the truth; these mirror it
  prayerReminders: boolean;
  azkarReminders: boolean;
  fastingReminders: boolean;
}

export const DEFAULTS: AppSettings = {
  arabicFontSize: 22,
  showTransliteration: false,
  mushaf: DEFAULT_MUSHAF,
  reciter: "husary",
  showTajweedColors: true,
  tajweedNotes: true,
  autoNextPage: false,
  quizDifficulty: "medium",
  showHintsDefault: true,
  soundEffects: true,
  azkarVibration: true,
  azkarCounterSound: false,
  prayerReminders: false,
  azkarReminders: false,
  fastingReminders: false,
};

export const STORAGE_KEY = "rafiq_settings_v1";

// Only the two Madani layouts (1421 and 1405) are offered in Settings; the
// other rendering kinds are kept in mushaf.config but not offered. 1405 first:
// it is the default.
export const MUSHAF_OPTIONS = [MUSHAFS.madani_1405_tajweed, MUSHAFS.qpc_v4_tajweed];

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const merged = { ...DEFAULTS, ...JSON.parse(raw) } as AppSettings;
      // Migrate retired mushaf kinds (e.g. "qpc_v1") to the current default.
      if (!(merged.mushaf in MUSHAFS)) merged.mushaf = DEFAULT_MUSHAF;
      return merged;
    }
  } catch (_) {}
  return { ...DEFAULTS };
}

export function saveSettings(s: AppSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    // Notify same-tab listeners (the `storage` event only fires cross-tab).
    // MushafPage subscribes to this so toggles like "Tajweed colors" take
    // effect without leaving the Settings screen.
    window.dispatchEvent(new CustomEvent("rafiq-settings-changed"));
  } catch (_) {}
}

/** Save a change to some keys, leaving the rest as stored. */
export function updateSettings(patch: Partial<AppSettings>): AppSettings {
  const next = { ...loadSettings(), ...patch };
  saveSettings(next);
  return next;
}
