/**
 * App-wide string table for Arabic (default) and English.
 * Source: rafeeq-design-system AppContext.jsx STRINGS — extended to cover
 * every label the real app renders.
 */

import { toHindiNumbers } from "../utils/arabic.util";
export type Lang = "ar" | "en";

export interface AppStrings {
  appName: string;
  appSub: string;
  dir: "rtl" | "ltr";
  tagline: string;

  tabs: {
    home: string;
    quran: string;
    quiz: string;
    azkar: string;
    ahadith: string;
    hifz: string;
    account: string;
    more: string;
    settings: string;
    comingSoon: string;
    /** Screen-reader note on the Quiz tab while a quiz is in progress. */
    quizInProgress: string;
  };

  home: {
    bismillah: string;
  };

  /** The "More" hub: secondary destinations that don't earn their own tab. */
  more: {
    title: string;
    account: string;
    settings: string;
    /** One entry covers both: the page shows the qibla above the times. */
    prayerTimes: string;
    tracker: string;
    feelings: string;
  };

  /** Duas and verses picked by how the user feels (/feelings). */
  feelings: {
    title: string;
    prompt: string;
    verses: string;
    duas: string;
    back: string;
    openInMushaf: string;
  };

  tracker: {
    title: string;
    menuSettings: string;
    menuInfo: string;
    back: string;
    menu: string;
    /** Screen-reader text on an act that has not opened yet. */
    locked: string;
    viewingPast: string;
    backToToday: string;
    openCalendar: string;
    prevMonth: string;
    nextMonth: string;
    sections: Record<"prayers" | "azkar" | "quran" | "daily" | "rawatib" | "fasting", string>;
    items: Record<string, { title: string; subtitle?: string }>;
    fasting: Record<"ramadan" | "arafah" | "ashura" | "tasua" | "shawwal" | "whiteDays" | "monday" | "thursday", { chip: string; subtitle: string }>;
    fastTodayTitle: string;
    settings: { title: string; question: string; obligatory: string; footnote: string; less: string; more: string };
    info: {
      subtitle: string;
      /** The purpose text, split around the word that opens the riya hadith. */
      purposeTitle: string; purpose: string; riyaLink: string; purposeEnd: string;
      riyaTitle: string;
      howTitle: string; how: string[];
      lockedTitle: string; locked: string[];
      credit: string;
    };
  };

  prayerTimes: {
    title: string;
    /** The six rows, in display order. */
    fajr: string;
    sunrise: string;
    dhuhr: string;
    /** Dhuhr's name on a Friday. */
    jumuah: string;
    asr: string;
    maghrib: string;
    isha: string;
    /** Supplementary times, shown in their own collapsible section. */
    duha: string;
    midnight: string;
    last_third: string;
    additionalTimes: string;
    nextPrayer: string;
    /** Countdown, e.g. "in 2h 14m" — {time} is substituted. */
    remaining: string;
    method: string;
    madhab: string;
    shafi: string;
    hanafi: string;
    methodEgyptian: string;
    methodUmmAlQura: string;
    methodMwl: string;
    methodKarachi: string;
    methodNorthAmerica: string;
    methodDubai: string;
    methodQatar: string;
    methodKuwait: string;
    methodSingapore: string;
    methodMoonSighting: string;
    locationNeeded: string;
    locationNeededDesc: string;
    grantLocation: string;
    locationDenied: string;
    /** The fix itself did not arrive, though the permission is held. */
    locationFailed: string;
    show: string;
    showDesc: string;
    alwaysShown: string;
    qibla: string;
    qiblaFromNorth: string;
    qiblaNoSensor: string;
    qiblaCalibrate: string;
    /** iOS only: the compass waits for this tap before it can read the sensor. */
    qiblaTurnOnCompass: string;
    prayersTab: string;
    /** Compass turn guidance — shown only when a heading is available. */
    turnLeft: string;
    turnRight: string;
    facingQibla: string;
    /** The location button and its failure states. */
    updateLocation: string;
    locating: string;
    /** Confirmation after a refresh succeeds, with and without a place name. */
    locationUpdated: string;
    locationUpdatedTo: (place: string) => string;
    locationServicesOff: string;
    locationServicesOffDesc: string;
    /** The ⋮ menu that gathers the page's settings destinations. */
    menuTitle: string;
    menuLabel: string;
    /** Calculation destination: method and madhab together. */
    calculationTitle: string;
    calculationDesc: string;
    /** What each picker actually changes, said in the reader's terms. */
    methodHint: string;
    madhabHint: string;
    /** Hijri calendar sheet, opened from the button beside the dates. */
    hijriCalendar: string;
    hijriCalendarDesc: string;
    prevMonth: string;
    nextMonth: string;
    /** Jumps the calendar back to the month holding today. */
    backToToday: string;
    nextOccasion: string;
    occasionToday: string;
    occasionTomorrow: string;
    occasionInDays: (days: number) => string;
    occasions: {
      newYear: string;
      tasua: string;
      ashura: string;
      ramadanStart: string;
      lastTen: string;
      eidFitr: string;
      dhulHijjahTen: string;
      arafah: string;
      eidAdha: string;
      tashreeq: string;
      whiteDays: string;
    };
  };

  /** Confirmation shown on the first of the two back swipes that exit the app. */
  exitConfirm: string;

  /** Shown when a feature that needs the network is used while offline. */
  /** Ringing alarms around prayer times (PrayerTimes → Alarms). */
  prayerAlarms: {
    menuLabel: string;
    menuOn: string;
    menuNone: string;
    title: string;
    desc: string;
    rowAlarms: string;
    atPrayer: string;
    before: string;
    after: string;
    offsetHint: string;
    minutes: string;
    label: string;
    labelPlaceholder: string;
    repeat: string;
    everyDay: string;
    ramadanOnly: string;
    ramadanOnlyDesc: string;
    ramadan: string;
    rings: string;
    todayAt: string;
    tomorrowAt: string;
    dateAt: string;
    neverRings: string;
    off: string;
    toggle: string;
    save: string;
    delete: string;
    newTitle: string;
    editTitle: string;
    back: string;
    decrease: string;
    increase: string;
    settingsTitle: string;
    sound: string;
    defaultSound: string;
    defaultSoundIos: string;
    phoneSounds: string;
    audioFile: string;
    snooze: string;
    minutesShort: string;
    vibrate: string;
    ramadanStarts: string;
    ramadanStartsDesc: string;
    ramadanEarlier: string;
    ramadanCalculated: string;
    ramadanLater: string;
    warnNotifications: string;
    warnNotificationsIos: string;
    /** Under the alarms on iPhones before iOS 26. */
    shortRing: string;
    warnExact: string;
    warnFullScreen: string;
    warnBattery: string;
    allow: string;
    openSettings: string;
    notificationsNeeded: string;
    saveFailed: string;
    nextAlarm: string;
    untitled: string;
    tabsLabel: string;
    adhanOf: string;
    beforeAdhan: string;
    afterAdhan: string;
    atAdhan: string;
    countNone: string;
    countOne: string;
    countTwo: string;
    countFew: string;
    countMany: string;
    /** Short weekday names, ISO order: Monday first. */
    dayChips: string[];
    dayNames: string[];
  };

  offline: {
    /** Generic message for any online-only action. */
    message: string;
    /** Audio recitation download / streaming. */
    download: string;
    /** Recite mode (needs live speech-to-text). */
    recite: string;
    /** Tafsir fetching. */
    tafsir: string;
    /** Full-text search that needs pages not yet cached. */
    search: string;
  };

  azkar: {
    title: string;
    subtitle: string;
    back: string;
    backToCategories: string;
    backHome: string;
    done: string;
    doneAlt: string;
    reset: string;
    resetTitle: string;
    zikr: string;
    allDone: string;
    favorite: string;
    unfavorite: string;
    play: string;
    pause: string;
    reference: string;
    myAzkarTitle: string;
    myAzkarSubtitle: string;
    myAzkarEmpty: string;
    referenceTitle: string;
    citation: string;
    narrator: string;
    grade: string;
    noOrigin: string;
    explanation: string;
  };

  quiz: {
    title: string;
    subtitle: string;
    start: string;
    next: string;
    finish: string;
    backToList: string;
    backHome: string;
  };

  quizList: {
    titleHeader: string;
    subtitleHeader: string;
    akmelTitle: string;
    akmelDesc: string;
    mutashabihatTitle: string;
    mutashabihatDesc: string;
    nehayatTitle: string;
    nehayatDesc: string;
    /** Card for the quiz left in progress (shown above the quiz cards). */
    resumeTitle: string;
    /** "{n}" = current question, "{total}" = question count. */
    resumeProgress: string;
    /** Shown when starting another quiz while one is in progress. */
    replaceConfirm: string;
    replaceStart: string;
    replaceCancel: string;
  };

  quizSetup: {
    akmelTitle: string;
    akmelSubtitle: string;
    akmelInfo: string;
    mutashabihatTitle: string;
    mutashabihatSubtitle: string;
    mutashabihatInfo: string;
    nehayatTitle: string;
    nehayatSubtitle: string;
    nehayatInfo: string;
    scope: string;
    scopeSurah: string;
    scopePages: string;
    scopeJuz: string;
    selectSurah: string;
    selectSurahs: string;
    selectJuzs: string;
    pageRange: string;
    filterBySurah: string;
    allPages: string;
    from: string;
    to: string;
    pageCount: string;
    questionCount: string;
    hintOneSurah: string;
    hintOneSurahMin: string;
    pickedSurahs: string;
    pickedJuzs: string;
    juzWord: string;
    start: string;
    backToList: string;
    tabSimple: string;
    tabAdvanced: string;
    yourRanges: string;
    noRangesHint: string;
    addRange: string;
    addPageRange: string;
    savedSets: string;
    saveThisSet: string;
    updateSet: string;
    saveAsNew: string;
    removeRange: string;
    deleteSet: string;
    deletedToast: string;
    undo: string;
    renameSet: string;
    alreadyAdded: string;
    rangeTotals: string;
    pageWord: string;
    othersWord: string;
    matchModeLabel: string;
    matchAll: string;
    matchCrossSurah: string;
    juzPlural: string;
    surahPlural: string;
    pagePlural: string;
    perPageMode: string;
    perPageCount: string;
    perPageTotal: string;
    pagesWord: string;
  };

  quizTest: {
    questionOf: string;
    score: string;
    exit: string;
    confirmExit: string;
    exitConfirm: string;
    exitCancel: string;
    hint: string;
    context: string;
    hide: string;
    submit: string;
    skip: string;
    promptComplete: string;
    inputPlaceholder: string;
    correctMsg: string;
    skippedMsg: string;
    wrongMsg: string;
    correctAnswer: string;
    completionVerse: string;
    nextQuestion: string;
    finishQuiz: string;
    completeTitle: string;
    completeAkmelSub: string;
    completeMutashabihatSub: string;
    newQuiz: string;
    quizListLink: string;
    loadingAkmel: string;
    loadingMutashabihat: string;
    errorNoConfig: string;
    errorLoadingAkmel: string;
    errorLoadingMutashabihat: string;
    errorNoVerses: string;
    errorNoMutashabihat: string;
    backToSetup: string;
    ayahLabel: string;
    pageLabel: string;
    hizbLabel: string;
    comingSoon: string;
    recite: string;
    reciteStop: string;
    reciteListening: string;
    reciteNoMatch: string;
    reciteIdentifying: string;
    reciteRateLimited: string;
    reciteMicError: string;
  };

  voiceSearch: {
    button: string;
    starting: string;
    listening: string;
    hint: string;
    keepReciting: string;
    stop: string;
    found: string;
    notFound: string;
    notFoundHint: string;
    retry: string;
    micDenied: string;
    micDeniedHint: string;
    failed: string;
    failedHint: string;
  };

  mushaf: {
    page: string;
    juz: string;
    hizb: string;
    loading: string;
    menu: string;
    surahsAndJuz: string;
    search: string;
    settings: string;
    searchPlaceholder: string;
    searchTitle: string;
    settingsTitle: string;
    searching: string;
    searchError: string;
    searchResults: string;
    noResults: string;
    verseLabel: string;
    pageLabelInResult: string;
    fontSize: string;
    fontType: string;
    moreSettings: string;
    hideSelected: string;
    clearSelection: string;
    showAllHidden: string;
    contextLoading: string;
    contextClose: string;
    contextHint: string;
    contextNextPage: string;
    contextPrevPage: string;
    contextJumpBack: string;
    selectionCount: (n: string) => string;
    hide: string;
    cancelSelection: string;
    backLabel: string;
    closeLabel: string;
    fontSizeOptions: { value: string; label: string }[];
    fontTypeOptions: { value: string; label: string }[];
    audioError: string;
    actionSheetTitle: (verseKey: string) => string;
    play: string;
    pause: string;
    tafsir: string;
    tafsirUnavailable: string;
    tafsirLoading: string;
    tafsirError: string;
    tafsirDownloading: string;
    tafsirDownloadFailed: string;
    tafsirIncomplete: string;
    toggleHideTitle: string;
    toggleShowTitle: string;
    nextVerseTitle: string;
    prevVerse: string;
    nextVerse: string;
    similarVerses: string;
    similarVersesCount: (n: string) => string;
    noSimilarVerses: string;
    similarVersesLoading: string;
    similarVersesError: string;
    micLabel: string;
    stopLabel: string;
    listening: string;
    noMatch: string;
    identifying: string;
    rateLimited: string;
    listeningPaused: string;
    recitePaused: string;
    mistakeWrong: string;
    mistakeMissed: string;
    slipVowel: string;
    slipMadd: string;
    slipGhunnah: string;
    slipQalqalah: string;
    reviewOpen: string;
    reviewTitle: string;
    reviewLimits: string;
    mistakeAyah: (n: string) => string;
    reciteBegin: string;
    noSlipsYet: string;
    mistakesCount: (n: number) => string;
    tajweedCount: (n: number) => string;
    hearAyah: string;
    stopAyah: string;
    hearMe: string;
    hearReciter: string;
    me: string;
    reciter: string;
    showOnMushaf: string;
    noSlipsNoticed: string;
    soundMissing: string;
    soundPreparing: string;
    timeline: string;
    notSaved: string;
    goBack: string;
    saveQuestion: string;
    save: string;
    dontSave: string;
    saved: string;
    savedRecitations: string;
    fullTitle: (max: number) => string;
    replaceOldest: string;
    savedEmpty: string;
    listFailed: string;
    saveFailed: string;
    deleteFailed: string;
    deleteRecitation: string;
    deleteLabel: string;
    savedOf: (n: number, max: number) => string;
    fullBody: (name: string, date: string) => string;
    recordingNoteTitle: string;
    recordingNote: string;
    ok: string;
  };

  playback: {
    title: string;
    selectRange: string;
    startingVerse: string;
    endingVerse: string;
    reciter: string;
    manageDownloads: string;
    playSpeed: string;
    playEachVerse: string;
    playTheRange: string;
    quickSelect: string;
    playAudio: string;
    pause: string;
    resume: string;
    times: (n: number) => string;
    loop: string;
    quickPage: (n: string) => string;
    quickFromPage: (n: string) => string;
    quickFromPageToSurahEnd: (n: string) => string;
    quickSurah: (name: string) => string;
    quickJuz: (n: string) => string;
    quickHizb: (n: string) => string;
    quickAll: string;
    closeLabel: string;
    downloadsTitle: string;
    downloadStart: string;
    downloadRedownload: string;
    downloadCancel: string;
    downloadClear: string;
    downloadProgress: (done: string, total: string) => string;
    downloadEmpty: string;
    nowPlaying: string;
    speedDefault: string;
    rangeInvalid: string;
    verseGap: string;
    verseGapHint: string;
    verseGapOff: string;
    verseGapSeconds: (n: string) => string;
    verseGapAyah: string;
    increase: string;
    decrease: string;
    quickCustom: (range: string) => string;
    quickCustomEmpty: string;
    downloadSurah: string;
    downloadContinue: string;
    downloadDeleteSurah: (surah: string) => string;
    downloadClearAll: string;
    downloadSavedCount: (n: number) => string;
    downloadClearConfirmTitle: string;
    downloadClearConfirmBody: (n: number) => string;
    downloadClearConfirm: string;
    cancel: string;
  };

