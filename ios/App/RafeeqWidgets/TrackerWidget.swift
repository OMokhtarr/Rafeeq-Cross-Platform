import AppIntents
import RafeeqCore
import RafeeqWidgetUI
import SwiftUI
import WidgetKit

struct TrackerWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "tracker", provider: MomentProvider()) { entry in
            TrackerWidgetView(
                look: entry.look, settings: entry.settings, store: entry.store, now: entry.date
            ) { cell, view in
                // Buttons in widgets came with iOS 17. Before it, and on a
                // prayer whose time has not come, a tap opens the tracker.
                if #available(iOS 17, *), cell.tappable {
                    Button(intent: TickPrayer(day: cell.day.key, prayer: cell.item.rawValue)) { view }
                        .buttonStyle(.plain)
                } else {
                    view
                }
            }
            .card(entry.look)
            .widgetURL(URL(string: "rafeeq://tracker"))
        }
        .configurationDisplayName(MomentProvider.text(.trackerWidgetLabel))
        .description(MomentProvider.text(.trackerWidgetDesc))
        .supportedFamilies([.systemMedium])
    }
}

/// Flips one prayer on the day the widget showed, not on the day it is when
/// tapped. The app takes the tick into the tracker when it next opens
/// (widget-bridge.ts); iOS redraws the widget by itself.
@available(iOS 17, *)
struct TickPrayer: AppIntent {
    static let title: LocalizedStringResource = "Tick a prayer"
    static let isDiscoverable = false

    @Parameter(title: "Day") var day: String
    @Parameter(title: "Prayer") var prayer: String

    init() {}

    init(day: String, prayer: String) {
        self.day = day
        self.prayer = prayer
    }

    func perform() async throws -> some IntentResult {
        if let day = Day(key: day), let item = PrayerName(rawValue: prayer), PrayerName.prayers.contains(item) {
            WidgetStore().tick(day: day, item: item)
        }
        return .result()
    }
}
