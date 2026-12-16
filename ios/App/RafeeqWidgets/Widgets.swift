import RafeeqCore
import RafeeqWidgetUI
import SwiftUI
import WidgetKit

struct PrayerWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "prayer", provider: MomentProvider()) { entry in
            PrayerEntryView(entry: entry).card(entry.look).widgetURL(URL(string: "rafeeq://prayer-times"))
        }
        .configurationDisplayName(MomentProvider.text(.prayerWidgetLabelStrip))
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

private struct PrayerEntryView: View {
    @Environment(\.widgetFamily) private var family
    let entry: Moment

    var body: some View {
        PrayerWidgetView(
            look: entry.look,
            settings: entry.settings,
            now: entry.date,
            size: family == .systemSmall ? .small : family == .systemMedium ? .medium : .large
        )
    }
}

struct VerseWidget: Widget {
    /// The same file Android reads, copied in by the Xcode project.
    private static let verses: [DailyVerse] = Bundle.main.url(forResource: "daily_verses", withExtension: "json")
        .flatMap { try? Data(contentsOf: $0) }
        .map(DailyVerse.load) ?? []

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "verse", provider: MomentProvider()) { entry in
            let fajr = entry.settings?.times(on: entry.date)[.fajr]
            let verse = DailyVerse.pick(Self.verses, day: DailyRules.fajrDay(now: entry.date, fajrToday: fajr))
            VerseWidgetView(look: entry.look, verse: verse)
                .card(entry.look)
                .widgetURL(URL(string: verse.map { "rafeeq://verse/\($0.surah):\($0.from)" } ?? "rafeeq://page"))
        }
        .configurationDisplayName(MomentProvider.text(.verseWidgetLabel))
        .description(MomentProvider.text(.verseWidgetDesc))
        .supportedFamilies([.systemMedium, .systemLarge])
    }
}

struct HifzWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "hifz", provider: MomentProvider()) { entry in
            HifzEntryView(entry: entry).card(entry.look).widgetURL(URL(string: "rafeeq://hifz"))
        }
        .configurationDisplayName(MomentProvider.text(.hifzWidgetLabel))
        .description(MomentProvider.text(.hifzWidgetDesc))
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

private struct HifzEntryView: View {
    @Environment(\.widgetFamily) private var family
    let entry: Moment

    var body: some View {
        HifzWidgetView(
            look: entry.look, snapshot: entry.store.hifz, today: Day(entry.date), wide: family == .systemMedium
        )
    }
}

struct AzkarWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "azkar", provider: MomentProvider()) { entry in
            let azkar = DailyRules.azkar(now: entry.date, settings: entry.settings)
            AzkarWidgetView(look: entry.look, azkar: azkar, use24Hour: entry.settings?.use24Hour ?? false)
                .card(entry.look)
                .widgetURL(URL(string: "rafeeq://azkar/\(azkar.morning ? "morning" : "evening")"))
        }
        .configurationDisplayName(MomentProvider.text(.azkarWidgetLabel))
        .description(MomentProvider.text(.azkarWidgetDesc))
        .supportedFamilies([.systemSmall])
    }
}
