// In both the app, which books the alarms, and the widgets, which show a
// snoozed one counting down. iOS matches the two by these types.
import AlarmKit
import AppIntents
import Foundation

@available(iOS 26, *)
struct PrayerAlarmInfo: AlarmMetadata {
    /// The Stop button's word, in the app's language.
    let stop: String
}

/// The Stop button beside a snoozed alarm's countdown.
@available(iOS 26, *)
struct StopSnoozedAlarm: LiveActivityIntent {
    static let title: LocalizedStringResource = "Stop a snoozed alarm"
    static let isDiscoverable = false

    @Parameter(title: "Alarm") var alarm: String

    init() {}

    init(alarm: UUID) { self.alarm = alarm.uuidString }

    func perform() async throws -> some IntentResult {
        if let id = UUID(uuidString: alarm) { try AlarmManager.shared.cancel(id: id) }
        return .result()
    }
}
