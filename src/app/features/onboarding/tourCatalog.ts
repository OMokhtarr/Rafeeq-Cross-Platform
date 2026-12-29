/**
 * What the onboarding shows: the welcome slides, every page tour's steps, and
 * the "What's new" releases. Content only. The words live in onboardingCopy.ts
 * and the rules in tourLogic.ts.
 *
 * A step's target is the element carrying `data-tour="<tourId>.<key>"`
 * (spread `tourAttr(...)` onto it). A step whose target is not on screen is
 * skipped, so steps for conditional UI are safe.
 *
 * Steps, slides and release features may carry `platforms`: they are then
 * shown only there (TOURS, WELCOME_SLIDES and RELEASES are already filtered
 * for the running platform). Where a step's wording depends on the platform,
 * give each wording its own key, both on the same element.
 *
 * Shipping a feature later:
 *  1. Add a tour with a NEW id here (+ copy, + data-tour targets, + the page's
 *     usePageTour list).
 *  2. Add a Release whose feature (with a NEW key) points at that route and
 *     tour id. Bump versionName in android/app/build.gradle as usual; the
 *     What's new heading reads it, so no version number goes here.
 */

import { Capacitor } from "@capacitor/core";

export type Gesture = "swipe" | "longPress" | "doubleTap";

interface PlatformLimited {
  /** Where it applies, as Capacitor names platforms; everywhere when absent. */
  platforms?: string[];
}

/** The items that apply on [platform]. */
function forPlatform<T extends PlatformLimited>(items: T[], platform: string): T[] {
  return items.filter((item) => !item.platforms || item.platforms.includes(platform));
}

const PLATFORM = Capacitor.getPlatform();

const HAS_WIDGET = ["android", "ios"];
const NO_WIDGET = ["web"];

export interface TourStep extends PlatformLimited {
  key: string;
  gesture?: Gesture;
  /** Ring every matching element together instead of only the first. */
  union?: boolean;
}

export type TourId =
  | "home"
  | "viewer"
  | "viewer.verseSheet"
  | "viewer.playbackSheet"
  | "viewer.playbackBar"
  | "viewer.reciteBar"
  | "viewer.reciteReveal"
  | "viewer.savedRecitations"
  | "viewer.review"
  | "viewer.reveal"
  | "viewer.listen"
  | "viewer.listenSheet"
  | "viewer.recite"
  | "viewer.landscape"
  | "viewer.similar"
  | "viewer.surahName"
  | "viewer.similarSheet"
  | "surahJuz"
  | "search"
  | "search.voice"
  | "quizList"
  | "quizSetup"
  | "quizSetup.crossSurah"
  | "azkar"
  | "azkar.passages"
  | "azkarCategory"
  | "hifzSetup"
  | "hifzDashboard"
  | "hifzDashboard.today"
  | "hifzDashboard.streakCare"
  | "hifzSessions"
  | "more"
  | "feelings"
  | "feelings.new"
  | "feelings.detail"
  | "prayerTimes.setup"
  | "prayerTimes"
  | "prayerTimes.alarms"
  | "prayerTimes.calendar"
  | "tracker"
  | "bookmarks"
  | "bookmarks.pages"
  | "settings"
  | "settings.mushaf"
  | "settings.fasting"
  | "settings.widgets"
  | "widgets"
  | "mushafType"
  | "tafsirLibrary"
  | "account"
  | "account.sync";

