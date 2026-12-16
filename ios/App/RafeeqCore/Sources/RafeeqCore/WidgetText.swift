import Foundation

/// The widgets' wording: Android's widget strings under their Android names,
/// held to strings.xml by ios-core-sync.test.ts. Like Android's, the widgets
/// speak the phone's language, not the app's: Arabic or, for any other, English.
/// The alarms are the exception: they ring in the app's language.
public enum WidgetText: String, CaseIterable, Sendable {
    case prayerWidgetLabelStrip = "prayer_widget_label_strip"
    case prayerWidgetNameFajr = "prayer_widget_name_fajr"
    case prayerWidgetNameSunrise = "prayer_widget_name_sunrise"
    case prayerWidgetNameDuha = "prayer_widget_name_duha"
    case prayerWidgetNameDhuhr = "prayer_widget_name_dhuhr"
    case prayerWidgetNameJumuah = "prayer_widget_name_jumuah"
    case prayerWidgetNameAsr = "prayer_widget_name_asr"
    case prayerWidgetNameMaghrib = "prayer_widget_name_maghrib"
    case prayerWidgetNameIsha = "prayer_widget_name_isha"
    case prayerWidgetNameMidnight = "prayer_widget_name_midnight"
    case prayerWidgetNameLastThird = "prayer_widget_name_last_third"
    case prayerWidgetPrompt = "prayer_widget_prompt"
    case verseWidgetLabel = "verse_widget_label"
    case verseWidgetDesc = "verse_widget_desc"
    case verseWidgetTitle = "verse_widget_title"
    case hifzWidgetLabel = "hifz_widget_label"
    case hifzWidgetDesc = "hifz_widget_desc"
    case hifzWidgetTitle = "hifz_widget_title"
    case hifzWidgetDays = "hifz_widget_days"
    case hifzWidgetDoneToday = "hifz_widget_done_today"
    case hifzWidgetKeepGoing = "hifz_widget_keep_going"
    case hifzWidgetStart = "hifz_widget_start"
    case hifzWidgetNoPlan = "hifz_widget_no_plan"
    case hifzWidgetNoData = "hifz_widget_no_data"
    case hifzWidgetNextPages = "hifz_widget_next_pages"
    case hifzWidgetNextPage = "hifz_widget_next_page"
    case hifzWidgetContinue = "hifz_widget_continue"
    case hifzWidgetOpenMushaf = "hifz_widget_open_mushaf"
    case azkarWidgetLabel = "azkar_widget_label"
    case azkarWidgetDesc = "azkar_widget_desc"
    case azkarWidgetMorning = "azkar_widget_morning"
    case azkarWidgetEvening = "azkar_widget_evening"
    case azkarWidgetUntilAsr = "azkar_widget_until_asr"
    case azkarWidgetUntilFajr = "azkar_widget_until_fajr"
    case azkarWidgetTap = "azkar_widget_tap"
    case trackerWidgetLabel = "tracker_widget_label"
    case trackerWidgetDesc = "tracker_widget_desc"
    case fastCardMonday = "fast_card_monday"
    case fastCardThursday = "fast_card_thursday"
    case fastCardWhiteDays = "fast_card_white_days"
    case fastCardArafah = "fast_card_arafah"
    case fastCardAshura = "fast_card_ashura"
    case fastCardTasua = "fast_card_tasua"
    case fastCardShawwal = "fast_card_shawwal"
    case fastCardToday = "fast_card_today"
    case fastCardTomorrow = "fast_card_tomorrow"
    case alarmStop = "alarm_stop"
    case alarmSnooze = "alarm_snooze"
    case alarmRinging = "alarm_ringing"

