/**
 * SETTINGS PAGE
 * App-wide preferences: display, language, recitation, quiz, notifications.
 *
 * - Theme (day/night) is managed by ThemeContext and persisted there.
 * - Language (ar/en) is managed by LanguageContext and persisted there.
 * - All other prefs are persisted to localStorage under STORAGE_KEY.
 */

import React, { useState, useEffect, useRef } from "react";
import { Capacitor } from "@capacitor/core";
import { IonPage, IonContent } from "@ionic/react";
import { useHistory } from "react-router-dom";
import { useTheme } from "../../core/context/ThemeContext";
import { useLang } from "../../core/context/LanguageContext";
import { useSyncRefresh } from "../../core/hooks/useSyncRefresh";
import BottomNavBar from "../../shared/components/bottom-nav/BottomNavBar";
import InlineSelect from "../../shared/components/inline-select/InlineSelect";
import {
  MUSHAFS,
  DEFAULT_MUSHAF,
  type MushafKind,
} from "../../core/services/api/mushaf.config";
import { reconcileMushafSelection } from "../../core/services/data/quran.service";
import {
  runSync,
  getSyncStatus,
} from "../../core/services/sync/content-sync.service";
import type { SyncState } from "../../core/services/sync/content-sync.types";
import {
  isSyncOverdue,
  relativeDays,
} from "./sync-status";
import {
  enableAzkarReminders,
  enableFastingReminders,
  enableReminders,
  getAzkarReminders,
  getFastingReminders,
  getReminderHealth,
  getReminders,
  openAppSettings,
  requestExactAlarms,
  setAzkarReminders,
  setFastingReminders,
  setReminders,
  type ReminderHealth,
} from "../../core/services/prayer/prayer-times.service";
import { useTours } from "../onboarding/TourProvider";
import { usePageTour } from "../onboarding/usePageTour";
import { ONBOARDING_COPY } from "../onboarding/onboardingCopy";
import { tourAttr, type TourRef } from "../onboarding/tourCatalog";
import { Switch } from "../../shared/components/controls/Switch";
import { useStreakReminder } from "../hifz/useStreakReminder";
import { StreakReminderTime } from "../hifz/StreakReminderRow";
import "./Settings.css";

/** The "Offline content" section is a diagnostics readout: content sync runs
 *  on its own (useContentSync, once a day on launch/resume), so release builds
 *  hide it. Debug APKs and dev mode (npm start, tests) still show it. */
const SHOW_CONTENT_SYNC =
  Capacitor.DEBUG === true || process.env.NODE_ENV !== "production";