/** Every step on every platform; pages read TOURS. */
export const ALL_TOURS: Record<TourId, TourStep[]> = {
  home: [{ key: "tabs" }, { key: "more" }],
  viewer: [
    { key: "swipe", gesture: "swipe" },
    { key: "pill" },
    { key: "play", gesture: "longPress" },
    { key: "hide" },
    { key: "verse", gesture: "longPress" },
    { key: "nav", union: true },
    { key: "immersive", gesture: "doubleTap" },
  ],
  "viewer.verseSheet": [{ key: "actions" }, { key: "tafsir" }, { key: "swipe", gesture: "swipe" }],
  "viewer.playbackSheet": [{ key: "range" }, { key: "quick" }, { key: "reciter" }, { key: "speed" }],
  "viewer.playbackBar": [{ key: "controls" }],
  "viewer.reciteBar": [{ key: "transcript" }, { key: "counters" }, { key: "stop" }],
  // Its own tour: the reveal buttons only appear once the verse is recognised,
  // well after the recording (and the tour above) has started.
  "viewer.reciteReveal": [{ key: "reveal", union: true }],
  // Only the phone apps record a recitation.
  "viewer.savedRecitations": [{ key: "button", platforms: ["android", "ios"] }],
  "viewer.review": [
    { key: "hearMe", platforms: ["android", "ios"] },
    { key: "save", platforms: ["android", "ios"] },
  ],
  "viewer.reveal": [{ key: "word" }, { key: "verse" }],
  // Features announced in What's new after the tours above. Each has its own
  // id so users who have seen the viewer and sheet tours still get them.
  "viewer.listen": [{ key: "play" }],
  "viewer.listenSheet": [{ key: "gap" }, { key: "downloads" }],
  "viewer.recite": [{ key: "play", gesture: "longPress" }],
  "viewer.landscape": [{ key: "page" }],
  "viewer.similar": [{ key: "verse", gesture: "longPress" }],
  "viewer.surahName": [{ key: "pill" }],
  "viewer.similarSheet": [{ key: "button" }],
  surahJuz: [{ key: "tabs" }],
  search: [{ key: "input" }, { key: "recents" }],
  // The mic exists only in the phone apps.
  "search.voice": [{ key: "mic", platforms: ["android", "ios"] }],
  quizList: [{ key: "ayah" }, { key: "mutashabihat" }, { key: "nehayat" }],
  quizSetup: [{ key: "mode" }, { key: "scope" }, { key: "count" }, { key: "start" }],
  // Similar Verses only: "Between surahs only" lives on the Advanced tab.
  "quizSetup.crossSurah": [{ key: "tab" }],
  azkar: [{ key: "mine" }, { key: "progress" }],
  // The Qur'an passages now read in full; points at the morning azkar.
  "azkar.passages": [{ key: "morning" }],
  azkarCategory: [{ key: "counter" }, { key: "star" }, { key: "swipe", gesture: "swipe" }, { key: "ref" }],
  hifzSetup: [{ key: "add" }, { key: "goal" }, { key: "generate" }],
  hifzDashboard: [{ key: "hero", gesture: "swipe" }, { key: "streak" }, { key: "sessions" }],
  // Added with the "sessions today" sheet. Its own id so users who have seen
  // the dashboard tour above still get this step.
  "hifzDashboard.today": [{ key: "chip" }],
  // The streak reminder and streak restore. The restore card only shows after a
  // long streak is lost; its step is skipped until then.
  "hifzDashboard.streakCare": [{ key: "streak" }, { key: "restore" }],
  hifzSessions: [{ key: "done" }, { key: "open" }],
  more: [{ key: "cards" }],
  feelings: [{ key: "grid" }],
  // The feelings added after the tour above, one step each: they sit apart
  // in the grid, so a ring round both would take in other tiles too.
  "feelings.new": [{ key: "lonely" }, { key: "guilty" }],
  "feelings.detail": [{ key: "verse" }, { key: "duas" }],
  // Split so the next-prayer / Qibla / menu steps still play the first time a
  // location exists, rather than being marked seen while only "grant" showed.
  "prayerTimes.setup": [{ key: "grant" }],
  prayerTimes: [
    { key: "next" },
    // iOS lets the compass start only from a tap; the button shows until then.
    { key: "compass", platforms: ["ios"] },
    { key: "qibla" },
    { key: "options" },
  ],
  // Announced in 1.2.0. Its own id so existing users, who have seen the tour
  // above, still get it from "Show me".
  "prayerTimes.alarms": [{ key: "menu" }],
  "prayerTimes.calendar": [{ key: "button" }],
  tracker: [
    { key: "item" },
    { key: "locked" },
    { key: "shortcut", gesture: "longPress" },
    { key: "strip", union: true },
    { key: "header" },
  ],
  bookmarks: [{ key: "tabs" }],
  // Absent until a page has been opened in the mushaf.
  "bookmarks.pages": [{ key: "save" }],
  settings: [
    { key: "look", union: true },
    { key: "sync" },
    { key: "reminders", platforms: ["android", "web"] },
    // iOS reminders are booked ahead and topped up when the app opens.
    { key: "remindersIos", platforms: ["ios"] },
    { key: "tours" },
  ],
  "settings.mushaf": [{ key: "select" }],
  "settings.fasting": [{ key: "switch" }],
  // The row that opens the Widgets page; absent in a browser.
  "settings.widgets": [{ key: "section" }],
  // Only Android lists the widgets, with a gear on each one placed.
  widgets: [{ key: "list", platforms: ["android"] }],
  mushafType: [{ key: "cards" }],
  tafsirLibrary: [{ key: "library" }, { key: "downloaded" }],
  account: [{ key: "notes" }, { key: "backup" }, { key: "streak" }],
  // Sign-in and sync, which came after the tour above.
  "account.sync": [{ key: "identity" }],
};