  settings: {
    title: string;
    subtitle: string;
    saved: string;
    sectionDisplay: string;
    sectionLanguage: string;
    sectionAppearance: string;
    sectionQuran: string;
    sectionQuiz: string;
    sectionAzkar: string;
    sectionNotifications: string;
    /** Under the closed Notifications row: how many reminders are on. */
    notificationsOn: (count: number) => string;
    notificationsOff: string;
    sectionReset: string;
    /** Credits for text Rafeeq ships inside the app; Tanzil's licence requires its row. */
    sectionAttributions: string;
    attributionTanzil: string;
    attributionTanzilDesc: string;
    attributionTasmee: string;
    attributionTasmeeDesc: string;
    attributionTilawa: string;
    attributionTilawaDesc: string;
    attributionTajweedFormer: string;
    attributionTajweedFormerDesc: string;
    sectionSync: string;
    /** The Widgets page, and the Settings row that opens it. */
    widgets: {
      title: string;
      rowDesc: string;
      rowDescIos: string;
      back: string;
      kinds: Record<
        "verse" | "hifz" | "tracker" | "azkar" | "prayer" | "prayerList" | "prayerWide",
        { label: string; desc: string }
      >;
      /** Asks the launcher to add the widget. */
      add: string;
      /** Shown instead once it is placed: leaves the app for the home screen. */
      show: string;
      placed: string;
      /** The gear's name for screen readers, followed by the widget's. */
      customise: string;
      /** Adding one by hand: iPhone, and launchers that take no requests. */
      howTo: string;
      howToDesc: string;
      /** The launcher refused; the steps below it say how to allow it. */
      blocked: string;
      helpTitle: string;
      helpDesc: string;
      /** The path to the permission. Menu names differ between makers. */
      steps: string[];
      stepsXiaomi: string[];
      openAppSettings: string;
      stepsFallback: string;
    };
    syncLastSynced: string;
    syncNever: string;
    syncNow: string;
    syncRunning: string;
    syncOffline: string;
    syncFailed: string;
    syncTracked: string;
    syncNothingToSync: string;
    syncUpToDate: string;
    syncToday: string;
    syncYesterday: string;
    syncDaysAgo: (n: number) => string;
    syncOverdue: string;
    fontSize: string;
    fontSizeDesc: string;
    nightMode: string;
    nightModeDesc: string;
    transliteration: string;
    transliterationDesc: string;
    reciter: string;
    reciterDesc: string;
    tajweed: string;
    tajweedDesc: string;
    tajweedNotes: string;
    tajweedNotesDesc: string;
    mushafType: string;
    mushafScreen: {
      title: string;
      subtitle: string;
      back: string;
      pages: string;
      desc1405: string;
      desc1421: string;
      tajweedRules: string;
      tajweedRulesDesc: string;
    };
    autoNextPage: string;
    autoNextPageDesc: string;
    quizDifficulty: string;
    quizDifficultyDesc: string;
    showHints: string;
    showHintsDesc: string;
    soundEffects: string;
    soundEffectsDesc: string;
    azkarVibration: string;
    azkarVibrationDesc: string;
    azkarCounterSound: string;
    azkarCounterSoundDesc: string;
    prayerReminders: string;
    prayerRemindersDesc: string;
    azkarReminders: string;
    azkarRemindersDesc: string;
    fastingReminders: string;
    fastingRemindersDesc: string;
    streakReminder: string;
    streakReminderDesc: string;
    notificationsDenied: string;
    remindersLate: string;
    /** iOS: reminders are on but notifications are off in iPhone Settings. */
    remindersSilenced: string;
    remindersSilencedDesc: string;
    exactAlarmsDesc: string;
    batteryRestrictedDesc: string;
    allow: string;
    openSettings: string;
    resetDefaults: string;
    resetDefaultsDesc: string;
    resetButton: string;
    resetConfirmTitle: string;
    resetConfirmMessage: string;
    resetConfirmYes: string;
    resetConfirmCancel: string;
    language: string;
    languageDesc: string;
    arabic: string;
    english: string;
    version: string;
    difficulties: { value: string; label: string }[];
    reciters: { value: string; label: string }[];
  };

  tafsirSettings: {
    title: string;
    subtitle: string;
    backLabel: string;
    sectionDownloaded: string;
    sectionAvailable: string;
    noDownloads: string;
    noDownloadsHint: string;
    remove: string;
    download: string;
    downloading: string;
    downloaded: string;
    languageGroup: (lang: string) => string;
  };

  update: {
    noteTitle: string;
    noteLine: string;
    noteCta: string;
    noteDismiss: string;
  };

  /**
   * The reminder notifications iOS schedules from JavaScript. Android posts
   * the same wording from its strings.xml (values and values-ar); keep the
   * two in step.
   */
  reminderNotifications: {
    azkarMorningTitle: string;
    azkarMorningText: string;
    azkarEveningTitle: string;
    azkarEveningText: string;
    fastingText: string;
    fastingMondayTitle: string;
    fastingThursdayTitle: string;
    fastingWhiteDaysTitle: string;
    fastingArafahTitle: string;
    fastingAshuraTitle: string;
    fastingTasuaTitle: string;
    fastingShawwalTitle: string;
    streakTitle: string;
    streakText: string;
  };

  account: {
    signInTitle: string;
    signInWhy: string;
    continueGoogle: string;
    continueApple: string;
    close: string;
    signInFailed: string;
    signIn: string;
    signOut: string;
    signedOutTitle: string;
    signedOutLine: string;
    deleteAccount: string;
    sectionTitle: string;
    deleteTitle: string;
    deleteLede: string;
    deleteWhat: string[];
    deleteKeep: string;
    deleting: string;
    deleteFailed: string;
    deleted: string;
    syncSynced: (when: string) => string;
    syncJustNow: string;
    syncSyncing: string;
    syncOffline: string;
    syncError: string;
    syncKeepNote: string;
    syncChoose: string;
    /** The sync line while they have not agreed to sync. */
    syncConsent: string;
    /** Asked before the first sync. */
    consentTitle: string;
    consentLede: string;
    consentWhat: string[];
    consentNote: string;
    consentYes: string;
    consentNo: string;
    phoneDataTitle: string;
    phoneDataLede: string;
    phoneDataAdd: string;
    phoneDataAddNote: string;
    phoneDataAddDo: string;
    phoneDataReplace: string;
    phoneDataReplaceNote: string;
    phoneDataReplaceDo: string;
    /** Either answer turns on sync; followed by consentWhat. */
    phoneDataSync: string;
    phoneDataPick: string;
    phoneDataBusy: string;
    phoneDataLater: string;
    phoneDataFailed: string;
  };

  hifz: {
    tabLabel: string;
    title: string;
    subtitle: string;
    setupTitle: string;
    setupSubtitle: string;
    memorizedSection: string;
    addMemorized: string;
    addByJuz: string;
    addBySurah: string;
    addByPages: string;
    juzLabel: string;
    surahLabel: string;
    fromPage: string;
    toPage: string;
    selectJuz: string;
    selectSurah: string;
    remove: string;
    editRange: string;
    saveRange: string;
    cancelEdit: string;
    noMemorized: string;
    goalSection: string;
    goalSectionDesc: string;
    pagesPerSession: string;
    unitPages: string;
    unitRub: string;
    unitHizb: string;
    unitJuz: string;
    quantityPerSession: string;
    generatePlan: string;
    updatePlan: string;
    planTitle: string;
    planSession: (n: string) => string;
    planPages: (from: string, to: string) => string;
    planJuz: (n: string) => string;
    planDone: string;
    planUndone: string;
    planProgress: (done: string, total: string) => string;
    planReset: string;
    planEdit: string;
    planDelete: string;
    planEmpty: string;
    backToSetup: string;
    sessionNext: string;
    sessionRemaining: string;
    quranMemorized: string;
    planCompletion: string;
    sessionsDone: string;
    sessionsLeft: string;
    streakDays: string;
    streakInfoTitle: string;
    streakReminder: string;
    streakReminderAt: string;
    streakInfoBody: (n: number) => string;
    streakInfoOk: string;
    streakRecoverAvailable: (n: number) => string;
    streakRestoreTitle: (days: number) => string;
    streakRestoreStart: (needed: number, lastDay: boolean) => string;
    streakRestoreProgress: (done: number, needed: number) => string;
    streakRestoreOneChance: string;
    streakRestored: (days: number) => string;
    streakRecoverNeeded: (n: number) => string;
    openInQuran: string;
    quizFromSession: string;
    sessionPrevious: string;
    viewAllSessions: string;
    sessionsAll: string;
    daysActive: string;
    todaySessions: string;
    todaySessionsEmpty: string;
    bestPlan: string;
    latestPlan: string;
    sessionsWord: string;
    bestPlanDays: string;
    bestPlanPages: string;
    bestPlanNone: string;
    heroToday: string;
    heroBestDay: string;
    resetConfirmTitle: string;
    resetConfirmBody: string;
    resetConfirmYes: string;
    resetConfirmNo: string;
    deleteConfirmTitle: string;
    deleteConfirmBody: string;
    deleteConfirmYes: string;
    deleteConfirmNo: string;
    sessionsUncompleted: string;
    sessionsCompleted: string;
    startNewRound: string;
    newRoundConfirmTitle: string;
    newRoundConfirmBody: string;
    newRoundConfirmYes: string;
    newRoundConfirmNo: string;
  };
}

