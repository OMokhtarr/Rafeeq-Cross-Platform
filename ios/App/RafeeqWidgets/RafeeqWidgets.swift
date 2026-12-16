import RafeeqCore
import RafeeqWidgetUI
import SwiftUI
import WidgetKit

@main
struct RafeeqWidgets: WidgetBundle {
    var body: some Widget {
        PrayerWidget()
        VerseWidget()
        HifzWidget()
        TrackerWidget()
        AzkarWidget()
        if #available(iOS 26, *) { SnoozedAlarmActivity() }
    }
}

/// One moment of a widget's day. What to draw is worked out from the time
/// and the stored data, so every widget shares this entry and its timeline.
struct Moment: TimelineEntry {
    let date: Date
    let settings: PrayerSettings?
    let look: Look
    let store: WidgetStore
}

/// Two days of entries, one at each moment anything can change. iOS asks
/// again when they run out, so the widgets stay right with the app closed.
/// The app also reloads them when it sends new data.
struct MomentProvider: TimelineProvider {
    /// The phone's language: the system picks it from Info.plist's list.
    private static let arabic = Bundle.main.preferredLocalizations.first?.hasPrefix("ar") ?? false

    static func text(_ text: WidgetText) -> String { text.text(arabic: arabic) }

    private func moment(_ date: Date, _ store: WidgetStore, _ settings: PrayerSettings?) -> Moment {
        Moment(date: date, settings: settings, look: Look(night: store.night, arabic: Self.arabic), store: store)
    }

    private func now() -> Moment {
        let store = WidgetStore()
        return moment(Date(), store, store.prayer)
    }

    func placeholder(in context: Context) -> Moment { now() }

    func getSnapshot(in context: Context, completion: @escaping (Moment) -> Void) { completion(now()) }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Moment>) -> Void) {
        let first = now()
        let later = DailyRules.boundaries(from: first.date, days: 2, settings: first.settings)
            .map { moment($0, first.store, first.settings) }
        completion(Timeline(entries: [first] + later, policy: .atEnd))
    }
}

extension View {
    /// The card behind a widget. iOS 17 draws it and sets the margins
    /// itself; earlier versions need both from us.
    @ViewBuilder
    func card(_ look: Look) -> some View {
        if #available(iOS 17, *) {
            containerBackground(look.background, for: .widget)
        } else {
            padding(16)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(look.background)
        }
    }
}