function toursForPlatform(tours: Record<TourId, TourStep[]>, platform: string): Record<TourId, TourStep[]> {
  return Object.fromEntries(
    Object.entries(tours).map(([id, steps]) => [id, forPlatform(steps, platform)]),
  ) as Record<TourId, TourStep[]>;
}

export const TOURS = toursForPlatform(ALL_TOURS, PLATFORM);

export type TourRef = `${TourId}.${string}`;

/** Spread onto a DOM element to make it the target of one or more steps. */
export function tourAttr(...refs: TourRef[]): { "data-tour": string } {
  return { "data-tour": refs.join(" ") };
}

export type IllustrationId = "brand" | "mushaf" | "recite" | "quiz" | "worship" | "qibla";

export type WelcomeSlideId = "welcome" | "read" | "recite" | "quiz" | "worship" | "prayer" | "prayerNoWidget";

export interface WelcomeSlide extends PlatformLimited {
  id: WelcomeSlideId;
  art: IllustrationId;
}

export const ALL_WELCOME_SLIDES: WelcomeSlide[] = [
  { id: "welcome", art: "brand" },
  { id: "read", art: "mushaf" },
  { id: "recite", art: "recite" },
  { id: "quiz", art: "quiz" },
  { id: "worship", art: "worship" },
  { id: "prayer", art: "qibla", platforms: HAS_WIDGET },
  { id: "prayerNoWidget", art: "qibla", platforms: NO_WIDGET },
];

export const WELCOME_SLIDES = forPlatform(ALL_WELCOME_SLIDES, PLATFORM);

export interface ReleaseFeature extends PlatformLimited {
  /**
   * The feature's identity, unique across every release and never reused:
   * "seen" remembers it, and its copy lives at onboardingCopy releases[key].
   */
  key: string;
  art: IllustrationId;
  /** Where "Show me" navigates. */
  route: string;
  /** Played on arrival; must be in that page's usePageTour list. */
  tourId: TourId;
}

/**
 * One app update's announcements. It carries no version number: seen state is
 * kept per feature, so bumping versionName can never re-announce an old
 * feature, and the deck's heading reads the installed versionName itself.
 */
export interface Release {
  features: ReleaseFeature[];
}