const ar: AppStrings = {
  appName: "رفيق",
  appSub: "RAFEEQ",
  dir: "rtl",
  tagline: "رفيقك القرآني",
  tabs: {
    home: "الرئيسية",
    quran: "القرآن",
    quiz: "اختبارات",
    azkar: "أذكار",
    ahadith: "أحاديث",
    hifz: "الحفظ",
    account: "حسابي",
    more: "المزيد",
    settings: "إعدادات",
    comingSoon: "قريباً...",
    quizInProgress: "اختبار قيد التقدّم",
  },
  home: {
    bismillah: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ",
  },
  more: {
    title: "المزيد",
    account: "حسابي",
    settings: "الإعدادات",
    prayerTimes: "المواقيت والقبلة",
    tracker: "متابعة العبادات",
    feelings: "مشاعري",
  },
  feelings: {
    title: "مشاعري",
    prompt: "كيف تشعر الآن؟",
    verses: "آيات",
    duas: "أدعية",
    back: "رجوع",
    openInMushaf: "افتح في المصحف",
  },
  tracker: {
    title: "متابعة العبادات",
    menuSettings: "إعدادات متابعة العبادات",
    menuInfo: "كيف تعمل؟",
    back: "رجوع",
    menu: "المزيد من الخيارات",
    locked: "مقفلة حتى دخول وقتها",
    viewingPast: "تعرض بيانات يوم سابق",
    backToToday: "العودة لليوم",
    openCalendar: "اختيار يوم من التقويم",
    prevMonth: "الشهر السابق",
    nextMonth: "الشهر التالي",
    sections: {
      prayers: "الصلوات", azkar: "الأذكار", quran: "القرآن الكريم",
      daily: "عبادات يومية", rawatib: "سنن رواتب", fasting: "الصيام",
    },
    items: {
      fajr: { title: "الفجر" }, dhuhr: { title: "الظهر" }, asr: { title: "العصر" },
      maghrib: { title: "المغرب" }, isha: { title: "العشاء" },
      azkarMorning: { title: "أذكار الصباح" },
      azkarEvening: { title: "أذكار المساء" },
      azkarSleep: { title: "أذكار النوم" },
      quranDaily: { title: "قراءة القرآن", subtitle: "ورد يومي من القرآن الكريم" },
      duha: { title: "صلاة الضحى", subtitle: "من 2 إلى 8 ركعات بعد شروق الشمس" },
      sunnahFajr: { title: "سنة الفجر", subtitle: "ركعتان قبل صلاة الفجر" },
      sunnahDhuhrBefore: { title: "سنة الظهر القبلية", subtitle: "4 ركعات قبل صلاة الظهر" },
      sunnahDhuhrAfter: { title: "سنة الظهر البعدية", subtitle: "ركعتان بعد صلاة الظهر" },
      sunnahMaghrib: { title: "سنة المغرب", subtitle: "ركعتان بعد صلاة المغرب" },
      sunnahIsha: { title: "سنة العشاء", subtitle: "ركعتان بعد صلاة العشاء" },
      qiyam: { title: "قيام الليل والوتر", subtitle: "من بعد صلاة العشاء حتى طلوع الفجر، ويُختم بالوتر: ركعة أو ثلاث أو خمس أو سبع أو إحدى عشرة" },
    },
    fastTodayTitle: "صمت اليوم",
    fasting: {
      ramadan: { chip: "رمضان", subtitle: "صيام شهر رمضان" },
      arafah: { chip: "يوم عرفة", subtitle: "صيام يوم عرفة" },
      ashura: { chip: "عاشوراء", subtitle: "صيام يوم عاشوراء" },
      tasua: { chip: "تاسوعاء", subtitle: "صيام اليوم التاسع من محرم" },
      shawwal: { chip: "ست من شوال", subtitle: "صيام الست من شوال" },
      whiteDays: { chip: "الأيام البيض", subtitle: "صيام الأيام البيض" },
      monday: { chip: "الاثنين", subtitle: "صيام يوم الاثنين" },
      thursday: { chip: "الخميس", subtitle: "صيام يوم الخميس" },
    },
    settings: {
      title: "إعدادات متابعة العبادات",
      question: "ما الذي يُحتسب في نسبة الإنجاز؟",
      obligatory: "إلزامي",
      footnote: "الصلوات الخمس تُحتسب دائماً بنسبة 50٪، والأقسام المفعّلة تتقاسم الـ 50٪ المتبقية. استخدم − و + لزيادة نصيب أي قسم أو إنقاصه.",
      less: "تقليل نسبة",
      more: "زيادة نسبة",
    },
    info: {
      subtitle: "تابع عباداتك اليومية وحافظ على استمرارك",
      purposeTitle: "وسيلة تنظيمية",
      purpose: "خاصية المتابعة وسيلة تنظيمية تساعدك على الالتزام بالفرائض والسنن، وليست عبادة بذاتها ولا سنة عن النبي ﷺ؛ فاجعلها سراً بينك وبين الله، لا لجمع «الدرجات» ولا للمفاخرة أو ",
      riyaLink: "الرياء",
      purposeEnd: ".",
      riyaTitle: "الرياء",
      howTitle: "كيف تستخدمها؟",
      how: [
        "اضغط على أي عبادة لتسجيل إتمامها، واضغط مرة أخرى للتراجع",
        "اضغط مطولاً على الأذكار لفتح صفحة القراءة، وعلى القرآن أو سورة الكهف لفتحها مباشرة",
        "يتم إعادة التعيين تلقائياً كل يوم عند الفجر",
      ],
      lockedTitle: "العبادات المقيّدة بالوقت",
      locked: [
        "لا يمكن تسجيل الصلاة أو سنتها الراتبة قبل دخول وقتها",
        "الأذكار والنوافل تُفتح بعد وقتها المسنون",
      ],
      credit: "هذه الخاصية مستوحاة من تطبيق «أذكار» لـ فارس نت",
    },
  },
  prayerTimes: {
    title: "مواقيت الصلاة",
    fajr: "الفجر",
    sunrise: "الشروق",
    dhuhr: "الظهر",
    jumuah: "الجمعة",
    asr: "العصر",
    maghrib: "المغرب",
    isha: "العشاء",
    duha: "الضحى",
    midnight: "منتصف الليل",
    last_third: "الثلث الأخير",
    additionalTimes: "أوقات إضافية",
    nextPrayer: "الصلاة القادمة",
    remaining: "بعد {time}",
    method: "طريقة الحساب",
    madhab: "المذهب",
    shafi: "الشافعي",
    hanafi: "الحنفي",
    methodEgyptian: "الهيئة المصرية العامة للمساحة",
    methodUmmAlQura: "أم القرى - مكة المكرمة",
    methodMwl: "رابطة العالم الإسلامي",
    methodKarachi: "جامعة العلوم الإسلامية - كراتشي",
    methodNorthAmerica: "الجمعية الإسلامية لأمريكا الشمالية",
    methodDubai: "دبي",
    methodQatar: "قطر",
    methodKuwait: "الكويت",
    methodSingapore: "سنغافورة",
    methodMoonSighting: "هيئة رؤية الهلال",
    locationNeeded: "حدّد موقعك",
    locationNeededDesc: "تُحسب مواقيت الصلاة واتجاه القبلة على جهازك من موقعك. ولإظهار اسم مدينتك يستعلم هاتفك عنه من خدمة الخرائط الخاصة به (Google أو Apple) عند تحديد الموقع. لا يرسل رفيق موقعك إلى خوادمه.",
    grantLocation: "تحديد الموقع",
    locationDenied: "تعذّر تحديد الموقع. يمكنك السماح بذلك من إعدادات التطبيق.",
    locationFailed: "تعذّر الحصول على الموقع. حاول مرة أخرى في مكان مكشوف.",
    show: "الأوقات المعروضة",
    showDesc: "اختر ما يظهر في القائمة",
    alwaysShown: "دائماً",
    qibla: "القبلة",
    qiblaFromNorth: "{deg}° من الشمال",
    qiblaNoSensor: "لا تتوفر بوصلة في هذا الجهاز. اتجاه القبلة من الشمال مذكور أعلاه.",
    qiblaCalibrate: "حرّك الجهاز على شكل رقم ٨ لمعايرة البوصلة",
    qiblaTurnOnCompass: "تشغيل البوصلة",
    prayersTab: "الصلوات",
    turnLeft: "استدر يساراً",
    turnRight: "استدر يميناً",
    facingQibla: "أنت تواجه القبلة",
    updateLocation: "تحديث الموقع",
    locating: "جارٍ تحديد الموقع…",
    locationUpdated: "تم تحديث الموقع",
    locationUpdatedTo: (place) => `تم تحديث الموقع: ${place}`,
    locationServicesOff: "خدمات الموقع متوقفة",
    locationServicesOffDesc: "شغّل خدمات الموقع في إعدادات الجهاز ثم حاول مرة أخرى.",
    menuTitle: "الخيارات",
    menuLabel: "خيارات مواقيت الصلاة",
    calculationTitle: "طريقة الحساب والمذهب",
    calculationDesc: "تؤثر على المواقيت المعروضة",
    methodHint:
      "تختلف الهيئات في زاويتي الفجر والعشاء. اختر الهيئة المعتمدة في بلدك.",
    madhabHint: "يؤخّر المذهب الحنفي وقت العصر عن الشافعي.",
    hijriCalendar: "التقويم الهجري",
    hijriCalendarDesc: "حسب تقويم أم القرى، وقد يبدأ الشهر في بلدك قبله أو بعده بيوم.",
    prevMonth: "الشهر السابق",
    nextMonth: "الشهر التالي",
    backToToday: "اليوم",
    nextOccasion: "المناسبة القادمة",
    occasionToday: "اليوم",
    occasionTomorrow: "غدًا",
    occasionInDays: (days) => {
      const n = days.toLocaleString("ar-EG");
      if (days === 2) return "بعد يومين";
      if (days <= 10) return `بعد ${n} أيام`;
      return `بعد ${n} يومًا`;
    },
    occasions: {
      newYear: "رأس السنة الهجرية",
      tasua: "تاسوعاء",
      ashura: "عاشوراء",
      ramadanStart: "بداية رمضان",
      lastTen: "العشر الأواخر من رمضان",
      eidFitr: "عيد الفطر",
      dhulHijjahTen: "العشر الأوائل من ذي الحجة",
      arafah: "يوم عرفة",
      eidAdha: "عيد الأضحى",
      tashreeq: "أيام التشريق",
      whiteDays: "الأيام البيض",
    },
  },
  exitConfirm: "اسحب مرة أخرى للخروج",
  prayerAlarms: {
    menuLabel: "المنبّهات",
    menuOn: "{n} مفعّل",
    menuNone: "لا توجد منبّهات",
    title: "منبّهات الصلاة",
    desc: "منبّه يرنّ قبل الصلاة أو بعدها كل يوم، حتى والتطبيق مغلق",
    rowAlarms: "منبّهات {prayer}",
    atPrayer: "عند دخول الوقت",
    before: "قبل",
    after: "بعد",
    offsetHint: "حتى ٣ ساعات من وقت الصلاة",
    minutes: "الدقائق",
    label: "الاسم",
    labelPlaceholder: "مثلًا: السحور",
    repeat: "التكرار",
    everyDay: "كل يوم",
    ramadanOnly: "في رمضان فقط",
    ramadanOnlyDesc: "حسب تقويم أم القرى، ويمكن تعديل بدايته من إعدادات المنبّهات.",
    ramadan: "رمضان",
    rings: "يرنّ {when}",
    todayAt: "اليوم {time}",
    tomorrowAt: "غدًا {time}",
    dateAt: "{date} {time}",
    neverRings: "لن يرنّ بهذه الإعدادات",
    off: "متوقف",
    toggle: "تشغيل المنبّه أو إيقافه",
    save: "حفظ المنبّه",
    delete: "حذف المنبّه",
    newTitle: "منبّه جديد لصلاة {prayer}",
    editTitle: "منبّه صلاة {prayer}",
    back: "العودة إلى المنبّهات",
    decrease: "دقائق أقل",
    increase: "دقائق أكثر",
    settingsTitle: "إعدادات المنبّهات",
    sound: "الصوت",
    defaultSound: "صوت المنبّه في الهاتف",
    defaultSoundIos: "الصوت الافتراضي",
    phoneSounds: "أصوات الهاتف",
    audioFile: "ملف صوتي",
    snooze: "الغفوة",
    minutesShort: "{n} د",
    vibrate: "الاهتزاز",
    ramadanStarts: "بداية رمضان",
    ramadanStartsDesc: "لتوافق رؤية الهلال في بلدك",
    ramadanEarlier: "قبل بيوم",
    ramadanCalculated: "حسب التقويم",
    ramadanLater: "بعد بيوم",
    warnNotifications: "الإشعارات متوقفة، فلن يظهر زر الإيقاف عند رنين المنبّه.",
    warnNotificationsIos: "التنبيهات متوقفة لرفيق، فلن ترنّ المنبّهات.",
    shortRing: "على هذا الإصدار من iOS يرنّ المنبّه ٣٠ ثانية كإشعار، ولا يُسمع في الوضع الصامت. بدءًا من iOS 26 يرنّ حتى توقفه.",
    warnExact: "قد ترنّ المنبّهات متأخرة بضع دقائق.",
    warnFullScreen: "لن تظهر المنبّهات على شاشة القفل كاملة، بل كإشعار.",
    warnBattery: "قد يوقف هاتفك المنبّهات لتوفير البطارية.",
    allow: "سماح",
    openSettings: "فتح الإعدادات",
    notificationsNeeded: "اسمح بالإشعارات لتفعيل المنبّهات.",
    saveFailed: "تعذّر حفظ المنبّه. حاول مرة أخرى.",
    nextAlarm: "المنبّه التالي",
    untitled: "منبّه",
    tabsLabel: "الصلوات",
    adhanOf: "أذان {prayer}",
    beforeAdhan: "قبل الأذان {d}",
    afterAdhan: "بعد الأذان {d}",
    atAdhan: "عند الأذان",
    countNone: "لا شيء",
    countOne: "منبّه واحد",
    countTwo: "منبّهان",
    countFew: "{n} منبّهات",
    countMany: "{n} منبّهًا",
    dayChips: ["ن", "ث", "ر", "خ", "ج", "س", "ح"],
    dayNames: ["الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت", "الأحد"],
  },

  offline: {
    message: "هذه الميزة تتطلب الاتصال بالإنترنت",
    download: "تحميل التلاوات يتطلب الاتصال بالإنترنت",
    recite: "وضع التسميع يتطلب الاتصال بالإنترنت",
    tafsir: "التفسير يتطلب الاتصال بالإنترنت",
    search: "البحث في هذه الصفحات يتطلب الاتصال بالإنترنت",
  },
  azkar: {
    title: "الأذكار",
    subtitle: "من كتاب صحيح الأذكار الجامع للعلامة الألباني رحمه الله",
    back: "رجوع",
    backToCategories: "العودة للفئات",
    backHome: "الصفحة الرئيسية",
    done: "✓ تم",
    doneAlt: "تم ✓",
    reset: "↺",
    resetTitle: "إعادة العداد",
    zikr: "ذِكر",
    allDone: "✅ اكتملت الأذكار",
    favorite: "إضافة إلى أذكاري",
    unfavorite: "إزالة من أذكاري",
    play: "تشغيل",
    pause: "إيقاف",
    reference: "أصل الذكر",
    myAzkarTitle: "أذكاري",
    myAzkarSubtitle: "الأذكار التي أضفتها إلى المفضلة",
    myAzkarEmpty: "لم تُضف أي ذكر بعد. اضغط ☆ على أي ذكر لإضافته هنا.",
    referenceTitle: "أصل الذكر",
    citation: "المصدر",
    narrator: "الراوي",
    grade: "الحكم والتخريج",
    noOrigin: "لم يُضف نص الحديث لهذا الذكر بعد.",
    explanation: "شرح الحديث",
  },
  quiz: {
    title: "الاختبارات",
    subtitle: "اختر اختباراً للبدء",
    start: "ابدأ الاختبار",
    next: "السؤال التالي",
    finish: "🏁 إنهاء الاختبار",
    backToList: "العودة للقائمة",
    backHome: "العودة للصفحة الرئيسية",
  },
  quizList: {
    titleHeader: "الاختبارات المتاحة",
    subtitleHeader: "Available Quizzes",
    akmelTitle: "أكمل الآية",
    akmelDesc: "تُعرض عليك بداية آية وعليك إكمالها من حفظك",
    mutashabihatTitle: "المتشابهات",
    mutashabihatDesc: "ميّز بين الآيات المتشابهة وأكمل الآية الصحيحة",
    nehayatTitle: "أكمل النهايات",
    nehayatDesc: "اختر الخاتمة الصحيحة للآية بعد علامة الوقف",
    resumeTitle: "تابع اختبارك",
    resumeProgress: "السؤال {n} من {total}",
    replaceConfirm: "لديك اختبار لم تُكمله. بدء اختبار جديد سيُلغي تقدّمك فيه.",
    replaceStart: "اختبار جديد",
    replaceCancel: "إلغاء",
  },
  quizSetup: {
    akmelTitle: "أكمل الآية",
    akmelSubtitle: "Quran Quiz — Complete the Verse",
    akmelInfo:
      "ستُعرض عليك بداية آية وعليك إكمالها. اختر نطاق الاختبار وعدد الأسئلة.",
    mutashabihatTitle: "المتشابهات",
    mutashabihatSubtitle: "Mutashabihat Quiz — Complete the Similar Verse",
    mutashabihatInfo:
      "ستُعرض عليك بداية آية مشتركة بين عدة آيات متشابهة، عليك إكمال الآية الصحيحة.",
    nehayatTitle: "أكمل النهايات",
    nehayatSubtitle: "Waqf Quiz — Complete the Ending",
    nehayatInfo:
      "ستُعرض عليك آية مقطوعة عند آخر علامة وقف، اختر الخاتمة الصحيحة من بين أربعة خيارات.",
    scope: "النطاق",
    scopeSurah: "سورة",
    scopePages: "صفحة",
    scopeJuz: "جزء",
    selectSurah: "اختر السورة",
    selectSurahs: "اختر السور",
    selectJuzs: "اختر الأجزاء",
    pageRange: "نطاق الصفحات",
    filterBySurah: "تصفية بسورة",
    allPages: "كل الصفحات",
    from: "من",
    to: "إلى",
    pageCount: "عدد الصفحات",
    questionCount: "عدد الأسئلة",
    hintOneSurah: "اختر سورة واحدة",
    hintOneSurahMin: "اختر سورة واحدة على الأقل",
    pickedSurahs: "سور",
    pickedJuzs: "أجزاء",
    juzWord: "جزء",
    start: "ابدأ الاختبار",
    backToList: "العودة للقائمة",
    tabSimple: "بسيط",
    tabAdvanced: "متقدم",
    yourRanges: "نطاقاتك",
    noRangesHint: "أضف جزءًا أو سورة أو نطاق صفحات لبدء بناء اختبارك",
    addRange: "أضف نطاقًا",
    addPageRange: "أضف النطاق",
    savedSets: "المجموعات المحفوظة",
    saveThisSet: "احفظ هذه المجموعة",
    updateSet: "تحديث",
    saveAsNew: "حفظ كجديدة",
    removeRange: "إزالة النطاق",
    deleteSet: "حذف",
    deletedToast: "تم الحذف",
    undo: "تراجع",
    renameSet: "إعادة التسمية",
    alreadyAdded: "مُضاف بالفعل",
    rangeTotals: "الإجمالي",
    pageWord: "ص",
    othersWord: "أخرى",
    matchModeLabel: "المتشابهات",
    matchAll: "كل المتشابهات",
    matchCrossSurah: "بين السور فقط",
    juzPlural: "أجزاء",
    surahPlural: "سور",
    pagePlural: "نطاقات صفحات",
    perPageMode: "أسئلة لكل صفحة",
    perPageCount: "عدد الأسئلة لكل صفحة",
    perPageTotal: "إجمالي الأسئلة",
    pagesWord: "صفحة",
  },
  quizTest: {
    questionOf: "سؤال",
    score: "النتيجة",
    exit: "✕",
    confirmExit: "هل تريد الخروج من الاختبار؟",
    exitConfirm: "خروج",
    exitCancel: "متابعة",
    hint: "تلميح",
    context: "سياق",
    hide: "إخفاء",
    submit: "إرسال",
    skip: "تخطي",
    promptComplete: "✽ أكمل الآية ✽",
    inputPlaceholder: "أكمل الآية هنا…",
    correctMsg: "أحسنت! إجابة صحيحة",
    skippedMsg: "تم التخطي",
    wrongMsg: "إجابة خاطئة",
    correctAnswer: "الإجابة الصحيحة:",
    completionVerse: "إكمال الآية:",
    nextQuestion: "السؤال التالي",
    finishQuiz: "إنهاء الاختبار",
    completeTitle: "انتهى الاختبار!",
    completeAkmelSub: "Akmel Al-Ayah Quiz Complete",
    completeMutashabihatSub: "Mutashabihat Quiz Complete",
    newQuiz: "اختبار جديد",
    quizListLink: "قائمة الاختبارات",
    loadingAkmel: "جاري تحضير الأسئلة…",
    loadingMutashabihat: "جاري تحميل المتشابهات…",
    errorNoConfig: "لا يوجد إعداد للاختبار",
    errorLoadingAkmel: "حدث خطأ أثناء تحميل الأسئلة",
    errorLoadingMutashabihat: "حدث خطأ أثناء تحميل الأسئلة",
    errorNoVerses: "لم يُعثر على آيات في النطاق المحدد.\nجرّب نطاقاً أوسع.",
    errorNoMutashabihat:
      "لم يُعثر على آيات متشابهة في النطاق المحدد.\nجرّب نطاقاً أوسع.",
    backToSetup: "العودة للإعداد",
    ayahLabel: "الآية",
    pageLabel: "صفحة",
    hizbLabel: "الحزب",
    comingSoon: "قريباً...",
    recite: "تلاوة",
    reciteStop: "إيقاف",
    reciteListening: "أستمع… تابع التلاوة",
    reciteNoMatch: "لم يتم التعرف على كلامك، حاول مجدداً",
    reciteIdentifying: "جاري الاستماع…",
    reciteRateLimited: "تم إبطاء الاستماع مؤقتًا…",
    reciteMicError: "تعذّر الوصول إلى الميكروفون",
  },
  voiceSearch: {
    button: "البحث بالتلاوة",
    starting: "جارٍ تشغيل الميكروفون…",
    listening: "أستمع…",
    hint: "اتلُ أي جزء من الآية.",
    keepReciting: "تابع التلاوة. قد تكون هذه الكلمات في أكثر من آية.",
    stop: "إيقاف",
    found: "الآية التي تلوتها",
    notFound: "لم يتم العثور على الآية",
    notFoundHint: "اتلُ جزءًا أطول من الآية بصوت واضح.",
    retry: "حاول مرة أخرى",
    micDenied: "الميكروفون غير مسموح به",
    micDeniedHint: "اسمح لرفيق باستخدام الميكروفون من إعدادات الهاتف، ثم حاول مرة أخرى.",
    failed: "توقف الاستماع",
    failedHint: "تأكد أن الميكروفون غير مستخدم في تطبيق آخر، ثم حاول مرة أخرى.",
  },

  mushaf: {
    page: "صفحة",
    juz: "جزء",
    hizb: "حزب",
    loading: "جاري تحميل الصفحة...",
    menu: "القائمة",
    surahsAndJuz: "السور والأجزاء",
    search: "بحث",
    settings: "الإعدادات",
    searchPlaceholder: "ابحث في القرآن الكريم...",
    searchTitle: "بحث في القرآن",
    settingsTitle: "الإعدادات",
    searching: "جاري البحث…",
    searchError: "تعذر البحث الآن، حاول مرة أخرى",
    searchResults: "نتائج البحث",
    noResults: "لا توجد نتائج",
    verseLabel: "الآية",
    pageLabelInResult: "صفحة",
    fontSize: "حجم الخط",
    fontType: "نوع الخط",
    moreSettings: "المزيد من الإعدادات",
    hideSelected: "إخفاء الآيات المحددة",
    clearSelection: "إلغاء التحديد",
    showAllHidden: "إظهار كل الآيات المخفية",
    selectionCount: (n: string) => `${n} آية محددة`,
    hide: "إخفاء",
    cancelSelection: "إلغاء التحديد",
    backLabel: "رجوع",
    closeLabel: "إغلاق",
    contextLoading: "جاري تحميل الصفحة…",
    contextClose: "إغلاق",
    contextHint: "تلميح",
    contextNextPage: "الصفحة التالية",
    contextPrevPage: "الصفحة السابقة",
    contextJumpBack: "العودة إلى آية السؤال",
    fontSizeOptions: [
      { value: "small", label: "صغير" },
      { value: "medium", label: "متوسط" },
      { value: "large", label: "كبير" },
      { value: "xlarge", label: "كبير جداً" },
    ],
    fontTypeOptions: [
      { value: "amiri", label: "أميري" },
      { value: "traditional", label: "تقليدي" },
      { value: "uthmani", label: "عثمان" },
      { value: "naskh", label: "نسخ" },
    ],
    audioError: "تعذر تشغيل الصوت",
    actionSheetTitle: (verseKey: string) => `الآية ${verseKey}`,
    play: "تشغيل",
    pause: "إيقاف",
    tafsir: "التفسير",
    tafsirUnavailable: "التفسير غير متوفر بعد",
    tafsirLoading: "جاري تحميل التفسير…",
    tafsirError: "تعذر تحميل التفسير",
    tafsirDownloading: "جاري التنزيل…",
    tafsirDownloadFailed: "تعذّر التنزيل",
    tafsirIncomplete: "التنزيل غير مكتمل",
    toggleHideTitle: "إخفاء الآيات المحددة",
    toggleShowTitle: "إظهار الآيات المحددة",
    nextVerseTitle: "إظهار الآية التالية",
    prevVerse: "الآية السابقة",
    nextVerse: "الآية التالية",
    similarVerses: "الآيات المتشابهة",
    similarVersesCount: (n) => `${n} آية تشترك مع هذه الآية في ثلاث كلمات متتالية أو أكثر`,
    noSimilarVerses: "لا توجد آية أخرى تشترك مع هذه الآية في ثلاث كلمات متتالية.",
    similarVersesLoading: "جارٍ البحث عن الآيات المتشابهة…",
    similarVersesError: "تعذّر البحث عن الآيات المتشابهة. حاول مرة أخرى.",
    micLabel: "المايكروفون",
    stopLabel: "إيقاف التشغيل",
    listening: "أستمع… تابع التلاوة",
    noMatch: "لم يتم التعرف على الآية — تأكد من أنك في الصفحة الصحيحة",
    identifying: "جاري تحديد الآية…",
    rateLimited: "تم إبطاء الاستماع مؤقتًا (الحد الأقصى للطلبات)…",
    listeningPaused: "المايكروفون متوقف حتى تنتهي الآية",
    recitePaused: "التسميع متوقف مؤقتًا",
    mistakeWrong: "كلمة خاطئة",
    mistakeMissed: "كلمة ناقصة",
    slipVowel: "حركة خاطئة",
    slipMadd: "المد قصير",
    slipGhunnah: "لم تُسمع الغنة",
    slipQalqalah: "لم تُسمع القلقلة",
    reviewOpen: "مراجعة",
    reviewTitle: "مراجعة التسميع",
    reviewLimits: "لا يفحص التطبيق كل أحكام التجويد، وقد تفوته بعض الأخطاء.",
    mistakeAyah: (n) => `في الآية ${n}`,
    reciteBegin: "ابدأ التلاوة",
    noSlipsYet: "لا أخطاء حتى الآن",
    mistakesCount: (n) => {
      if (n === 1) return "خطأ واحد";
      if (n === 2) return "خطآن";
      const rest = n % 100;
      const noun = n === 0 || (rest >= 3 && rest <= 10) ? "أخطاء" : rest > 10 ? "خطأً" : "خطأ";
      return `${toHindiNumbers(n)} ${noun}`;
    },
    tajweedCount: (n) => {
      if (n === 1) return "ملاحظة تجويد";
      if (n === 2) return "ملاحظتا تجويد";
      const few = n === 0 || (n % 100 >= 3 && n % 100 <= 10);
      return `${toHindiNumbers(n)} ${few ? "ملاحظات" : "ملاحظة"} تجويد`;
    },
    hearAyah: "استمع للآية",
    stopAyah: "إيقاف",
    hearMe: "استمع لتلاوتي",
    hearReciter: "استمع للقارئ",
    me: "تلاوتي",
    reciter: "القارئ",
    showOnMushaf: "عرض في المصحف",
    noSlipsNoticed: "لم يلاحظ التطبيق أخطاء",
    soundMissing: "لم يُسجَّل الصوت",
    soundPreparing: "جاري تجهيز الصوت…",
    timeline: "موضع الاستماع",
    notSaved: "لم يُحفظ",
    goBack: "رجوع",
    saveQuestion: "حفظ التسميع؟",
    save: "حفظ",
    dontSave: "لا",
    saved: "حُفظ",
    savedRecitations: "التسميعات المحفوظة",
    fullTitle: (max) => `لديك ${toHindiNumbers(max)} تسميعات محفوظة`,
    replaceOldest: "حذف الأقدم والحفظ",
    savedEmpty: "بعد التسميع يمكنك حفظ تلاوتك لتجدها هنا.",
    listFailed: "تعذّرت قراءة التسميعات المحفوظة. ارجع ثم افتح القائمة مرة أخرى.",
    saveFailed: "تعذّر الحفظ. تأكد من وجود مساحة على الهاتف.",
    deleteFailed: "تعذّر الحذف. حاول مرة أخرى.",
    deleteRecitation: "حذف هذا التسميع؟",
    deleteLabel: "حذف",
    savedOf: (n, max) => `${toHindiNumbers(n)} من ${toHindiNumbers(max)}`,
    fullBody: (name, date) => `لحفظ هذا التسميع سيُحذف الأقدم: ${name}، ${date}.`,
    recordingNoteTitle: "تسجيل تلاوتك",
    recordingNote: "يُسجَّل تسميعك على هاتفك لتستمع إليه بعد التلاوة، ولا يُرسل إلى أي مكان.",
    ok: "حسنًا",
  },
  playback: {
    title: "إعدادات التشغيل",
    selectRange: "اختر النطاق",
    startingVerse: "الآية الأولى",
    endingVerse: "الآية الأخيرة",
    reciter: "القارئ",
    manageDownloads: "إدارة التحميلات",
    playSpeed: "سرعة التلاوة",
    playEachVerse: "تكرار الآية",
    playTheRange: "تكرار النطاق",
    quickSelect: "اختيار سريع",
    playAudio: "تشغيل التلاوة",
    pause: "إيقاف",
    resume: "متابعة",
    times: (n: number) =>
      n === 1 ? "مرة واحدة" : n === 2 ? "مرتان" : n <= 10 ? `${toHindiNumbers(n)} مرات` : `${toHindiNumbers(n)} مرة`,
    loop: "تكرار مستمر",
    quickPage: (n: string) => `الصفحة ${n}`,
    quickFromPage: (n: string) => `من الصفحة ${n}`,
    quickFromPageToSurahEnd: (n: string) => `من الصفحة ${n} لآخر السورة`,
    quickSurah: (name: string) => `سورة ${name}`,
    quickJuz: (n: string) => `الجزء ${n}`,
    quickHizb: (n: string) => `الحزب ${n}`,
    quickAll: "كامل المصحف",
    closeLabel: "إغلاق",
    downloadsTitle: "إدارة التحميلات",
    downloadStart: "تحميل النطاق المختار",
    downloadRedownload: "إعادة التحميل",
    downloadCancel: "إيقاف التحميل",
    downloadClear: "مسح التحميلات",
    downloadProgress: (done: string, total: string) =>
      `تم تحميل ${done} من ${total}`,
    downloadEmpty: "لا توجد ملفات محفوظة بعد",
    nowPlaying: "قيد التشغيل",
    speedDefault: "افتراضي",
    rangeInvalid: "نطاق غير صالح",
    verseGap: "مهلة بين الآيات",
    verseGapHint: "سكوت بعد كل آية لتردّدها بعد القارئ",
    verseGapOff: "بلا",
    verseGapSeconds: (n: string) => `${n} ث`,
    verseGapAyah: "بطول الآية",
    increase: "زيادة",
    decrease: "إنقاص",
    quickCustom: (range: string) => `مخصص: ${range}`,
    quickCustomEmpty: "نطاق مخصص — اختر الآيات من الأعلى",
    downloadSurah: "تحميل السورة",
    downloadContinue: "إكمال التحميل",
    downloadDeleteSurah: (surah: string) => `حذف تلاوة ${surah}`,
    downloadClearAll: "مسح الكل",
    downloadSavedCount: (n: number) =>
      `محفوظ على الجهاز: ${n} ${n >= 3 && n <= 10 ? "آيات" : "آية"}`,
    downloadClearConfirmTitle: "مسح كل التحميلات؟",
    downloadClearConfirmBody: (n: number) =>
      `سيُحذف ${n} ${n >= 3 && n <= 10 ? "آيات" : "آية"} من الجهاز لكل القرّاء. يمكنك تحميلها مرة أخرى لاحقًا.`,
    downloadClearConfirm: "مسح الكل",
    cancel: "إلغاء",
  },

  settings: {
    title: "الإعدادات",
    subtitle: "تخصيص تجربة التطبيق",
    saved: "✓",
    sectionDisplay: "العرض",
    sectionLanguage: "اللغة",
    sectionAppearance: "المظهر",
    sectionQuran: "القرآن الكريم",
    sectionQuiz: "الاختبارات",
    sectionAzkar: "الأذكار",
    sectionNotifications: "التنبيهات",
    notificationsOn: (count) => `التذكيرات المفعّلة: ${count}`,
    notificationsOff: "كل التذكيرات متوقفة",
    sectionReset: "إعادة الضبط",
    sectionAttributions: "المصادر",
    attributionTanzil: "مشروع تنزيل",
    attributionTanzilDesc: "نص الآيات في الأذكار والمشاعر والبحث دون اتصال",
    attributionTasmee: "محرك التسميع Tasmee — Golden Quran",
    attributionTasmeeDesc: "النموذج مرخّص CC BY-SA 4.0",
    attributionTilawa: "Tilawa — MIT",
    attributionTilawaDesc: "محرك التسميع دون اتصال",
    attributionTajweedFormer: "Quran Lab TajweedFormer",
    attributionTajweedFormerDesc: "قد تخطئ الملاحظات",
    sectionSync: "المحتوى دون اتصال",
    widgets: {
      title: "أدوات الشاشة الرئيسية",
      rowDesc: "أضفها وغيّر ألوانها وحجم خطها",
      rowDescIos: "كيف تضيفها إلى شاشتك الرئيسية",
      back: "رجوع",
      kinds: {
        verse: { label: "آية اليوم", desc: "آية للتدبّر، تتجدّد كل يوم عند الفجر" },
        hifz: { label: "سلسلة المواظبة", desc: "سلسلتك، ومراجعة اليوم، ومتابعة القراءة" },
        tracker: { label: "متابعة العبادات", desc: "سجّل صلوات اليوم من الشاشة الرئيسية" },
        azkar: { label: "أذكار الصباح والمساء", desc: "أذكار الصباح من الفجر، وأذكار المساء من العصر" },
        prayer: { label: "مواقيت الصلاة", desc: "الصلاة القادمة مع العدّ التنازلي" },
        prayerList: { label: "مواقيت الصلاة: قائمة", desc: "كل المواقيت في قائمة رأسية" },
        prayerWide: { label: "مواقيت الصلاة: عريضة", desc: "كل المواقيت في صف واحد" },
      },
      add: "إضافة",
      show: "عرض",
      placed: "مضافة إلى الشاشة الرئيسية",
      customise: "تخصيص المظهر",
      howTo: "أضف أداة من رفيق",
      howToDesc:
        "اضغط مطولًا على مكان فارغ في الشاشة الرئيسية، ثم اختر إضافة أداة وابحث عن رفيق (Rafeeq). ستجد مواقيت الصلاة وآية اليوم وسلسلة المواظبة ومتابعة العبادات والأذكار.",
      blocked: "منع هاتفك إضافة الأداة. اسمح بها أولًا بهذه الخطوات:",
      helpTitle: "لم تظهر الأداة؟",
      helpDesc: "بعض الهواتف تطلب إذنًا قبل إضافة الأدوات",
      steps: [
        "اضغط «فتح إعدادات رفيق» بالأسفل، أو افتح إعدادات الهاتف ← التطبيقات ← رفيق.",
        "افتح «الأذونات»، وابحث عن «اختصارات الشاشة الرئيسية». قد تجدها ضمن «أذونات أخرى».",
        "اختر السماح.",
        "ارجع إلى هنا واضغط «إضافة» مرة أخرى.",
      ],
      stepsXiaomi: [
        "اضغط «فتح إعدادات رفيق» بالأسفل، أو افتح إعدادات الهاتف ← التطبيقات ← إدارة التطبيقات ← رفيق.",
        "افتح «أذونات أخرى».",
        "اضغط «اختصارات الشاشة الرئيسية» واختر السماح دائمًا.",
        "ارجع إلى هنا واضغط «إضافة» مرة أخرى.",
      ],
      openAppSettings: "فتح إعدادات رفيق",
      stepsFallback:
        "لا تجد هذا الإذن؟ أضف الأداة بنفسك: اضغط مطولًا على مكان فارغ في الشاشة الرئيسية، ثم اختر الأدوات وابحث عن رفيق، واسحب الأداة إلى الشاشة.",
    },
    syncLastSynced: "آخر مزامنة",
    syncNever: "لم تتم المزامنة بعد",
    syncNow: "مزامنة الآن",
    syncRunning: "جاري المزامنة…",
    syncOffline: "دون اتصال — ستتم المزامنة عند الاتصال",
    syncFailed: "تعذّرت المزامنة",
    syncTracked: "المصادر المتتبَّعة",
    syncNothingToSync: "لا يوجد محتوى محفوظ للمزامنة بعد",
    syncUpToDate: "المحتوى مُحدَّث",
    syncToday: "اليوم",
    syncYesterday: "أمس",
    syncDaysAgo: (n: number) => `قبل ${n} يوم`,
    syncOverdue: "المحتوى بحاجة إلى مزامنة",
    fontSize: "حجم الخط العربي",
    fontSizeDesc: "حجم النصوص القرآنية والأذكار",
    nightMode: "الوضع الليلي",
    nightModeDesc: "خلفية داكنة تريح العين",
    transliteration: "إظهار النطق اللاتيني",
    transliterationDesc: "الحروف الرومانية تحت الآيات",
    reciter: "القارئ",
    reciterDesc: "الصوت المستخدم في التلاوة",
    tajweed: "ألوان التجويد",
    tajweedDesc: "تلوين أحكام التجويد في الآيات",
    tajweedNotes: "ملاحظات التجويد",
    tajweedNotesDesc: "تُظهر أخطاء الحركات والمد والغنة والقلقلة أثناء التسميع",
    mushafType: "نوع المصحف",
    mushafScreen: {
      title: "نوع المصحف",
      subtitle: "اختر المصحف الأقرب لما تقرأ وتحفظ منه.",
      back: "رجوع",
      pages: "١٥ سطرًا في ٦٠٤ صفحات",
      desc1405: "الطبعة الأولى المنتشرة في كثير من البلدان، بمواضع الآيات المعهودة.",
      desc1421: "الطبعة الأحدث، عُدّلت فيها بدايات بعض الأسطر ومواضع الآيات لتسهيل القراءة.",
      tajweedRules: "أحكام التجويد",
      tajweedRulesDesc: "ماذا يعني كل لون",
    },
    autoNextPage: "الانتقال التلقائي",
    autoNextPageDesc: "الانتقال للصفحة التالية عند نهاية الصفحة",
    quizDifficulty: "مستوى الصعوبة",
    quizDifficultyDesc: "المستوى الافتراضي للاختبارات",
    showHints: "إظهار التلميحات",
    showHintsDesc: "تفعيل التلميحات افتراضياً في الاختبار",
    soundEffects: "المؤثرات الصوتية",
    soundEffectsDesc: "أصوات الإجابة الصحيحة والخاطئة",
    azkarVibration: "الاهتزاز عند العدّ",
    azkarVibrationDesc: "اهتزاز خفيف عند كل ضغطة",
    azkarCounterSound: "صوت العدّاد",
    azkarCounterSoundDesc: "صوت عند الوصول لعدد الذِّكر",
    prayerReminders: "تنبيهات مواقيت الصلاة",
    prayerRemindersDesc: "تنبيه عند دخول وقت كل صلاة",
    azkarReminders: "تذكير الأذكار اليومية",
    azkarRemindersDesc: "تنبيه بعد الفجر وبعد العصر للأذكار",
    fastingReminders: "تذكير صيام السنة",
    fastingRemindersDesc: "تنبيه في الليلة السابقة للاثنين والخميس والأيام البيض وعرفة وتاسوعاء وعاشوراء والست من شوال",
    streakReminder: "تذكير سلسلة المواظبة",
    streakReminderDesc: "تنبيه يومي للمحافظة على سلسلة المواظبة في الحفظ",
    notificationsDenied: "اسمح للتطبيق بالإشعارات لتفعيل التذكير",
    remindersLate: "قد تتأخر التنبيهات",
    remindersSilenced: "لن تصل التذكيرات",
    remindersSilencedDesc: "إشعارات رفيق متوقفة في إعدادات الآيفون. فعّلها من الإعدادات ثم الإشعارات",
    exactAlarmsDesc: "اسمح بالمنبهات الدقيقة ليصل التذكير في وقته",
    batteryRestrictedDesc: "هاتفك يؤخر تنبيهات التطبيقات في الخلفية. من إعدادات التطبيق فعّل «التشغيل التلقائي» واجعل توفير البطارية «بلا قيود»",
    allow: "سماح",
    openSettings: "الإعدادات",
    resetDefaults: "استعادة الإعدادات الافتراضية",
    resetDefaultsDesc: "إعادة جميع الإعدادات لقيمها الأصلية",
    resetButton: "إعادة",
    resetConfirmTitle: "استعادة الإعدادات؟",
    resetConfirmMessage: "سيتم إعادة جميع الإعدادات إلى قيمها الافتراضية. لا يمكن التراجع عن هذا الإجراء.",
    resetConfirmYes: "نعم، استعادة",
    resetConfirmCancel: "إلغاء",
    language: "لغة التطبيق",
    languageDesc: "اختر لغة واجهة التطبيق",
    arabic: "العربية",
    english: "English",
    version: "الإصدار",
    difficulties: [
      { value: "easy", label: "سهل" },
      { value: "medium", label: "متوسط" },
      { value: "hard", label: "صعب" },
    ],
    reciters: [
      { value: "minshawi-murattal", label: "محمد صديق المنشاوي — مرتل" },
      { value: "husary", label: "محمود خليل الحصري" },
      { value: "minshawi", label: "محمد صديق المنشاوي — مجود" },
      { value: "sudais", label: "عبد الرحمن السديس" },
      { value: "afasy", label: "مشاري راشد العفاسي" },
      { value: "ghamdi", label: "سعد الغامدي" },
    ],
  },

  tafsirSettings: {
    title: "التفاسير",
    subtitle: "إدارة التفاسير المحفوظة",
    backLabel: "رجوع",
    sectionDownloaded: "التفاسير المحفوظة",
    sectionAvailable: "التفاسير المتاحة",
    noDownloads: "لا توجد تفاسير محفوظة بعد",
    noDownloadsHint: "احفظ تفسيراً من القائمة أدناه لاستخدامه بدون إنترنت",
    remove: "إزالة",
    download: "حفظ",
    downloading: "جارٍ الحفظ…",
    downloaded: "محفوظ",
    languageGroup: (lang: string) => lang,
  },

  update: {
    noteTitle: "يتوفر إصدار جديد من رفيق",
    noteLine: "حدّث التطبيق لتحصل على أحدث الإصلاحات والميزات",
    noteCta: "تحديث",
    noteDismiss: "لاحقًا",
  },

  reminderNotifications: {
    azkarMorningTitle: "أذكار الصباح",
    azkarMorningText: "حان وقت أذكار الصباح",
    azkarEveningTitle: "أذكار المساء",
    azkarEveningText: "حان وقت أذكار المساء",
    fastingText: "صيام سنة. جهّز سحورك وانوِ الصيام الليلة.",
    fastingMondayTitle: "غداً يوم الاثنين",
    fastingThursdayTitle: "غداً يوم الخميس",
    fastingWhiteDaysTitle: "غداً من الأيام البيض",
    fastingArafahTitle: "غداً يوم عرفة",
    fastingAshuraTitle: "غداً يوم عاشوراء",
    fastingTasuaTitle: "غداً يوم تاسوعاء",
    fastingShawwalTitle: "يمكنك البدء بصيام الست من شوال غداً",
    streakTitle: "سلسلة المواظبة على الحفظ",
    streakText: "لا تقطع سلسلتك، حفظ اليوم بانتظارك.",
  },

  account: {
    signInTitle: "سجّل الدخول للمزامنة",
    signInWhy: "لتتزامن بياناتك بين أجهزتك",
    continueGoogle: "المتابعة عبر Google",
    continueApple: "الاستمرار باستخدام Apple",
    close: "إغلاق",
    signInFailed: "تعذّر تسجيل الدخول، حاول مرة أخرى",
    signIn: "تسجيل الدخول",
    signOut: "تسجيل الخروج",
    signedOutTitle: "سجّل الدخول إلى رفيق",
    signedOutLine: "تتزامن ملاحظاتك وحفظك وإعداداتك بين أجهزتك.",
    deleteAccount: "حذف الحساب",
    sectionTitle: "الحساب",
    deleteTitle: "حذف حسابك؟",
    deleteLede: "لا يمكن التراجع عن الحذف. سيُحذف نهائياً:",
    deleteWhat: ["حسابك في رفيق", "البيانات المتزامنة المخزّنة مع حسابك"],
    deleteKeep: "الإبقاء على الحساب",
    deleting: "جارٍ الحذف…",
    deleteFailed: "تعذّر حذف حسابك. تحقّق من الاتصال وحاول مرة أخرى.",
    deleted: "تم حذف الحساب",
    syncSynced: (when: string) => `تمت المزامنة · ${when}`,
    syncJustNow: "الآن",
    syncSyncing: "جارٍ المزامنة…",
    syncOffline: "بانتظار الاتصال",
    syncError: "تعذّرت المزامنة، اضغط للمحاولة مرة أخرى",
    syncKeepNote: "البيانات المتزامنة مع حسابك تبقى كما هي، والملف يُضاف إليها.",
    syncChoose: "المزامنة متوقفة، اضغط لاختيار ما يحدث لبيانات هذا الهاتف",
    syncConsent: "المزامنة متوقفة، اضغط لتشغيلها",
    consentTitle: "تشغيل المزامنة؟",
    consentLede: "سيحفظ رفيق نسخة من بياناتك في حسابك لتبقى أجهزتك متطابقة:",
    consentWhat: [
      "الملاحظات والمواضع المحفوظة والآيات المخفية",
      "خطط الحفظ وتقدّمه وسلسلة المواظبة",
      "متابعة العبادات، ومنها الصلوات والصيام التي تسجّلها",
      "الأذكار المفضّلة ونطاقات الاختبار وسجلّ الاستماع",
      "الإعدادات وآخر صفحة وعمليات البحث الأخيرة",
    ],
    consentNote: "لا تُستخدم إلا للمزامنة. يمكنك إيقافها بتسجيل الخروج، وحذف النسخة بحذف حسابك.",
    consentYes: "تشغيل المزامنة",
    consentNo: "ليس الآن",
    phoneDataTitle: "على هذا الهاتف بيانات حساب آخر",
    phoneDataLede: "ملاحظات ومواضع محفوظة وحفظ ومتابعة عبادات من حساب سابق. لن تبدأ المزامنة حتى تختار.",
    phoneDataAdd: "إضافتها إلى حسابي",
    phoneDataAddNote: "تُدمج مع بياناتك وتظهر على أجهزتك الأخرى. اختر هذا إن كانت بياناتك أنت.",
    phoneDataAddDo: "إضافة إلى حسابي",
    phoneDataReplace: "استخدام بيانات حسابي فقط",
    phoneDataReplaceNote: "تُزال بيانات الحساب الآخر من هذا الهاتف، ويضيع نهائياً ما لم تتم مزامنته منها.",
    phoneDataReplaceDo: "إزالة وتحميل بياناتي",
    phoneDataSync: "كلا الخيارين يشغّل المزامنة، فيحفظ رفيق في حسابك من الآن نسخة من:",
    phoneDataPick: "اختر أحد الخيارين",
    phoneDataBusy: "جارٍ التنفيذ…",
    phoneDataLater: "لاحقاً",
    phoneDataFailed: "تعذّر إكمال ذلك. تحقّق من الاتصال وحاول مرة أخرى.",
  },

  hifz: {
    tabLabel: "الحفظ",
    title: "خطة المراجعة",
    subtitle: "راجع حفظك بانتظام",
    setupTitle: "إعداد خطة المراجعة",
    setupSubtitle: "حدّد ما حفظته وهدف المراجعة",
    memorizedSection: "ما حفظتَه",
    addMemorized: "إضافة محفوظات",
    addByJuz: "بجزء",
    addBySurah: "بسورة",
    addByPages: "بصفحات",
    juzLabel: "الجزء",
    surahLabel: "السورة",
    fromPage: "من صفحة",
    toPage: "إلى صفحة",
    selectJuz: "اختر الجزء",
    selectSurah: "اختر السورة",
    remove: "حذف",
    editRange: "تعديل الصفحات",
    saveRange: "حفظ",
    cancelEdit: "إلغاء",
    noMemorized: "لم تُضف محفوظات بعد",
    goalSection: "إعداد الجلسات",
    goalSectionDesc: "تُقسَّم محفوظاتك إلى جلسات متساوية. أنجز ما تستطيع منها كل يوم وفق وقتك.",
    pagesPerSession: "لكل جلسة",
    unitPages: "صفحة",
    unitRub: "ربع",
    unitHizb: "حزب",
    unitJuz: "جزء",
    quantityPerSession: "الكمية لكل جلسة",
    generatePlan: "توليد الخطة",
    updatePlan: "تحديث الخطة",
    planTitle: "خطة المراجعة",
    planSession: (n: string) => `الجلسة ${n}`,
    planPages: (from: string, to: string) => `ص ${from} – ${to}`,
    planJuz: (n: string) => `الجزء ${n}`,
    planDone: "تمّ",
    planUndone: "لم يتمّ",
    planProgress: (done: string, total: string) => `${done} / ${total} جلسة`,
    planReset: "إعادة الخطة",
    planEdit: "تعديل الإعداد",
    planDelete: "حذف الخطة",
    planEmpty: "لا توجد جلسات في الخطة",
    backToSetup: "العودة للإعداد",
    sessionNext: "الحالية",
    sessionRemaining: "التالية",
    quranMemorized: "من القرآن محفوظ",
    planCompletion: "من الخطة منجز",
    sessionsDone: "مكتملة",
    sessionsLeft: "متبقية",
    streakDays: "يوم متتالي",
    streakInfoTitle: "سلسلة المواظبة",
    streakReminder: "تذكير سلسلة المواظبة",
    streakReminderAt: "ذكّرني الساعة",
    streakInfoBody: (n) =>
      `حافظ على سلسلتك بإتمام جلسة واحدة على الأقل كل يوم. إذا فاتك يوم، يمكنك استعادة السلسلة بإكمال ${n} جلسات في اليوم التالي.`,
    streakInfoOk: "حسنًا",
    streakRecoverAvailable: (n) =>
      `فاتك يوم أمس! أكمل ${n} جلسات اليوم لاستعادة سلسلتك ومتابعتها.`,
    streakRestoreTitle: (days) => `استعد سلسلتك (${days} يوماً)`,
    streakRestoreStart: (needed, lastDay) =>
      lastDay
        ? `اليوم آخر فرصة للبدء: أكمل جلسة اليوم ثم كل يوم حتى ${needed} أيام متتالية، فتعود سلسلتك ومعها هذه الأيام.`
        : `ابدأ اليوم أو غداً: أكمل جلسة كل يوم ${needed} أيام متتالية، فتعود سلسلتك ومعها هذه الأيام.`,
    streakRestoreProgress: (done, needed) => `أكملت ${done} من ${needed} أيام. أكمل جلسة كل يوم حتى تعود سلسلتك.`,
    streakRestoreOneChance: "إن فاتك يوم، تضيع هذه الفرصة.",
    streakRestored: (days) => `عادت سلسلتك: ${days} يوماً.`,
    streakRecoverNeeded: (n) =>
      n === 1 ? "بقيت جلسة واحدة لاستعادة السلسلة." : `بقيت ${n} جلسات لاستعادة السلسلة.`,
    openInQuran: "افتح في القرآن",
    quizFromSession: "اختبر نفسك",
    sessionPrevious: "السابقة",
    viewAllSessions: "عرض جميع الجلسات",
    sessionsAll: "جميع الجلسات",
    daysActive: "أيام منذ البداية",
    todaySessions: "جلسة اليوم",
    todaySessionsEmpty: "لم تُكمل أي جلسة اليوم بعد",
    bestPlan: "أفضل جولة",
    latestPlan: "آخر جولة",
    sessionsWord: "جلسة",
    bestPlanDays: "يوم",
    bestPlanPages: "ص",
    bestPlanNone: "لا يوجد بعد",
    heroToday: "جلسات اليوم",
    heroBestDay: "أفضل يوم",
    resetConfirmTitle: "إعادة الخطة؟",
    resetConfirmBody: "سيتم مسح تقدمك في جميع الجلسات. هل أنت متأكد؟",
    resetConfirmYes: "إعادة",
    resetConfirmNo: "إلغاء",
    deleteConfirmTitle: "حذف الخطة؟",
    deleteConfirmBody: "سيتم حذف الخطة وكل تقدمك نهائيًا والعودة إلى صفحة إنشاء خطة جديدة. هل أنت متأكد؟",
    deleteConfirmYes: "حذف",
    deleteConfirmNo: "إلغاء",
    sessionsUncompleted: "غير مكتملة",
    sessionsCompleted: "مكتملة",
    startNewRound: "ابدأ جولة جديدة",
    newRoundConfirmTitle: "ابدأ جولة جديدة؟",
    newRoundConfirmBody: "سيتم إعادة ضبط جميع الجلسات وبدء الخطة من جديد. سيُحفظ سجل أفضل خطة.",
    newRoundConfirmYes: "ابدأ",
    newRoundConfirmNo: "إلغاء",
  },
};