    private static let table: [WidgetText: (en: String, ar: String)] = [
        .prayerWidgetLabelStrip: ("Prayer times", "مواقيت الصلاة"),
        .prayerWidgetNameFajr: ("Fajr", "الفجر"),
        .prayerWidgetNameSunrise: ("Sunrise", "الشروق"),
        .prayerWidgetNameDuha: ("Duha", "الضحى"),
        .prayerWidgetNameDhuhr: ("Dhuhr", "الظهر"),
        .prayerWidgetNameJumuah: ("Jumu'ah", "الجمعة"),
        .prayerWidgetNameAsr: ("Asr", "العصر"),
        .prayerWidgetNameMaghrib: ("Maghrib", "المغرب"),
        .prayerWidgetNameIsha: ("Isha", "العشاء"),
        .prayerWidgetNameMidnight: ("Midnight", "م. الليل"),
        .prayerWidgetNameLastThird: ("L Third", "ث. الاخير"),
        .prayerWidgetPrompt: ("Open the app to set your location", "افتح التطبيق لتحديد الموقع"),
        .verseWidgetLabel: ("Verse of the day", "آية اليوم"),
        .verseWidgetDesc: ("A verse to reflect on, new each day at Fajr", "آية للتدبّر، تتجدّد كل يوم عند الفجر"),
        .verseWidgetTitle: ("Verse of the day", "آية اليوم"),
        .hifzWidgetLabel: ("Hifz streak", "سلسلة المواظبة"),
        .hifzWidgetDesc: ("Your streak, today's session and where you stopped reading", "سلسلتك، ومراجعة اليوم، وأين توقفت في القراءة"),
        .hifzWidgetTitle: ("Hifz streak", "سلسلة المواظبة"),
        .hifzWidgetDays: ("days in a row", "يوم متتالي"),
        .hifzWidgetDoneToday: ("Done today", "تمّت مراجعة اليوم"),
        .hifzWidgetKeepGoing: ("Today's hifz is waiting", "مراجعة اليوم بانتظارك"),
        .hifzWidgetStart: ("Start a new streak today", "ابدأ سلسلة جديدة اليوم"),
        .hifzWidgetNoPlan: ("Set up a review plan", "أنشئ خطة المراجعة"),
        .hifzWidgetNoData: ("Open Rafeeq to see your streak", "افتح رفيق لعرض سلسلتك"),
        .hifzWidgetNextPages: ("Next: pages %@–%@", "التالي: الصفحات %@–%@"),
        .hifzWidgetNextPage: ("Next: page %@", "التالي: صفحة %@"),
        .hifzWidgetContinue: ("Continue · page %@", "متابعة القراءة · صفحة %@"),
        .hifzWidgetOpenMushaf: ("Open the Mushaf", "افتح المصحف"),
        .azkarWidgetLabel: ("Morning and evening azkar", "أذكار الصباح والمساء"),
        .azkarWidgetDesc: ("Morning azkar from Fajr, evening azkar from Asr", "أذكار الصباح من الفجر، وأذكار المساء من العصر"),
        .azkarWidgetMorning: ("Morning azkar", "أذكار الصباح"),
        .azkarWidgetEvening: ("Evening azkar", "أذكار المساء"),
        .azkarWidgetUntilAsr: ("Until Asr · %@", "حتى العصر · %@"),
        .azkarWidgetUntilFajr: ("Until Fajr · %@", "حتى الفجر · %@"),
        .azkarWidgetTap: ("Tap to read", "اضغط للقراءة"),
        .trackerWidgetLabel: ("Worship tracker", "متابعة العبادات"),
        .trackerWidgetDesc: ("Tick today's prayers from your home screen", "سجّل صلوات اليوم من الشاشة الرئيسية"),
        .fastCardMonday: ("Monday fast", "صيام الاثنين"),
        .fastCardThursday: ("Thursday fast", "صيام الخميس"),
        .fastCardWhiteDays: ("White Days", "الأيام البيض"),
        .fastCardArafah: ("Arafah", "يوم عرفة"),
        .fastCardAshura: ("Ashura", "عاشوراء"),
        .fastCardTasua: ("Tasu'a", "تاسوعاء"),
        .fastCardShawwal: ("Six of Shawwal", "ست من شوال"),
        .fastCardToday: ("Today", "اليوم"),
        .fastCardTomorrow: ("Tomorrow", "غدًا"),
        .alarmStop: ("Stop", "إيقاف"),
        .alarmSnooze: ("Snooze", "غفوة"),
        .alarmRinging: ("Prayer alarm", "منبّه الصلاة"),
    ]

    public func text(arabic: Bool, _ values: String...) -> String {
        let entry = Self.table[self]!
        return String(format: arabic ? entry.ar : entry.en, arguments: values.map { $0 as NSString })
    }
}