// ── Types ────────────────────────────────────────────────────────────────────
interface AppSettings {
  // Display
  arabicFontSize: number; // 14–32
  showTransliteration: boolean;
  // Quran
  mushaf: MushafKind;
  reciter: string;
  showTajweedColors: boolean;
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

const DEFAULTS: AppSettings = {
  arabicFontSize: 22,
  showTransliteration: false,
  mushaf: DEFAULT_MUSHAF,
  reciter: "husary",
  showTajweedColors: true,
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

const STORAGE_KEY = "rafiq_settings_v1";

// Only the two Madani layouts (1421 and 1405) are offered in Settings; the
// other rendering kinds are kept in mushaf.config but hidden from the dropdown.
const MUSHAF_OPTIONS = [MUSHAFS.qpc_v4_tajweed, MUSHAFS.madani_1405_tajweed];

function loadSettings(): AppSettings {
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

function saveSettings(s: AppSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
    // Notify same-tab listeners (the `storage` event only fires cross-tab).
    // MushafPage subscribes to this so toggles like "Tajweed colors" take
    // effect without leaving the Settings screen.
    window.dispatchEvent(new CustomEvent("rafiq-settings-changed"));
  } catch (_) {}
}

// ── Icon set ──────────────────────────────────────────────────────────────────
const SvgIcon: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {children}
  </svg>
);

const ICONS = {
  fontSize: (
    <SvgIcon>
      <polyline points="4 7 4 4 20 4 20 7" />
      <line x1="9" y1="20" x2="15" y2="20" />
      <line x1="12" y1="4" x2="12" y2="20" />
    </SvgIcon>
  ),
  moon: (
    <SvgIcon>
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </SvgIcon>
  ),
  // A calendar page with a crescent: a day marked for fasting. Kept apart
  // from `moon`, which is Night Mode's.
  fastingDay: (
    <SvgIcon>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="3" y1="9" x2="21" y2="9" />
      <path d="M15 16.26A3 3 0 1 1 11.74 13 2.33 2.33 0 0 0 15 16.26z" />
    </SvgIcon>
  ),
  type: (
    <SvgIcon>
      <polyline points="4 7 4 4 20 4 20 7" />
      <line x1="9" y1="20" x2="15" y2="20" />
      <line x1="12" y1="4" x2="12" y2="20" />
    </SvgIcon>
  ),
  globe: (
    <SvgIcon>
      <circle cx="12" cy="12" r="10" />
      <line x1="2" y1="12" x2="22" y2="12" />
      <path d="M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20z" />
    </SvgIcon>
  ),
  palette: (
    <SvgIcon>
      <circle cx="13.5" cy="6.5" r="1" />
      <circle cx="17.5" cy="10.5" r="1" />
      <circle cx="8.5" cy="7.5" r="1" />
      <circle cx="6.5" cy="12.5" r="1" />
      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.83 0 1.5-.67 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-5.52-4.48-10-10-10z" />
    </SvgIcon>
  ),
  book: (
    <SvgIcon>
      <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
      <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
    </SvgIcon>
  ),
  trophy: (
    <SvgIcon>
      <path d="M6 9H4a2 2 0 0 1-2-2V5h4" />
      <path d="M18 9h2a2 2 0 0 0 2-2V5h-4" />
      <path d="M6 4h12v6a6 6 0 0 1-12 0V4z" />
      <line x1="12" y1="15" x2="12" y2="20" />
      <line x1="8" y1="22" x2="16" y2="22" />
    </SvgIcon>
  ),
  bulb: (
    <SvgIcon>
      <path d="M9 18h6" />
      <path d="M10 22h4" />
      <path d="M12 2a7 7 0 0 0-4 12.74V17h8v-2.26A7 7 0 0 0 12 2z" />
    </SvgIcon>
  ),
  speaker: (
    <SvgIcon>
      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
      <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
    </SvgIcon>
  ),
  vibrate: (
    <SvgIcon>
      <rect x="8" y="3" width="8" height="18" rx="1" />
      <line x1="3" y1="9" x2="3" y2="15" />
      <line x1="21" y1="9" x2="21" y2="15" />
    </SvgIcon>
  ),
  bell: (
    <SvgIcon>
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </SvgIcon>
  ),
  mosque: (
    <SvgIcon>
      <path d="M3 21V12a9 9 0 0 1 18 0v9" />
      <path d="M12 3v3" />
      <line x1="3" y1="21" x2="21" y2="21" />
      <path d="M9 21v-5a3 3 0 0 1 6 0v5" />
    </SvgIcon>
  ),
  beads: (
    <SvgIcon>
      <circle cx="12" cy="5" r="2" />
      <circle cx="18" cy="9" r="2" />
      <circle cx="18" cy="15" r="2" />
      <circle cx="12" cy="19" r="2" />
      <circle cx="6" cy="15" r="2" />
      <circle cx="6" cy="9" r="2" />
    </SvgIcon>
  ),
  refresh: (
    <SvgIcon>
      <polyline points="1 4 1 10 7 10" />
      <polyline points="23 20 23 14 17 14" />
      <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10" />
      <path d="M3.51 15a9 9 0 0 0 14.85 3.36L23 14" />
    </SvgIcon>
  ),
};

// ── Tajweed Info Modal ────────────────────────────────────────────────────────
interface TajweedRule {
  color: string;
  titleAr: string;
  subtitleAr: string;
  bodyAr: string;
  titleEn: string;
  subtitleEn: string;
  bodyEn: string;
}

const TAJWEED_RULES: TajweedRule[] = [
  {
    color: "#c0392b",
    titleAr: "مد ٦ حركات",
    subtitleAr: "مد لازم",
    bodyAr:
      'يشير اللون الأحمر الداكن إلى المد اللازم بمقدار ٦ حركات. مثال: "الضَّالِّين"',
    titleEn: "Madd: 6",
    subtitleEn: "Necessary Prolongation",
    bodyEn:
      'The dark red color indicates necessary prolongation, where the elongation is 6 vowels. This applies in cases like مد لازم (Madd Laazim). Example: "الضَّالِّين"',
  },
  {
    color: "#e91e8c",
    titleAr: "مد ٤ أو ٥ حركات",
    subtitleAr: "مد واجب",
    bodyAr: 'يشير اللون الزهري للمد بمقدار ٤ أو ٥ حركات. مثال: "سماء"',
    titleEn: "Madd: 4 or 5",
    subtitleEn: "Obligatory Prolongation",
    bodyEn:
      'The pink color signifies obligatory prolongation, typically 4 or 5 vowels, depending on the context. This could include مد واجب متصل (Madd Wajib Muttasil). Example: Words like "سماء"',
  },
  {
    color: "#e67e22",
    titleAr: "مد ٢ أو ٤ أو ٦ حركات",
    subtitleAr: "مد جائز",
    bodyAr:
      'اللون البرتقالي يشير لإمكانية المد بمقدار حركتين أو ٤ أو ٦ حركات في حالة المد العارض للسكون. مثال: عند الوقف على كلمة "العالمين"',
    titleEn: "Madd: 2, 4, or 6",
    subtitleEn: "Permissible Prolongation",
    bodyEn:
      'The orange color marks elongations that vary between 2, 4, or 6 vowels. This occurs in situations like مد عارض للسكون (Madd \'Aarid Li-Sukoon). Example: At the end of "العالمين" when stopping.',
  },
  {
    color: "#f0c040",
    titleAr: "مد طبيعي حركتين",
    subtitleAr: "مد طبيعي",
    bodyAr: 'اللون الأصفر يمثل المد الطبيعي بمقدار حركتين. مثال: "عَظِيم"',
    titleEn: "Madd: 2",
    subtitleEn: "Normal Prolongation",
    bodyEn:
      'The yellow color represents a simple elongation of 2 vowels. This applies to مد طبيعي (Madd Tabee\'i). Example: "عَظِيم"',
  },
  {
    color: "#27ae60",
    titleAr: "غنة",
    subtitleAr: "صوت الغنة مع أحكام النون والميم",
    bodyAr:
      "يشير اللون الأخضر لصوت الغنة الذي يخرج من الخيشوم عند النطق بحرفي النون والميم. يُقدر زمنها عادة بمقدار حركتين وتحدث مع أحكام النون الساكنة والتنوين وأحكام الميم الساكنة:\n\n• في حالة النون والميم المشددتين، مثل (فَإِنَّهم)\n\n• في حالة الإقلاب عندما تأتي باء (ب) بعد نون ساكنة أو تنوين (نٌ / ـٌ)، يتم تحويل النون الساكنة/ التنوين إلى ميم مع إعطائها زمن للغنة\nأمثلة:\n(مِن بَعد) قلب النون لميم فتنطق (مِمـبَعد)\n(سَمِيعٌ بَصِير) نقلب التنوين لميم فتنطق (سَميعـمـبَصير)\n\n• في حالة الإخفاء الحقيقي عندما يأتي حرف من حروف الإخفاء الخمسة عشر (ص، ذ، ث، ك، ج، ش، ق، س، د، ط، ز، ف، ت، ض، ظ) بعد نون ساكنة أو تنوين (نٌ / ـٌ) يتم إخفاء صوت النون مع الإبقاء على صوت الغنة\nأمثلة:\n(أَن تَخشَوه) تخفى النون مع إعطاء زمن للغنة ثم يتم نطق التاء (أَ ـتَخشَوه)\n(كُتُبٌ قَيِّمَة) تخفى النون مع إعطاء زمن للغنة ثم يتم نطق القاف (كُتُبٌـقَيِّمَة)\n\n• في حالة الإدغام عندما يأتي حرف من حروف الإدغام الجزئي (ينمو) بعد نون ساكنة أو تنوين (ن / ـٌ) فتدغم النون الساكنة بما بعدها إدغاما جزئيًا\nأمثلة:\n(مَن يَقُول) تدغم النون بالياء مع إعطاء زمن للغنة فتنطق (مِيـيَقول)\n(رَحِيمٌ وَدُود) يدغم التنوين في الواو مع إعطاء زمن للغنة فتنطق (رَحِيمُـوَدود)\n\n• في حالة الإخفاء الشفوي عندما تأتي (ب) بعد ميم ساكنة (م) يتم نطقها مع إعطاء زمن للغنة\nأمثلة:\n(وَآمَنتُم بِرَسُلي) يتم إعطاء لغنة الميم فتنطق (وَآمـتُمـبِرَسُلي)",
    titleEn: "Ghunnah",
    subtitleEn: "Nasalization",
    bodyEn:
      'The green color indicates Ghunnah, a nasal sound that resonates from the nose and lasts for two vowels. Ghunnah occurs in several cases:\n\n• When ن (Noon) or م (Meem) carries shaddah (emphasis), such as in فَإِنَّهُم.\n\n• When Noon Sakinah (نْ) or Tanween (ـٌ) is followed by Baa (ب), a small Meem (م) is added and pronounced with Ghunnah. This is known as Iqlaab (inversion).\nExamples:\nمِن بَعد — Pronounced as "Mimba\'d", with Ghunnah on the second Meem (م).\nسَمِيعٌ بَصِير — Pronounced as "Sami\'um Basir", where the Tanween is converted into Meem with Ghunnah.\n\n• When Noon Sakinah (نْ) or Tanween (ـٌ) is followed by one of the fifteen letters of Ikhfaa\' (ث، ج، د، ذ، ز، س، ش، ص، ض، ط، ظ، ف، ق، ك، ت). In these cases, the sound of the Noon (ن) or Tanween (ـٌ) is hidden (the tongue does not touch the roof of the mouth) and it is pronounced instead with Ghunnah.\nExamples:\nأَن تَخشَوه\nكُتُبٌ قَيِّمَة\n\n• When the letters of Idghaam with Ghunnah (Yaa ي, Noon ن, Meem م, and Waw و) follow a Noon Sakinah (نْ) or Tanween (ـٌ), they are pronounced with Ghunnah.\nExamples:\nمَن يَقُول — Pronounced as "Mayyaqool" (Noon merges into Yaa with Ghunnah).\nرَحِيمٌ وَدُود — Pronounced as "Rahiimuw-waduud" (Tanween merges into Waw with Ghunnah).\n\n• When Meem Sakinah (مْ) is followed by a Baa (ب), it is pronounced with a nasalized Meem sound (م). Known as Ikhfaa\' Shafawi, an example of this is: وَآمَنتُم بِرَسُلي',
  },
  {
    color: "#5dade2",
    titleAr: "قلقلة",
    subtitleAr: "صوت صدى",
    bodyAr:
      'يوضح اللون السماوي حروف القلقلة المجموعة في (قطب جد) عندما تكون ساكنة (مثل، "أحد"). عند النطق بها يصاحبها نبرة قوية، خصوصا عندما تكون في آخر الكلمة ويتم الوقف عليها.',
    titleEn: "Qalqala",
    subtitleEn: "Echoing Sound",
    bodyEn:
      'The light blue color identifies the letters of Qalqala (ق ط ب ج د) when they have سكون (e.g., "أحد"). These letters are pronounced with a slight echo or bouncing sound, especially at the end of a verse or pause.',
  },
  {
    color: "#2980b9",
    titleAr: "تفخيم",
    subtitleAr: "ثقل في النطق بالحروف المفخمة",
    bodyAr:
      'يوضح اللون الأزرق مواضع تفخيم حرف الراء بالإضافة لجميع حروف الاستعلاء المجموعة في (خص ضغط قظ) والتي دائما ما تكون مفخمة. أمثلة: "المستقيم"، "الصالحات"، "خالدين"، "الحرام".',
    titleEn: "Tafkhim",
    subtitleEn: "Emphatic Pronunciation of Heavy Letters",
    bodyEn:
      'The dark blue color highlights ر (Ra\') when pronounced with tafkhim (a heavy, emphatic sound), as well as all other letters of isti\'laa (elevation), which include: خ، ص، ض، غ، ط، ق، ظ. These letters are pronounced with a full, resonant sound. Examples: "الحرام", "خالدين", "الصالحات","المستقيم".',
  },
  {
    color: "#95a5a6",
    titleAr: "حرف لا ينطق",
    subtitleAr: "حرف مهمل في النطق",
    bodyAr:
      "يوضح اللون الرمادي الحروف والتشكيل الذي لا يُنطق ويتم إدغامه/استيعابه ولا يساهم بصوت أثناء التلاوة. أمثلة: لام الشمس في (الشمس)، ونون كان لم (كان لم يسجد) تُنطق كـ (كاللم).",
    titleEn: "Silent",
    subtitleEn: "Unannounced Pronunciation",
    bodyEn:
      "The grey color highlights letters that are silent and diacritics that are merged/assimilated and do not contribute any sound during recitation. Examples include the ل in الشمس and the ن in كان لم pronounced as كالّم instead.",
  },
];

interface TajweedInfoModalProps {
  open: boolean;
  onClose: () => void;
  isNight: boolean;
  lang: string;
  isRTL: boolean;
}

const TajweedInfoModal: React.FC<TajweedInfoModalProps> = ({
  open,
  onClose,
  isNight,
  lang,
  isRTL,
}) => {
  const [expanded, setExpanded] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isAr = lang === "ar";

  return (
    <div
      className={"tjm-backdrop" + (isNight ? " tjm--night" : "")}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      dir={isRTL ? "rtl" : "ltr"}
    >
      <div className="tjm-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="tjm-handle" />
        <div className="tjm-header">
          <span className="tjm-title">
            {isAr ? "دليل ألوان التجويد" : "Tajweed Color Guide"}
          </span>
          <button className="tjm-close" onClick={onClose} aria-label="Close">
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>
        <div className="tjm-body">
          {TAJWEED_RULES.map((rule, i) => {
            const isOpen = expanded === i;
            return (
              <div
                key={i}
                className={"tjm-rule" + (isOpen ? " tjm-rule--open" : "")}
              >
                <button
                  className="tjm-rule-header"
                  onClick={() => setExpanded(isOpen ? null : i)}
                >
                  <span
                    className="tjm-dot"
                    style={{ background: rule.color }}
                  />
                  <div className="tjm-rule-titles">
                    <span className="tjm-rule-title">
                      {isAr ? rule.titleAr : rule.titleEn}
                    </span>
                    <span className="tjm-rule-subtitle">
                      {isAr ? rule.subtitleAr : rule.subtitleEn}
                    </span>
                  </div>
                  <svg
                    className="tjm-chevron"
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  >
                    <polyline points="18 15 12 9 6 15" />
                  </svg>
                </button>
                {isOpen && (
                  <div className="tjm-rule-body">
                    {(isAr ? rule.bodyAr : rule.bodyEn)
                      .split("\n")
                      .map((line, j) =>
                        line === "" ? <br key={j} /> : <p key={j}>{line}</p>,
                      )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// ── Sub-components ────────────────────────────────────────────────────────────
interface ToggleRowProps {
  icon: React.ReactNode;
  label: string;
  desc?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  onInfo?: () => void;
  /** Makes the row an onboarding tour target. */
  tour?: TourRef;
}
const ToggleRow: React.FC<ToggleRowProps> = ({
  icon,
  label,
  desc,
  checked,
  onChange,
  onInfo,
  tour,
}) => (
  <div className="settings-row" {...(tour ? tourAttr(tour) : {})}>
    <div className="settings-row-info">
      <span className="settings-row-icon">{icon}</span>
      <div className="settings-row-text">
        <p className="settings-row-label">{label}</p>
        {desc && <p className="settings-row-desc">{desc}</p>}
      </div>
    </div>
    <div className="settings-row-controls">
      {onInfo && (
        <button
          type="button"
          className="settings-info-btn"
          onClick={onInfo}
          aria-label="Info"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="10" />
            <line
              x1="12"
              y1="8"
              x2="12"
              y2="8"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <line x1="12" y1="12" x2="12" y2="16" />
          </svg>
        </button>
      )}
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  </div>
);

interface SelectRowProps {
  icon: React.ReactNode;
  label: string;
  desc?: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  night?: boolean;
  /** Makes the row an onboarding tour target. */
  tour?: TourRef;
}
const SelectRow: React.FC<SelectRowProps> = ({
  icon,
  label,
  desc,
  value,
  options,
  onChange,
  night,
  tour,
}) => (
  <div className="settings-row settings-row--select" {...(tour ? tourAttr(tour) : {})}>
    <div className="settings-row-info">
      <span className="settings-row-icon">{icon}</span>
      <div className="settings-row-text">
        <p className="settings-row-label">{label}</p>
        {desc && <p className="settings-row-desc">{desc}</p>}
      </div>
    </div>
    <InlineSelect
      value={value}
      options={options}
      onChange={onChange}
      night={night}
    />
  </div>
);

interface SliderRowProps {
  icon: React.ReactNode;
  label: string;
  desc?: string;
  value: number;
  min: number;
  max: number;
  unit?: string;
  onChange: (v: number) => void;
}
const SliderRow: React.FC<SliderRowProps> = ({
  icon,
  label,
  desc,
  value,
  min,
  max,
  unit,
  onChange,
}) => (
  <div className="settings-row settings-row-slider">
    <div className="settings-row-info">
      <span className="settings-row-icon">{icon}</span>
      <div className="settings-row-text">
        <p className="settings-row-label">{label}</p>
        {desc && <p className="settings-row-desc">{desc}</p>}
      </div>
    </div>
    <div className="settings-slider-wrap" dir="ltr">
      <input
        type="range"
        className="settings-slider"
        min={min}
        max={max}
        step={1}
        value={value}
        // Force LTR direction so dragging right always increases the value,
        // regardless of the page's RTL document direction.
        dir="ltr"
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="settings-slider-val">
        {value}
        {unit}
      </span>
    </div>
  </div>
);

// ── Main Component ────────────────────────────────────────────────────────────
const Settings: React.FC = () => {
  const history = useHistory();
  const { isNight, setTheme } = useTheme();
  const { lang, setLang, t, isRTL } = useLang();
  const [s, setS] = useState<AppSettings>(loadSettings);
  const [saved, setSaved] = useState(false);
  const [tajweedInfoOpen, setTajweedInfoOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [syncState, setSyncState] = useState<SyncState | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncNote, setSyncNote] = useState<string | null>(null);
  const [prayerReminderError, setPrayerReminderError] = useState(false);
  const [azkarReminderError, setAzkarReminderError] = useState(false);
  const streak = useStreakReminder();
  const [fastingReminderError, setFastingReminderError] = useState(false);
  const [reminderHealth, setReminderHealth] = useState<ReminderHealth | null>(null);
  const tours = useTours();
  const oc = ONBOARDING_COPY[lang].settings;
  const [tipsReset, setTipsReset] = useState(false);
  usePageTour(["settings", "settings.mushaf", "settings.fasting"]);

  // What the store already holds, so only a real change is saved: a save on
  // opening the page would stamp defaults as an edit that beats the cloud.
  const loaded = useRef(s);

  // Sync applied newer settings: show them, so the next toggle here does not
  // write this copy back over them on every device. A change still waiting for
  // the save delay is kept on top and saved with them.
  useSyncRefresh(["settings"], () => {
    const before = loaded.current;
    const fresh = loadSettings();
    loaded.current = fresh;
    setS((prev) => {
      const pending = (Object.keys(prev) as (keyof AppSettings)[]).filter((k) => prev[k] !== before[k]);
      if (pending.length === 0) return fresh;
      const next = { ...fresh };
      for (const k of pending) (next as Record<string, unknown>)[k] = prev[k];
      return next;
    });
    setSaved(false);
  });

  // Debounced auto-save — avoids hammering localStorage during slider drags
  // and prevents the "saved ✓" flag from flicker-restarting on every tick.
  useEffect(() => {
    if (s === loaded.current) return;
    const writeT = setTimeout(() => {
      saveSettings(s);
      // After the save, so page fetches that read the stored mushaf agree.
      reconcileMushafSelection();
      setSaved(true);
    }, 250);
    const clearT = setTimeout(() => setSaved(false), 1500);
    return () => {
      clearTimeout(writeT);
      clearTimeout(clearT);
    };
  }, [s]);

  const set = <K extends keyof AppSettings>(key: K, val: AppSettings[K]) =>
    setS((prev) => ({ ...prev, [key]: val }));

  const resetAll = () => {
    setS({ ...DEFAULTS });
    setTheme("night");
    setLang("ar");
  };

  const ts = t.settings;

  // Load the last-known sync status on mount so the readout is populated
  // even before the user ever taps "Sync now" — sync also runs silently on
  // app resume, so this surface is the only place that record is visible.
  useEffect(() => {
    if (!SHOW_CONTENT_SYNC) return;
    getSyncStatus().then(setSyncState).catch(() => {});
  }, []);

  // Reconcile the toggle with native truth on mount. `s.prayerReminders` is
  // seeded from localStorage, which can drift from the real native state
  // (e.g. cleared storage while native still has remindersEnabled=true) —
  // native wins, since it is what actually decides whether alarms fire.
  useEffect(() => {
    getReminders()
      .then(({ enabled }) =>
        setS((prev) =>
          prev.prayerReminders === enabled
            ? prev
            : { ...prev, prayerReminders: enabled },
        ),
      )
      .catch(() => {});
    getAzkarReminders()
      .then((enabled) =>
        setS((prev) =>
          prev.azkarReminders === enabled
            ? prev
            : { ...prev, azkarReminders: enabled },
        ),
      )
      .catch(() => {});
    getFastingReminders()
      .then((enabled) =>
        setS((prev) =>
          prev.fastingReminders === enabled
            ? prev
            : { ...prev, fastingReminders: enabled },
        ),
      )
      .catch(() => {});
  }, []);

  // Re-read whenever the page becomes visible again: both fixes happen in
  // system screens, and coming back from one is not a page navigation.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") {
        getReminderHealth().then(setReminderHealth).catch(() => {});
      }
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  const remindersOn =
    s.prayerReminders || s.azkarReminders || s.fastingReminders || streak.enabled;
  const needsExactAlarms = remindersOn && reminderHealth?.exactAlarms === false;
  const needsBatteryExemption =
    remindersOn &&
    reminderHealth?.aggressiveBattery === true &&
    !reminderHealth.batteryUnrestricted;

  const handleSyncNow = async () => {
    setSyncing(true);
    setSyncNote(null);
    try {
      const res = await runSync({ force: true });
      // Every outcome needs a word, or tapping the button looks broken.
      // runSync resolves rather than throwing for the non-error cases, so
      // these must be read from the result, not caught.
      if (res.reason === "offline") {
        // Neutral, not a failure — there is simply no connection right now.
        setSyncNote(ts.syncOffline);
      } else if (res.reason === "no-resources") {
        // Nothing is tracked yet: no tafsir downloaded, no audio cached. This
        // is the state every fresh install starts in.
        setSyncNote(ts.syncNothingToSync);
      } else if (res.ran) {
        setSyncNote(ts.syncUpToDate);
      }
      setSyncState(await getSyncStatus());
    } catch {
      setSyncNote(ts.syncFailed);
    } finally {
      setSyncing(false);
    }
  };

  const handlePrayerRemindersToggle = async (checked: boolean) => {
    if (checked) {
      const ok = await enableReminders();
      if (!ok) {
        setPrayerReminderError(true);
        return;
      }
      setPrayerReminderError(false);
      set("prayerReminders", true);
    } else {
      await setReminders({ enabled: false });
      setPrayerReminderError(false);
      set("prayerReminders", false);
    }
  };

  const handleAzkarRemindersToggle = async (checked: boolean) => {
    if (checked) {
      const ok = await enableAzkarReminders();
      setAzkarReminderError(!ok);
      if (ok) set("azkarReminders", true);
    } else {
      await setAzkarReminders(false);
      setAzkarReminderError(false);
      set("azkarReminders", false);
    }
  };

  const handleFastingRemindersToggle = async (checked: boolean) => {
    if (checked) {
      const ok = await enableFastingReminders();
      setFastingReminderError(!ok);
      if (ok) set("fastingReminders", true);
    } else {
      await setFastingReminders(false);
      setFastingReminderError(false);
      set("fastingReminders", false);
    }
  };

  return (
    <IonPage>
      <IonContent fullscreen>
        <div className="settings-page-wrapper">
          <div className="settings-container">
            {/* ── Language — two-button row per design index.html ── */}
            <div className="settings-section" {...tourAttr("settings.look")}>
              <p className="settings-section-title">{ts.sectionLanguage}</p>
              <div className="settings-card">
                <div className="settings-row settings-row-stack">
                  <p className="settings-row-label">{ts.language}</p>
                  <div className="settings-lang-row">
                    <button
                      type="button"
                      className={
                        "settings-lang-btn" +
                        (lang === "ar" ? " is-active" : "")
                      }
                      onClick={() => setLang("ar")}
                    >
                      {ts.arabic}
                    </button>
                    <button
                      type="button"
                      className={
                        "settings-lang-btn" +
                        (lang === "en" ? " is-active" : "")
                      }
                      onClick={() => setLang("en")}
                    >
                      {ts.english}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* ── Appearance ── */}
            <div className="settings-section" {...tourAttr("settings.look")}>
              <p className="settings-section-title">{ts.sectionAppearance}</p>
              <div className="settings-card">
                <ToggleRow
                  icon={ICONS.moon}
                  label={ts.nightMode}
                  desc={ts.nightModeDesc}
                  checked={isNight}
                  onChange={(v) => setTheme(v ? "night" : "day")}
                />
              </div>
            </div>

            {/* ── Quran ── */}
            <div className="settings-section">
              <p className="settings-section-title">{ts.sectionQuran}</p>
              <div className="settings-card">
                <SelectRow
                  icon={ICONS.book}
                  label={ts.mushafLabel}
                  desc={ts.mushafLabelDesc}
                  value={s.mushaf}
                  options={MUSHAF_OPTIONS.map((m) => ({
                    value: m.kind,
                    label: lang === "ar" ? m.labelAr : m.labelEn,
                  }))}
                  onChange={(v) => set("mushaf", v as MushafKind)}
                  night={isNight}
                  tour="settings.mushaf.select"
                />
                <ToggleRow
                  icon={ICONS.palette}
                  label={ts.tajweed}
                  desc={ts.tajweedDesc}
                  checked={s.showTajweedColors}
                  onChange={(v) => set("showTajweedColors", v)}
                  onInfo={() => setTajweedInfoOpen(true)}
                />
              </div>
            </div>

            {/* ── Offline content (Content Sync) — debug/dev builds only ── */}
            {SHOW_CONTENT_SYNC && (
              <div className="settings-section" {...tourAttr("settings.sync")}>
                <p className="settings-section-title">{ts.sectionSync}</p>
                <div className="settings-card">
                  <div className="settings-row">
                    <div className="settings-row-info">
                      <span className="settings-row-icon">{ICONS.refresh}</span>
                      <div className="settings-row-text">
                        <p className="settings-row-label">{ts.syncLastSynced}</p>
                        <p className="settings-row-desc">
                          {syncState?.lastSyncedAt
                            ? `${relativeDays(syncState.lastSyncedAt, ts)} · ${new Date(
                                syncState.lastSyncedAt,
                              ).toLocaleDateString(lang === "ar" ? "ar" : "en", {
                                year: "numeric",
                                month: "short",
                                day: "numeric",
                              })}`
                            : ts.syncNever}
                        </p>
                        {isSyncOverdue(syncState?.lastSyncedAt ?? null) && (
                          <p className="settings-sync-note settings-sync-note--overdue">
                            {ts.syncOverdue}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="settings-row-controls">
                      <button
                        type="button"
                        className="settings-sync-btn"
                        onClick={handleSyncNow}
                        disabled={syncing}
                      >
                        {syncing ? ts.syncRunning : ts.syncNow}
                      </button>
                    </div>
                  </div>
                  <div className="settings-row">
                    <div className="settings-row-info">
                      <div className="settings-row-text">
                        <p className="settings-row-label">{ts.syncTracked}</p>
                        <p className="settings-row-desc">
                          {syncState?.trackedResources.length ?? 0}
                        </p>
                      </div>
                    </div>
                  </div>
                  {syncNote && (
                    <div className="settings-row">
                      <p
                        className={
                          "settings-sync-note" +
                          (syncNote === ts.syncOffline
                            ? " settings-sync-note--offline"
                            : "")
                        }
                      >
                        {syncNote}
                      </p>
                    </div>
                  )}
                  {!syncNote && syncState?.lastError && (
                    <div className="settings-row">
                      <p className="settings-sync-note settings-sync-note--error">
                        {ts.syncFailed}: {syncState.lastError}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── Azkar ── */}
            <div className="settings-section">
              <p className="settings-section-title">{ts.sectionAzkar}</p>
              <div className="settings-card">
                <ToggleRow
                  icon={ICONS.vibrate}
                  label={ts.azkarVibration}
                  desc={ts.azkarVibrationDesc}
                  checked={s.azkarVibration}
                  onChange={(v) => set("azkarVibration", v)}
                />
                <ToggleRow
                  icon={ICONS.bell}
                  label={ts.azkarCounterSound}
                  desc={ts.azkarCounterSoundDesc}
                  checked={s.azkarCounterSound}
                  onChange={(v) => set("azkarCounterSound", v)}
                />
              </div>
            </div>

            {/* ── Notifications ── */}
            <div className="settings-section">
              <p className="settings-section-title">
                {ts.sectionNotifications}
              </p>
              <div className="settings-card" {...tourAttr("settings.reminders")}>
                <ToggleRow
                  icon={ICONS.mosque}
                  label={ts.prayerReminders}
                  desc={ts.prayerRemindersDesc}
                  checked={s.prayerReminders}
                  onChange={(v) => {
                    void handlePrayerRemindersToggle(v);
                  }}
                />
                {prayerReminderError && (
                  <div className="settings-row">
                    <p className="settings-sync-note settings-sync-note--error">
                      {t.prayerTimes.locationDenied}
                    </p>
                  </div>
                )}
                <ToggleRow
                  icon={ICONS.beads}
                  label={ts.azkarReminders}
                  desc={ts.azkarRemindersDesc}
                  checked={s.azkarReminders}
                  onChange={(v) => {
                    void handleAzkarRemindersToggle(v);
                  }}
                />
                {azkarReminderError && (
                  <div className="settings-row">
                    <p className="settings-sync-note settings-sync-note--error">
                      {ts.notificationsDenied}
                    </p>
                  </div>
                )}
                <ToggleRow
                  icon={ICONS.fastingDay}
                  label={ts.fastingReminders}
                  desc={ts.fastingRemindersDesc}
                  checked={s.fastingReminders}
                  onChange={(v) => {
                    void handleFastingRemindersToggle(v);
                  }}
                  tour="settings.fasting.switch"
                />
                {fastingReminderError && (
                  <div className="settings-row">
                    <p className="settings-sync-note settings-sync-note--error">
                      {ts.notificationsDenied}
                    </p>
                  </div>
                )}
                {streak.visible && (
                  <>
                    <ToggleRow
                      icon={ICONS.book}
                      label={ts.streakReminder}
                      desc={ts.streakReminderDesc}
                      checked={streak.enabled}
                      onChange={(v) => {
                        void streak.toggle(v);
                      }}
                    />
                    {streak.enabled && (
                      <div className="settings-row">
                        <div className="settings-row-info">
                          <div className="settings-row-text">
                            <p className="settings-row-label">{t.hifz.streakReminderAt}</p>
                          </div>
                        </div>
                        <StreakReminderTime
                          minuteOfDay={streak.minuteOfDay}
                          lang={lang}
                          label={t.hifz.streakReminderAt}
                          onChange={(m) => {
                            void streak.setMinute(m);
                          }}
                        />
                      </div>
                    )}
                    {streak.denied && (
                      <div className="settings-row">
                        <p className="settings-sync-note settings-sync-note--error">
                          {ts.notificationsDenied}
                        </p>
                      </div>
                    )}
                  </>
                )}
                {needsExactAlarms && (
                  <div className="settings-row">
                    <div className="settings-row-info">
                      <div className="settings-row-text">
                        <p className="settings-row-label">{ts.remindersLate}</p>
                        <p className="settings-row-desc">{ts.exactAlarmsDesc}</p>
                      </div>
                    </div>
                    <button
                      className="settings-sync-btn"
                      onClick={() => void requestExactAlarms()}
                    >
                      {ts.allow}
                    </button>
                  </div>
                )}
                {needsBatteryExemption && (
                  <div className="settings-row">
                    <div className="settings-row-info">
                      <div className="settings-row-text">
                        <p className="settings-row-label">{ts.remindersLate}</p>
                        <p className="settings-row-desc">{ts.batteryRestrictedDesc}</p>
                      </div>
                    </div>
                    <button
                      className="settings-sync-btn"
                      onClick={() => void openAppSettings()}
                    >
                      {ts.openSettings}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* ── Tours & tips ── */}
            <div className="settings-section" {...tourAttr("settings.tours")}>
              <p className="settings-section-title">{oc.section}</p>
              <div className="settings-card">
                <div className="settings-row">
                  <div className="settings-row-info">
                    <div className="settings-row-text">
                      <p className="settings-row-label">{oc.welcome}</p>
                      <p className="settings-row-desc">{oc.welcomeDesc}</p>
                    </div>
                  </div>
                  <button className="settings-sync-btn" onClick={tours.showWelcome}>
                    {oc.show}
                  </button>
                </div>
                <div className="settings-row">
                  <div className="settings-row-info">
                    <div className="settings-row-text">
                      <p className="settings-row-label">{oc.tips}</p>
                      <p className="settings-row-desc">{oc.tipsDesc}</p>
                    </div>
                  </div>
                  <button
                    className="settings-sync-btn"
                    onClick={() => {
                      tours.resetTours();
                      setTipsReset(true);
                    }}
                  >
                    {oc.replay}
                  </button>
                </div>
                {tipsReset && (
                  <div className="settings-row">
                    <p className="settings-sync-note" role="status">
                      {oc.tipsDone}
                    </p>
                  </div>
                )}
                {tours.hasReleases && (
                  <div className="settings-row">
                    <div className="settings-row-info">
                      <div className="settings-row-text">
                        <p className="settings-row-label">{oc.whatsNew}</p>
                        <p className="settings-row-desc">{oc.whatsNewDesc}</p>
                      </div>
                    </div>
                    <button className="settings-sync-btn" onClick={tours.showWhatsNew}>
                      {oc.show}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* ── Reset ── */}
            <div className="settings-section">
              <p className="settings-section-title">{ts.sectionReset}</p>
              <div className="settings-card">
                <div className="settings-row">
                  <div className="settings-row-info">
                    <span className="settings-row-icon">{ICONS.refresh}</span>
                    <div className="settings-row-text">
                      <p className="settings-row-label">{ts.resetDefaults}</p>
                      <p className="settings-row-desc">
                        {ts.resetDefaultsDesc}
                      </p>
                    </div>
                  </div>
                  <button
                    className="settings-action-btn"
                    onClick={() => setResetConfirmOpen(true)}
                  >
                    {ts.resetButton}
                  </button>
                </div>
              </div>
            </div>

            {/* ── Version ── */}
            <div className="settings-version">
              <p>
                <strong>{t.appName}</strong>
              </p>
              <p>{ts.version}</p>
            </div>
          </div>
        </div>
      </IonContent>
      <BottomNavBar active="more" fixed />
      <TajweedInfoModal
        open={tajweedInfoOpen}
        onClose={() => setTajweedInfoOpen(false)}
        isNight={isNight}
        lang={lang}
        isRTL={isRTL}
      />
      {resetConfirmOpen && (
        <div
          className="settings-confirm-backdrop"
          onClick={() => setResetConfirmOpen(false)}
          dir={isRTL ? "rtl" : "ltr"}
        >
          <div
            className="settings-confirm-dialog"
            onClick={(e) => e.stopPropagation()}
            role="alertdialog"
            aria-modal="true"
          >
            <p className="settings-confirm-title">{ts.resetConfirmTitle}</p>
            <p className="settings-confirm-body">{ts.resetConfirmMessage}</p>
            <div className="settings-confirm-actions">
              <button
                className="settings-confirm-cancel"
                onClick={() => setResetConfirmOpen(false)}
              >
                {ts.resetConfirmCancel}
              </button>
              <button
                className="settings-confirm-yes"
                onClick={() => {
                  setResetConfirmOpen(false);
                  resetAll();
                }}
              >
                {ts.resetConfirmYes}
              </button>
            </div>
          </div>
        </div>
      )}
    </IonPage>
  );
};

export default Settings;