const en: AppStrings = {
  appName: "Rafeeq",
  appSub: "رفيق",
  dir: "ltr",
  tagline: "Your Quran Companion",
  tabs: {
    home: "Home",
    quran: "Quran",
    quiz: "Quizzes",
    azkar: "Azkar",
    ahadith: "Ahadith",
    hifz: "Hifz",
    account: "Account",
    more: "More",
    settings: "Settings",
    comingSoon: "Coming soon...",
    quizInProgress: "quiz in progress",
  },
  home: {
    bismillah: "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ",
  },
  more: {
    title: "More",
    account: "Account",
    settings: "Settings",
    prayerTimes: "Prayer Times & Qibla",
    tracker: "Worship Tracker",
    feelings: "Feelings",
  },
  feelings: {
    title: "Feelings",
    prompt: "How are you feeling?",
    verses: "Verses",
    duas: "Duas",
    back: "Back",
    openInMushaf: "Open in the mushaf",
  },
  tracker: {
    title: "Worship Tracker",
    menuSettings: "Tracker settings",
    menuInfo: "How it works",
    back: "Back",
    menu: "More options",
    locked: "Locked until its time begins",
    viewingPast: "Viewing a past day",
    backToToday: "Back to today",
    openCalendar: "Pick a day from the calendar",
    prevMonth: "Previous month",
    nextMonth: "Next month",
    sections: {
      prayers: "Prayers", azkar: "Azkar", quran: "The Quran",
      daily: "Daily worship", rawatib: "Sunnah prayers", fasting: "Fasting",
    },
    items: {
      fajr: { title: "Fajr" }, dhuhr: { title: "Dhuhr" }, asr: { title: "Asr" },
      maghrib: { title: "Maghrib" }, isha: { title: "Isha" },
      azkarMorning: { title: "Morning azkar" },
      azkarEvening: { title: "Evening azkar" },
      azkarSleep: { title: "Sleep azkar" },
      quranDaily: { title: "Quran reading", subtitle: "A daily portion of the Quran" },
      duha: { title: "Duha prayer", subtitle: "2 to 8 rak'ahs after sunrise" },
      sunnahFajr: { title: "Fajr sunnah", subtitle: "2 rak'ahs before Fajr" },
      sunnahDhuhrBefore: { title: "Dhuhr sunnah (before)", subtitle: "4 rak'ahs before Dhuhr" },
      sunnahDhuhrAfter: { title: "Dhuhr sunnah (after)", subtitle: "2 rak'ahs after Dhuhr" },
      sunnahMaghrib: { title: "Maghrib sunnah", subtitle: "2 rak'ahs after Maghrib" },
      sunnahIsha: { title: "Isha sunnah", subtitle: "2 rak'ahs after Isha" },
      qiyam: { title: "Qiyam al-Layl & Witr", subtitle: "From after Isha until Fajr, closed with Witr: 1, 3, 5, 7 or 11 rak'ahs" },
    },
    fastTodayTitle: "I fasted today",
    fasting: {
      ramadan: { chip: "Ramadan", subtitle: "Fasting the month of Ramadan" },
      arafah: { chip: "Day of Arafah", subtitle: "Fasting the Day of Arafah" },
      ashura: { chip: "Ashura", subtitle: "Fasting the Day of Ashura" },
      tasua: { chip: "Tasu'a", subtitle: "Fasting the 9th of Muharram" },
      shawwal: { chip: "Six of Shawwal", subtitle: "Fasting six days of Shawwal" },
      whiteDays: { chip: "White Days", subtitle: "Fasting the White Days" },
      monday: { chip: "Monday", subtitle: "Fasting on Monday" },
      thursday: { chip: "Thursday", subtitle: "Fasting on Thursday" },
    },
    settings: {
      title: "Tracker settings",
      question: "What counts toward completion?",
      obligatory: "Required",
      footnote: "The five prayers always count for 50%. Enabled sections share the remaining 50%; use − and + to give a section more or less of it.",
      less: "Decrease share of",
      more: "Increase share of",
    },
    info: {
      subtitle: "Track your daily worship and stay consistent",
      purposeTitle: "An organising aid",
      purpose: "Tracking is an aid to help you keep up with obligatory and sunnah acts. It is not an act of worship in itself, nor a sunnah of the Prophet ﷺ. Keep it between you and Allah, not for collecting points, boasting or ",
      riyaLink: "showing off",
      purposeEnd: ".",
      riyaTitle: "Showing off (Riya)",
      howTitle: "How to use it",
      how: [
        "Tap any act to mark it done, and tap again to undo",
        "Long-press azkar to open them, or the Quran to open it (Surah Al-Kahf on Fridays)",
        "Everything resets automatically each day at Fajr",
      ],
      lockedTitle: "Time-bound acts",
      locked: [
        "A prayer or its sunnah can't be logged before its time begins",
        "Azkar and voluntary prayers open at their recommended times",
      ],
      credit: "This feature is inspired by the Athkar app by FaresNet",
    },
  },
  prayerTimes: {
    title: "Prayer Times",
    fajr: "Fajr",
    sunrise: "Sunrise",
    dhuhr: "Dhuhr",
    jumuah: "Jumu'ah",
    asr: "Asr",
    maghrib: "Maghrib",
    isha: "Isha",
    duha: "Duha",
    midnight: "Midnight",
    last_third: "Last third",
    additionalTimes: "Additional times",
    nextPrayer: "Next prayer",
    remaining: "in {time}",
    method: "Calculation method",
    madhab: "Madhab",
    shafi: "Shafi",
    hanafi: "Hanafi",
    methodEgyptian: "Egyptian General Authority of Survey",
    methodUmmAlQura: "Umm al-Qura, Makkah",
    methodMwl: "Muslim World League",
    methodKarachi: "University of Islamic Sciences, Karachi",
    methodNorthAmerica: "Islamic Society of North America",
    methodDubai: "Dubai",
    methodQatar: "Qatar",
    methodKuwait: "Kuwait",
    methodSingapore: "Singapore",
    methodMoonSighting: "Moonsighting Committee",
    locationNeeded: "Set your location",
    locationNeededDesc: "Prayer times and the qibla are worked out on your device from your location. To show your town's name, your phone looks it up with its own map service (Google or Apple) when you set your location. Rafeeq doesn't send your location to its servers.",
    grantLocation: "Use my location",
    locationDenied: "Could not get your location. You can allow it in the app's settings.",
    locationFailed: "Could not get a location fix. Try again somewhere with a clearer view of the sky.",
    show: "Shown times",
    showDesc: "Choose what appears in the list",
    alwaysShown: "Always",
    qibla: "Qibla",
    qiblaFromNorth: "{deg}° from north",
    qiblaNoSensor: "This device has no compass. The bearing from north is shown above.",
    qiblaCalibrate: "Move the device in a figure eight to calibrate the compass",
    qiblaTurnOnCompass: "Turn on compass",
    prayersTab: "Prayers",
    turnLeft: "Turn left",
    turnRight: "Turn right",
    facingQibla: "Facing the qibla",
    updateLocation: "Update location",
    locating: "Finding your location…",
    locationUpdated: "Location updated",
    locationUpdatedTo: (place) => `Location updated: ${place}`,
    locationServicesOff: "Location services are off",
    locationServicesOffDesc: "Turn on location in your device settings, then try again.",
    menuTitle: "Options",
    menuLabel: "Prayer times options",
    calculationTitle: "Calculation and madhab",
    calculationDesc: "Changes the times shown",
    methodHint:
      "Authorities differ on the sun angles for Fajr and Isha. Pick the one used where you are.",
    madhabHint: "The Hanafi madhab sets Asr later than the Shafi'i.",
    hijriCalendar: "Hijri calendar",
    hijriCalendarDesc:
      "Umm al-Qura calendar. Where you live, a month may begin a day earlier or later.",
    prevMonth: "Previous month",
    nextMonth: "Next month",
    backToToday: "Today",
    nextOccasion: "Next occasion",
    occasionToday: "Today",
    occasionTomorrow: "Tomorrow",
    occasionInDays: (days) => `In ${days} days`,
    occasions: {
      newYear: "Islamic New Year",
      tasua: "Tasu'a",
      ashura: "Ashura",
      ramadanStart: "Ramadan begins",
      lastTen: "Last ten days of Ramadan",
      eidFitr: "Eid al-Fitr",
      dhulHijjahTen: "First ten days of Dhul Hijjah",
      arafah: "Day of Arafah",
      eidAdha: "Eid al-Adha",
      tashreeq: "Days of Tashreeq",
      whiteDays: "The White Days",
    },
  },
  exitConfirm: "Swipe again to exit",
  prayerAlarms: {
    menuLabel: "Alarms",
    menuOn: "{n} on",
    menuNone: "None set",
    title: "Prayer alarms",
    desc: "Ring before or after a prayer every day, even with the app closed",
    rowAlarms: "Alarms for {prayer}",
    atPrayer: "At the prayer time",
    before: "Before",
    after: "After",
    offsetHint: "Up to 3 hours from the prayer",
    minutes: "Minutes",
    label: "Label",
    labelPlaceholder: "For example, Suhoor",
    repeat: "Repeat",
    everyDay: "Every day",
    ramadanOnly: "Only during Ramadan",
    ramadanOnlyDesc: "Uses the Umm al-Qura calendar. Adjust the start under alarm settings.",
    ramadan: "Ramadan",
    rings: "Rings {when}",
    todayAt: "today at {time}",
    tomorrowAt: "tomorrow at {time}",
    dateAt: "{date} at {time}",
    neverRings: "Won't ring with these settings",
    off: "Off",
    toggle: "Turn alarm on or off",
    save: "Save alarm",
    delete: "Delete alarm",
    newTitle: "New {prayer} alarm",
    editTitle: "{prayer} alarm",
    back: "Back to alarms",
    decrease: "Fewer minutes",
    increase: "More minutes",
    settingsTitle: "Alarm settings",
    sound: "Sound",
    defaultSound: "Phone's alarm sound",
    defaultSoundIos: "Default sound",
    phoneSounds: "Phone sounds",
    audioFile: "Audio file",
    snooze: "Snooze",
    minutesShort: "{n} min",
    vibrate: "Vibrate",
    ramadanStarts: "Ramadan starts",
    ramadanStartsDesc: "Match your local moon sighting",
    ramadanEarlier: "Day earlier",
    ramadanCalculated: "As calculated",
    ramadanLater: "Day later",
    warnNotifications: "Notifications are off, so a ringing alarm has no Stop button.",
    warnNotificationsIos: "Alerts are off for Rafeeq, so alarms can't ring.",
    shortRing: "On this version of iOS an alarm rings for 30 seconds, as a notification, and makes no sound in silent mode. From iOS 26 it rings until you stop it.",
    warnExact: "Alarms may ring a few minutes late.",
    warnFullScreen: "Alarms won't fill the lock screen. They'll show as a notification.",
    warnBattery: "Your phone may stop alarms to save battery.",
    allow: "Allow",
    openSettings: "Open settings",
    notificationsNeeded: "Allow notifications to turn alarms on.",
    saveFailed: "Couldn't save the alarm. Try again.",
    nextAlarm: "Next alarm",
    untitled: "Alarm",
    tabsLabel: "Prayers",
    adhanOf: "{prayer} adhan",
    beforeAdhan: "{d} before the adhan",
    afterAdhan: "{d} after the adhan",
    atAdhan: "At the adhan",
    countNone: "None",
    countOne: "1 alarm",
    countTwo: "2 alarms",
    countFew: "{n} alarms",
    countMany: "{n} alarms",
    dayChips: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    dayNames: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
  },

  offline: {
    message: "This feature is only available when connected to the Internet",
    download: "Downloading recitations requires an Internet connection",
    recite: "Recite mode requires an Internet connection",
    tafsir: "Tafsir requires an Internet connection",
    search: "Searching these pages requires an Internet connection",
  },
  azkar: {
    title: "Azkar",
    subtitle:
      "From Sahih al-Adhkar al-Jami' by Sheikh al-Albani, may Allah have mercy on him",
    back: "Back",
    backToCategories: "Back to Categories",
    backHome: "Home",
    done: "✓ Done",
    doneAlt: "Done ✓",
    reset: "↺",
    resetTitle: "Reset counter",
    zikr: "dhikr",
    allDone: "✅ All complete",
    favorite: "Add to My Azkar",
    unfavorite: "Remove from My Azkar",
    play: "Play",
    pause: "Pause",
    reference: "Origin",
    myAzkarTitle: "My Azkar",
    myAzkarSubtitle: "The adhkar you have favourited",
    myAzkarEmpty: "Nothing here yet. Tap ☆ on any dhikr to add it.",
    referenceTitle: "Origin of the Dhikr",
    citation: "Source",
    narrator: "Narrator",
    grade: "Grade & collection",
    noOrigin: "The hadith text for this dhikr has not been added yet.",
    explanation: "Explanation of the hadith",
  },
  quiz: {
    title: "Quizzes",
    subtitle: "Choose a quiz to begin",
    start: "Start Quiz",
    next: "Next Question",
    finish: "🏁 Finish Quiz",
    backToList: "Back to List",
    backHome: "Back to Home",
  },
  quizList: {
    titleHeader: "Available Quizzes",
    subtitleHeader: "الاختبارات المتاحة",
    akmelTitle: "Complete the Verse",
    akmelDesc: "Complete the verse from memory",
    mutashabihatTitle: "Mutashabihat",
    mutashabihatDesc: "Distinguish and complete similar-opening verses",
    nehayatTitle: "Complete the Ending",
    nehayatDesc: "Choose the correct ending of the verse after its Waqf sign",
    resumeTitle: "Continue your quiz",
    resumeProgress: "Question {n} of {total}",
    replaceConfirm: "You have a quiz in progress. Starting a new one will discard it.",
    replaceStart: "New quiz",
    replaceCancel: "Cancel",
  },
  quizSetup: {
    akmelTitle: "Complete the Verse",
    akmelSubtitle: "اختبار القرآن — أكمل الآية",
    akmelInfo:
      "You will be shown the start of a verse and asked to complete it. Choose your scope and number of questions.",
    mutashabihatTitle: "Mutashabihat",
    mutashabihatSubtitle: "اختبار المتشابهات — أكمل الآية المتشابهة",
    mutashabihatInfo:
      "You'll be shown an opening shared by several similar verses — complete the correct one.",
    nehayatTitle: "Complete the Ending",
    nehayatSubtitle: "اختبار الوقف — أكمل النهايات",
    nehayatInfo:
      "A verse is shown up to its last Waqf sign. Choose the correct ending from four options.",
    scope: "Scope",
    scopeSurah: "Surah",
    scopePages: "Pages",
    scopeJuz: "Juz",
    selectSurah: "Select Surah",
    selectSurahs: "Select Surahs",
    selectJuzs: "Select Juzs",
    pageRange: "Page Range",
    filterBySurah: "Filter by Surah",
    allPages: "All Pages",
    from: "From",
    to: "To",
    pageCount: "Page count",
    questionCount: "Questions",
    hintOneSurah: "Pick one surah",
    hintOneSurahMin: "Pick at least one surah",
    pickedSurahs: "surahs",
    pickedJuzs: "juzs",
    juzWord: "Juz",
    start: "Start Quiz",
    backToList: "Back to List",
    tabSimple: "Simple",
    tabAdvanced: "Advanced",
    yourRanges: "Your ranges",
    noRangesHint: "Add a juz, surah or page range to start building your quiz",
    addRange: "Add a range",
    addPageRange: "Add range",
    savedSets: "Saved sets",
    saveThisSet: "Save this set",
    updateSet: "Update",
    saveAsNew: "Save as new",
    removeRange: "Remove range",
    deleteSet: "Delete",
    deletedToast: "Deleted",
    undo: "Undo",
    renameSet: "Rename",
    alreadyAdded: "Already added",
    rangeTotals: "Total",
    pageWord: "p.",
    othersWord: "others",
    matchModeLabel: "Similar verses",
    matchAll: "All similar verses",
    matchCrossSurah: "Between surahs only",
    juzPlural: "juz",
    surahPlural: "surahs",
    pagePlural: "page ranges",
    perPageMode: "Questions per page",
    perPageCount: "Questions for each page",
    perPageTotal: "Total questions",
    pagesWord: "pages",
  },
  quizTest: {
    questionOf: "Question",
    score: "Score",
    exit: "✕",
    confirmExit: "Exit the quiz?",
    exitConfirm: "Exit",
    exitCancel: "Continue",
    hint: "Hint",
    context: "Context",
    hide: "Hide",
    submit: "Submit",
    skip: "Skip",
    promptComplete: "✽ Complete the verse ✽",
    inputPlaceholder: "Type the rest of the verse here…",
    correctMsg: "Correct — well done!",
    skippedMsg: "Skipped",
    wrongMsg: "Incorrect",
    correctAnswer: "Correct answer:",
    completionVerse: "Completion:",
    nextQuestion: "Next Question",
    finishQuiz: "Finish Quiz",
    completeTitle: "Quiz complete!",
    completeAkmelSub: "اكتمل اختبار أكمل الآية",
    completeMutashabihatSub: "اكتمل اختبار المتشابهات",
    newQuiz: "New Quiz",
    quizListLink: "Quiz List",
    loadingAkmel: "Preparing questions…",
    loadingMutashabihat: "Loading mutashabihat…",
    errorNoConfig: "No quiz configuration found",
    errorLoadingAkmel: "Error loading questions",
    errorLoadingMutashabihat: "Error loading questions",
    errorNoVerses: "No verses found in the selected range.\nTry a wider scope.",
    errorNoMutashabihat:
      "No similar verses found in the selected range.\nTry a wider scope.",
    backToSetup: "Back to Setup",
    ayahLabel: "Ayah",
    pageLabel: "Page",
    hizbLabel: "Hizb",
    comingSoon: "Coming soon...",
    recite: "Recite",
    reciteStop: "Stop",
    reciteListening: "Listening… keep reciting",
    reciteNoMatch: "Didn't catch that — try again",
    reciteIdentifying: "Listening…",
    reciteRateLimited: "Slowing down temporarily…",
    reciteMicError: "Couldn't access the microphone",
  },
  voiceSearch: {
    button: "Search by reciting",
    starting: "Turning on the microphone…",
    listening: "Listening…",
    hint: "Recite any part of a verse.",
    keepReciting: "Keep reciting. These words may be in more than one verse.",
    stop: "Stop",
    found: "The verse you recited",
    notFound: "No verse found",
    notFoundHint: "Recite a longer part of the verse, clearly.",
    retry: "Try again",
    micDenied: "Microphone not allowed",
    micDeniedHint: "Allow Rafeeq to use the microphone in your phone settings, then try again.",
    failed: "Listening stopped",
    failedHint: "Check that no other app is using the microphone, then try again.",
  },

  mushaf: {
    page: "Page",
    juz: "Juz",
    hizb: "Hizb",
    loading: "Loading page...",
    menu: "Menu",
    surahsAndJuz: "Surahs & Juz",
    search: "Search",
    settings: "Settings",
    searchPlaceholder: "Search the Quran...",
    searchTitle: "Search the Quran",
    settingsTitle: "Settings",
    searching: "Searching…",
    searchError: "Search failed, please try again",
    searchResults: "Results",
    noResults: "No results",
    verseLabel: "Verse",
    pageLabelInResult: "Page",
    fontSize: "Font size",
    fontType: "Font type",
    moreSettings: "More settings",
    hideSelected: "Hide selected verses",
    clearSelection: "Clear selection",
    showAllHidden: "Show all hidden verses",
    contextLoading: "Loading page…",
    contextClose: "Close",
    contextHint: "Hint",
    contextNextPage: "Next page",
    contextPrevPage: "Previous page",
    contextJumpBack: "Go back to the target verse",
    selectionCount: (n: string) => `${n} verse${n === "1" ? "" : "s"} selected`,
    hide: "Hide",
    cancelSelection: "Cancel selection",
    backLabel: "Back",
    closeLabel: "Close",
    fontSizeOptions: [
      { value: "small", label: "Small" },
      { value: "medium", label: "Medium" },
      { value: "large", label: "Large" },
      { value: "xlarge", label: "X-Large" },
    ],
    fontTypeOptions: [
      { value: "amiri", label: "Amiri" },
      { value: "traditional", label: "Traditional" },
      { value: "uthmani", label: "Uthmani" },
      { value: "naskh", label: "Naskh" },
    ],
    audioError: "Could not play audio",
    actionSheetTitle: (verseKey: string) => `Verse ${verseKey}`,
    play: "Play",
    pause: "Pause",
    tafsir: "Tafsir",
    tafsirUnavailable: "Tafsir is not available yet",
    tafsirLoading: "Loading tafsir…",
    tafsirError: "Could not load tafsir",
    tafsirDownloading: "Downloading…",
    tafsirDownloadFailed: "Download failed",
    tafsirIncomplete: "Download incomplete",
    toggleHideTitle: "Hide selected verses",
    toggleShowTitle: "Show selected verses",
    nextVerseTitle: "Reveal next verse",
    prevVerse: "Previous verse",
    nextVerse: "Next verse",
    similarVerses: "Similar verses",
    similarVersesCount: (n) => `${n} ${n === "1" ? "verse shares" : "verses share"} three or more words in a row with this one`,
    noSimilarVerses: "No other verse shares three words in a row with this one.",
    similarVersesLoading: "Finding similar verses…",
    similarVersesError: "Couldn't search for similar verses. Try again.",
    micLabel: "Microphone",
    stopLabel: "Stop playback",
    listening: "Listening… keep reciting",
    noMatch: "Not matching this page — make sure you're on the right page",
    identifying: "Identifying the verse…",
    rateLimited: "Slowing down temporarily (rate limit)…",
    listeningPaused: "Microphone off until the ayah ends",
    recitePaused: "Reciting is paused",
    mistakeWrong: "Wrong word",
    mistakeMissed: "Missed word",
    slipVowel: "Wrong harakah",
    slipMadd: "Madd too short",
    slipGhunnah: "Ghunnah not heard",
    slipQalqalah: "Qalqalah not heard",
    reviewOpen: "Review",
    reviewTitle: "Recitation review",
    reviewLimits: "The app doesn't check every tajweed rule and may miss some slips.",
    mistakeAyah: (n) => `in ayah ${n}`,
    reciteBegin: "Start reciting",
    noSlipsYet: "No slips noticed so far",
    mistakesCount: (n) => (n === 1 ? "1 mistake" : `${n} mistakes`),
    tajweedCount: (n) => (n === 1 ? "1 tajweed note" : `${n} tajweed notes`),
    hearAyah: "Hear the ayah",
    stopAyah: "Stop",
    hearMe: "Hear me",
    hearReciter: "Hear the reciter",
    me: "Me",
    reciter: "Reciter",
    showOnMushaf: "Show on the mushaf",
    noSlipsNoticed: "The app noticed no slips",
    soundMissing: "The sound was not recorded",
    soundPreparing: "Preparing the sound…",
    timeline: "Place in the recording",
    notSaved: "Not saved",
    goBack: "Go back",
    saveQuestion: "Save this recitation?",
    save: "Save",
    dontSave: "No",
    saved: "Saved",
    savedRecitations: "Saved recitations",
    fullTitle: (max) => `You have ${max} saved recitations`,
    replaceOldest: "Delete the oldest and save",
    savedEmpty: "After reciting, you can save your recitation and find it here.",
    listFailed: "Couldn't read your saved recitations. Go back and open the list again.",
    saveFailed: "Couldn't save. Check that the phone has free space.",
    deleteFailed: "Couldn't delete. Try again.",
    deleteRecitation: "Delete this recitation?",
    deleteLabel: "Delete",
    savedOf: (n, max) => `${n} of ${max}`,
    fullBody: (name, date) => `To save this one, the oldest will be deleted: ${name}, ${date}.`,
    recordingNoteTitle: "Your recitation is recorded",
    recordingNote:
      "Your recitation is recorded on your phone so you can hear it afterwards. It isn't sent anywhere.",
    ok: "OK",
  },
  playback: {
    title: "Playback Settings",
    selectRange: "Select Range",
    startingVerse: "Starting Verse",
    endingVerse: "Ending Verse",
    reciter: "Reciter",
    manageDownloads: "Manage downloads",
    playSpeed: "Play speed",
    playEachVerse: "Play each verse",
    playTheRange: "Play the range",
    quickSelect: "Quick Select",
    playAudio: "Play Audio",
    pause: "Pause",
    resume: "Resume",
    times: (n: number) => (n === 1 ? "1 time" : `${n} times`),
    loop: "Loop",
    quickPage: (n: string) => `PG. ${n}`,
    quickFromPage: (n: string) => `from PG. ${n}`,
    quickFromPageToSurahEnd: (n: string) => `PG. ${n} to surah end`,
    quickSurah: (name: string) => `Surah ${name}`,
    quickJuz: (n: string) => `Juz ${n}`,
    quickHizb: (n: string) => `Hizb ${n}`,
    quickAll: "All",
    closeLabel: "Close",
    downloadsTitle: "Manage downloads",
    downloadStart: "Download selected range",
    downloadRedownload: "Re-download",
    downloadCancel: "Stop download",
    downloadClear: "Clear cached audio",
    downloadProgress: (done: string, total: string) =>
      `Downloaded ${done} of ${total}`,
    downloadEmpty: "No audio cached yet",
    nowPlaying: "Now playing",
    speedDefault: "default",
    rangeInvalid: "Invalid range",
    verseGap: "Pause between verses",
    verseGapHint: "Silence after each verse so you can repeat it",
    verseGapOff: "Off",
    verseGapSeconds: (n: string) => `${n}s`,
    verseGapAyah: "Verse length",
    increase: "Increase",
    decrease: "Decrease",
    quickCustom: (range: string) => `Custom: ${range}`,
    quickCustomEmpty: "Custom range — pick verses above",
    downloadSurah: "Download surah",
    downloadContinue: "Finish download",
    downloadDeleteSurah: (surah: string) => `Delete audio for ${surah}`,
    downloadClearAll: "Clear all",
    downloadSavedCount: (n: number) => `Saved on this device: ${n} ${n === 1 ? "verse" : "verses"}`,
    downloadClearConfirmTitle: "Clear all downloads?",
    downloadClearConfirmBody: (n: number) =>
      `${n} ${n === 1 ? "verse" : "verses"} will be removed from this device for every reciter. You can download them again later.`,
    downloadClearConfirm: "Clear all",
    cancel: "Cancel",
  },

  settings: {
    title: "Settings",
    subtitle: "Customize your experience",
    saved: "✓",
    sectionDisplay: "Display",
    sectionLanguage: "Language",
    sectionAppearance: "Appearance",
    sectionQuran: "Quran",
    sectionQuiz: "Quizzes",
    sectionAzkar: "Azkar",
    sectionNotifications: "Notifications",
    notificationsOn: (count) => `${count} ${count === 1 ? "reminder" : "reminders"} on`,
    notificationsOff: "All reminders off",
    sectionReset: "Reset",
    sectionAttributions: "Attributions",
    attributionTanzil: "Tanzil Project",
    attributionTanzilDesc: "Verse text in Azkar, Feelings and offline search",
    attributionTasmee: "Tasmee recitation engine — Golden Quran",
    attributionTasmeeDesc: "Model licensed CC BY-SA 4.0",
    attributionTilawa: "Tilawa — MIT",
    attributionTilawaDesc: "Offline recitation engine",
    attributionTajweedFormer: "Quran Lab TajweedFormer",
    attributionTajweedFormerDesc: "Feedback can be wrong",
    widgets: {
      title: "Widgets",
      rowDesc: "Add them, and change their colours and text size",
      rowDescIos: "How to add them to your Home Screen",
      back: "Back",
      kinds: {
        verse: { label: "Verse of the day", desc: "A verse to reflect on, new each day at Fajr" },
        hifz: { label: "Hifz streak", desc: "Your streak, today's review and where you stopped reading" },
        tracker: { label: "Worship tracker", desc: "Tick today's prayers from your home screen" },
        azkar: { label: "Morning and evening azkar", desc: "Morning azkar from Fajr, evening azkar from Asr" },
        prayer: { label: "Prayer times", desc: "The next prayer, with a countdown" },
        prayerList: { label: "Prayer times: list", desc: "All times in a vertical list" },
        prayerWide: { label: "Prayer times: wide", desc: "All times in one row" },
      },
      add: "Add",
      show: "Show",
      placed: "On your home screen",
      customise: "Customise",
      howTo: "Add a Rafeeq widget",
      howToDesc:
        "Touch and hold an empty spot on your Home Screen, choose to add a widget, and search for Rafeeq. There are widgets for prayer times, the verse of the day, your Hifz streak, the worship tracker and azkar.",
      blocked: "Your phone blocked the widget. Allow it first:",
      helpTitle: "Widget didn't appear?",
      helpDesc: "Some phones ask for a permission before adding widgets",
      steps: [
        "Tap “Open Rafeeq's settings” below, or go to your phone's Settings › Apps › Rafeeq.",
        "Open Permissions and look for “Home screen shortcuts”. It may be under “Other permissions”.",
        "Choose Allow.",
        "Come back here and tap Add again.",
      ],
      stepsXiaomi: [
        "Tap “Open Rafeeq's settings” below, or go to your phone's Settings › Apps › Manage apps › Rafeeq.",
        "Open “Other permissions”.",
        "Tap “Home screen shortcuts” and choose Always allow.",
        "Come back here and tap Add again.",
      ],
      openAppSettings: "Open Rafeeq's settings",
      stepsFallback:
        "Can't find that permission? Add the widget yourself: touch and hold an empty spot on your home screen, choose Widgets, search for Rafeeq, and drag the widget out.",
    },
    sectionSync: "Offline content",
    syncLastSynced: "Last synced",
    syncNever: "Not synced yet",
    syncNow: "Sync now",
    syncRunning: "Syncing…",
    syncOffline: "Offline — will sync when connected",
    syncFailed: "Sync failed",
    syncTracked: "Tracked sources",
    syncNothingToSync: "No saved content to sync yet",
    syncUpToDate: "Content is up to date",
    syncToday: "Today",
    syncYesterday: "Yesterday",
    syncDaysAgo: (n: number) => `${n} days ago`,
    syncOverdue: "Content is due a sync",
    fontSize: "Arabic Font Size",
    fontSizeDesc: "Size of Quranic and Azkar text",
    nightMode: "Night Mode",
    nightModeDesc: "Dark background for comfortable reading",
    transliteration: "Show Transliteration",
    transliterationDesc: "Roman letters below each verse",
    reciter: "Reciter",
    reciterDesc: "Voice used for recitation",
    tajweed: "Tajweed Colors",
    tajweedDesc: "Color-code tajweed rules in verses",
    tajweedNotes: "Tajweed notes",
    tajweedNotesDesc: "Shows harakah, madd, ghunnah and qalqalah slips while you recite",
    mushafType: "Mushaf type",
    mushafScreen: {
      title: "Mushaf type",
      subtitle: "Pick the Mushaf closest to the one you read and memorise from.",
      back: "Back",
      pages: "15 lines, 604 pages",
      desc1405: "The original edition, used in many countries, with the familiar verse positions.",
      desc1421: "The newer edition, with some line starts and verse positions revised for easier reading.",
      tajweedRules: "Tajweed rules",
      tajweedRulesDesc: "What each colour means",
    },
    autoNextPage: "Auto-advance",
    autoNextPageDesc: "Move to next page when scrolled to end",
    quizDifficulty: "Difficulty",
    quizDifficultyDesc: "Default difficulty for quizzes",
    showHints: "Show Hints",
    showHintsDesc: "Enable hints by default during quizzes",
    soundEffects: "Sound Effects",
    soundEffectsDesc: "Right/wrong answer sounds",
    azkarVibration: "Counter Vibration",
    azkarVibrationDesc: "Gentle haptic on each tap",
    azkarCounterSound: "Counter Sound",
    azkarCounterSoundDesc: "Sound when a dhikr is completed",
    prayerReminders: "Prayer Time Reminders",
    prayerRemindersDesc: "A notification when each prayer time begins",
    azkarReminders: "Daily Azkar Reminders",
    azkarRemindersDesc: "A reminder after Fajr and after Asr",
    fastingReminders: "Sunnah Fasting Reminders",
    fastingRemindersDesc: "The night before Mondays, Thursdays, the White Days, Arafah, Tasu'a, Ashura and the six of Shawwal",
    streakReminder: "Hifz Streak Reminder",
    streakReminderDesc: "A daily reminder to keep your hifz streak",
    notificationsDenied: "Allow notifications to turn on reminders",
    remindersLate: "Reminders may arrive late",
    remindersSilenced: "Reminders can't show",
    remindersSilencedDesc: "Notifications are off for Rafeeq in iPhone Settings. Turn them on under Settings, then Notifications",
    exactAlarmsDesc: "Allow exact alarms so reminders arrive on time",
    batteryRestrictedDesc: "Your phone delays background alerts. In app settings, turn on Autostart and set Battery saver to No restrictions",
    allow: "Allow",
    openSettings: "Settings",
    resetDefaults: "Restore Defaults",
    resetDefaultsDesc: "Reset all settings to their original values",
    resetButton: "Reset",
    resetConfirmTitle: "Restore settings?",
    resetConfirmMessage: "All settings will be reset to their default values. This action cannot be undone.",
    resetConfirmYes: "Yes, restore",
    resetConfirmCancel: "Cancel",
    language: "App Language",
    languageDesc: "Choose interface language",
    arabic: "العربية",
    english: "English",
    version: "Version",
    difficulties: [
      { value: "easy", label: "Easy" },
      { value: "medium", label: "Medium" },
      { value: "hard", label: "Hard" },
    ],
    reciters: [
      {
        value: "minshawi-murattal",
        label: "Muhammad Siddiq Al-Minshawi — Murattal",
      },
      { value: "husary", label: "Mahmoud Khalil Al-Husary" },
      { value: "minshawi", label: "Muhammad Siddiq Al-Minshawi — Mujawwad" },
      { value: "sudais", label: "Abdul Rahman Al-Sudais" },
      { value: "afasy", label: "Mishary Rashid Al-Afasy" },
      { value: "ghamdi", label: "Sa'd Al-Ghamdi" },
    ],
  },

  tafsirSettings: {
    title: "Tafsir Library",
    subtitle: "Manage saved tafsirs",
    backLabel: "Back",
    sectionDownloaded: "Saved Tafsirs",
    sectionAvailable: "Available Tafsirs",
    noDownloads: "No tafsirs saved yet",
    noDownloadsHint: "Save a tafsir from the list below to use it offline",
    remove: "Remove",
    download: "Save",
    downloading: "Saving…",
    downloaded: "Saved",
    languageGroup: (lang: string) => lang,
  },

  update: {
    noteTitle: "A new version of Rafeeq is ready",
    noteLine: "Update for the latest fixes and features.",
    noteCta: "Update",
    noteDismiss: "Later",
  },

  reminderNotifications: {
    azkarMorningTitle: "Morning azkar",
    azkarMorningText: "Time for the morning remembrances",
    azkarEveningTitle: "Evening azkar",
    azkarEveningText: "Time for the evening remembrances",
    fastingText: "A Sunnah fast. Plan your suhoor and make your intention tonight.",
    fastingMondayTitle: "Tomorrow is Monday",
    fastingThursdayTitle: "Tomorrow is Thursday",
    fastingWhiteDaysTitle: "Tomorrow is one of the White Days",
    fastingArafahTitle: "Tomorrow is the Day of Arafah",
    fastingAshuraTitle: "Tomorrow is Ashura",
    fastingTasuaTitle: "Tomorrow is Tasu'a",
    fastingShawwalTitle: "The six days of Shawwal can start tomorrow",
    streakTitle: "Your hifz streak",
    streakText: "Don't break your streak: today's hifz is waiting.",
  },

  account: {
    signInTitle: "Sign in to sync",
    signInWhy: "Your data syncs across your phones",
    continueGoogle: "Continue with Google",
    continueApple: "Continue with Apple",
    close: "Close",
    signInFailed: "Couldn't sign in. Please try again.",
    signIn: "Sign in",
    signOut: "Sign out",
    signedOutTitle: "Sign in to Rafeeq",
    signedOutLine: "Your notes, Hifz progress and settings sync across your phones.",
    deleteAccount: "Delete account",
    sectionTitle: "Account",
    deleteTitle: "Delete your account?",
    deleteLede: "This can't be undone. It permanently deletes:",
    deleteWhat: ["Your Rafeeq account", "Synced data stored with your account"],
    deleteKeep: "Keep account",
    deleting: "Deleting…",
    deleteFailed: "Couldn't delete your account. Check your connection and try again.",
    deleted: "Account deleted",
    syncSynced: (when: string) => `Synced · ${when}`,
    syncJustNow: "just now",
    syncSyncing: "Syncing…",
    syncOffline: "Waiting for connection",
    syncError: "Couldn't sync — tap to retry",
    syncKeepNote: "Synced data on your account is kept; the file adds to it.",
    syncChoose: "Sync is paused. Tap to choose what happens to this phone's data",
    syncConsent: "Sync is off. Tap to turn it on",
    consentTitle: "Turn on sync?",
    consentLede: "Rafeeq will keep a copy of your data in your account, so your devices stay in step:",
    consentWhat: [
      "Notes, bookmarks and hidden verses",
      "Hifz plans, progress and streak",
      "Worship tracker, including the prayers and fasts you record",
      "Favourite azkar, quiz range sets and listening history",
      "Settings, last page and recent searches",
    ],
    consentNote: "It is used only for sync. Sign out to stop it, or delete your account to delete the copy.",
    consentYes: "Turn on sync",
    consentNo: "Not now",
    phoneDataTitle: "This phone has another account's data",
    phoneDataLede: "It holds notes, bookmarks, Hifz progress and worship tracking from an earlier account. Sync waits until you choose.",
    phoneDataAdd: "Add it to my account",
    phoneDataAddNote: "It merges with your data and appears on your other devices. Pick this if the data is yours.",
    phoneDataAddDo: "Add to my account",
    phoneDataReplace: "Use only my account's data",
    phoneDataReplaceNote: "The other account's data is removed from this phone. Anything it hadn't synced is lost for good.",
    phoneDataReplaceDo: "Remove it and load mine",
    phoneDataSync: "Either choice turns on sync. From then on, Rafeeq keeps a copy in your account of your:",
    phoneDataPick: "Pick an option",
    phoneDataBusy: "Working…",
    phoneDataLater: "Decide later",
    phoneDataFailed: "Couldn't finish. Check your connection and try again.",
  },

  hifz: {
    tabLabel: "Hifz",
    title: "Revision Planner",
    subtitle: "Revise your memorization regularly",
    setupTitle: "Set Up Your Plan",
    setupSubtitle: "Define what you've memorized and your revision goal",
    memorizedSection: "Memorized Content",
    addMemorized: "Add Memorized",
    addByJuz: "By Juz",
    addBySurah: "By Surah",
    addByPages: "By Pages",
    juzLabel: "Juz",
    surahLabel: "Surah",
    fromPage: "From page",
    toPage: "To page",
    selectJuz: "Select Juz",
    selectSurah: "Select Surah",
    remove: "Remove",
    editRange: "Edit pages",
    saveRange: "Save",
    cancelEdit: "Cancel",
    noMemorized: "No memorized content added yet",
    goalSection: "Session Setup",
    goalSectionDesc: "Your memorized content is divided into equal sessions. Complete as many as you can each day at your own pace.",
    pagesPerSession: "per session",
    unitPages: "Pages",
    unitRub: "Rub'",
    unitHizb: "Hizb",
    unitJuz: "Juz",
    quantityPerSession: "Quantity per session",
    generatePlan: "Generate Plan",
    updatePlan: "Update Plan",
    planTitle: "Revision Plan",
    planSession: (n: string) => `Session ${n}`,
    planPages: (from: string, to: string) => `Pg. ${from}–${to}`,
    planJuz: (n: string) => `Juz ${n}`,
    planDone: "Done",
    planUndone: "Mark done",
    planProgress: (done: string, total: string) => `${done} / ${total} sessions`,
    planReset: "Reset Plan",
    planEdit: "Edit Setup",
    planDelete: "Delete Plan",
    planEmpty: "No sessions in this plan",
    backToSetup: "Back to Setup",
    sessionNext: "Current",
    sessionRemaining: "Up Next",
    quranMemorized: "Quran memorized",
    planCompletion: "Plan complete",
    sessionsDone: "done",
    sessionsLeft: "left",
    streakDays: "day streak",
    streakInfoTitle: "Streak",
    streakReminder: "Streak reminder",
    streakReminderAt: "Remind me at",
    streakInfoBody: (n) =>
      `Keep your streak by completing at least one session every day. If you miss a day, you can win the streak back by completing ${n} sessions the next day.`,
    streakInfoOk: "Got it",
    streakRecoverAvailable: (n) =>
      `You missed yesterday! Complete ${n} sessions today to recover your streak and keep it going.`,
    streakRestoreTitle: (days) => `Restore your ${days}-day streak`,
    streakRestoreStart: (needed, lastDay) =>
      lastDay
        ? `Today is the last day to start: do a session today and every day for ${needed} days in a row, and your streak comes back with those days added.`
        : `Start today or tomorrow: do a session every day for ${needed} days in a row, and your streak comes back with those days added.`,
    streakRestoreProgress: (done, needed) => `${done} of ${needed} days done. Do a session every day until your streak is back.`,
    streakRestoreOneChance: "Miss a day and this chance is gone.",
    streakRestored: (days) => `Your streak is back: ${days} days.`,
    streakRecoverNeeded: (n) =>
      n === 1 ? "1 more session to recover your streak." : `${n} more sessions to recover your streak.`,
    openInQuran: "Open in Quran",
    quizFromSession: "Quiz yourself",
    sessionPrevious: "Previous",
    viewAllSessions: "View All Sessions",
    sessionsAll: "All Sessions",
    daysActive: "Days Since Start",
    todaySessions: "today",
    todaySessionsEmpty: "No sessions completed today yet",
    bestPlan: "Best Round",
    latestPlan: "Last Round",
    sessionsWord: "sessions",
    bestPlanDays: "d",
    bestPlanPages: "pg",
    bestPlanNone: "None yet",
    heroToday: "Sessions Today",
    heroBestDay: "Best Day",
    resetConfirmTitle: "Reset Plan?",
    resetConfirmBody: "This will clear your progress on all sessions. Are you sure?",
    resetConfirmYes: "Reset",
    resetConfirmNo: "Cancel",
    deleteConfirmTitle: "Delete Plan?",
    deleteConfirmBody: "This permanently deletes the plan and all your progress, returning you to the create-plan screen. Are you sure?",
    deleteConfirmYes: "Delete",
    deleteConfirmNo: "Cancel",
    sessionsUncompleted: "Uncompleted",
    sessionsCompleted: "Completed",
    startNewRound: "Start New Round",
    newRoundConfirmTitle: "Start a New Round?",
    newRoundConfirmBody: "All sessions will be reset and the plan starts fresh. Your best plan record will be saved.",
    newRoundConfirmYes: "Start",
    newRoundConfirmNo: "Cancel",
  },
};

export const STRINGS: Record<Lang, AppStrings> = { ar, en };