/** Oldest first. Everything before prayer alarms is covered by the welcome slides. */
export const ALL_RELEASES: Release[] = [
  {
    features: [
      // A browser has nothing to ring with.
      { key: "prayerAlarms", art: "qibla", route: "/prayer-times", tourId: "prayerTimes.alarms", platforms: ["android", "ios"] },
    ],
  },
  {
    features: [
      { key: "feelings", art: "worship", route: "/feelings", tourId: "feelings" },
      { key: "accountSync", art: "brand", route: "/account", tourId: "account.sync" },
    ],
  },
  {
    features: [
      { key: "hijriCalendar", art: "qibla", route: "/prayer-times", tourId: "prayerTimes.calendar" },
      { key: "playbackRepeat", art: "mushaf", route: "/viewer", tourId: "viewer.listen" },
      // Rotation is unlocked only in the native app (useViewerRotation).
      { key: "landscapeReading", art: "mushaf", route: "/viewer", tourId: "viewer.landscape", platforms: ["android", "ios"] },
      { key: "similarVerses", art: "mushaf", route: "/viewer", tourId: "viewer.similar" },
      { key: "mushaf1405", art: "mushaf", route: "/settings", tourId: "settings.mushaf" },
      { key: "hifzStreakCare", art: "recite", route: "/hifz", tourId: "hifzDashboard.streakCare" },
      // Booked natively on Android and as local notifications on iOS.
      { key: "fastingReminders", art: "worship", route: "/settings", tourId: "settings.fasting", platforms: ["android", "ios"] },
      { key: "quizCrossSurah", art: "quiz", route: "/mutashabihat-setup", tourId: "quizSetup.crossSurah" },
      { key: "mushafType", art: "mushaf", route: "/mushaf-settings", tourId: "mushafType" },
    ],
  },
  {
    features: [
      // A browser has no home screen to put a widget on.
      { key: "homeWidgets", art: "brand", route: "/settings", tourId: "settings.widgets", platforms: ["android", "ios"] },
      { key: "feelingsLonelyGuilty", art: "worship", route: "/feelings", tourId: "feelings.new" },
      { key: "azkarFullPassages", art: "worship", route: "/azkar", tourId: "azkar.passages" },
    ],
  },
  {
    features: [
      // The on-device engine exists only in the native apps.
      { key: "freeRecite", art: "recite", route: "/viewer", tourId: "viewer.recite", platforms: ["android", "ios"] },
      { key: "freeSync", art: "brand", route: "/account", tourId: "account.sync" },
    ],
  },
  {
    features: [
      { key: "voiceSearch", art: "recite", route: "/search", tourId: "search.voice", platforms: ["android", "ios"] },
      { key: "savedPages", art: "mushaf", route: "/bookmarks", tourId: "bookmarks.pages" },
      { key: "widgetLooks", art: "brand", route: "/widgets", tourId: "widgets", platforms: ["android"] },
    ],
  },
  {
    features: [{ key: "surahCalligraphy", art: "mushaf", route: "/viewer", tourId: "viewer.surahName" }],
  },
  {
    features: [
      // Android Auto and Android's media card; nothing in the app itself to point at.
      { key: "tajweedNotes", art: "recite", route: "/viewer", tourId: "viewer.recite", platforms: ["android", "ios"] },
      { key: "seekAnywhere", art: "mushaf", route: "/viewer", tourId: "viewer.playbackBar", platforms: ["android"] },
    ],
  },
  {
    features: [{ key: "reciteKeepsUp", art: "recite", route: "/viewer", tourId: "viewer.recite", platforms: ["android", "ios"] }],
  },
  {
    features: [
      { key: "reciteRecordings", art: "recite", route: "/viewer", tourId: "viewer.recite", platforms: ["android", "ios"] },
      { key: "recitePauses", art: "recite", route: "/viewer", tourId: "viewer.recite", platforms: ["android", "ios"] },
    ],
  },
];

/**
 * The releases worth announcing on [platform]: features that do not exist
 * there are dropped, and so is a release left with nothing to show.
 */
export function releasesForPlatform(releases: Release[], platform: string): Release[] {
  return releases
    .map((r) => ({ ...r, features: forPlatform(r.features, platform) }))
    .filter((r) => r.features.length > 0);
}

export const RELEASES: Release[] = releasesForPlatform(ALL_RELEASES, PLATFORM);

/** Every announced feature's key; a new user starts with all of them seen. */
export const RELEASE_FEATURE_KEYS = RELEASES.flatMap((r) => r.features.map((f) => f.key));
