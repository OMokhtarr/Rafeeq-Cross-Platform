import Foundation

/// When the widgets' content changes, and what day it is for them.
/// Ports of DailyWidgets.kt and AzkarWidget.kt.
public enum DailyRules {
    /// The day the tracker, the azkar and the verse belong to: the calendar
    /// day, except that midnight to Fajr still belongs to the day before.
    public static func fajrDay(now: Date, fajrToday: Date?, calendar: Calendar = .local) -> Day {
        let day = Day(now, calendar: calendar)
        guard let fajrToday, now < fajrToday else { return day }
        return day.adding(-1)
    }

    /// Every moment in the next [days] days at which some widget changes:
    /// midnight, each time, and the end of each iqama window. A widget's
    /// timeline has an entry at each, so it stays right with the app closed.
    public static func boundaries(
        from now: Date, days: Int, settings: PrayerSettings?, calendar: Calendar = .local
    ) -> [Date] {
        var moments = Set<Date>()
        let start = calendar.startOfDay(for: now)
        for offset in -1...days {
            guard let day = calendar.date(byAdding: .day, value: offset, to: start) else { continue }
            moments.insert(day)
            for (name, at) in settings?.times(on: day, calendar: calendar) ?? [:] {
                moments.insert(at)
                moments.insert(at.addingTimeInterval(PrayerDeck.iqamaWindow(name)))
            }
        }
        let end = calendar.date(byAdding: .day, value: days, to: now) ?? now
        return moments.filter { $0 > now && $0 <= end }.sorted()
    }

    public struct Azkar: Equatable, Sendable {
        public let morning: Bool
        /// When this set's time ends; nil without a location.
        public let until: Date?
    }

    /// Morning runs from Fajr to Asr, evening from Asr to the next Fajr.
    /// Without times, 4:00 and 15:00 stand in, as for the reminders.
    public static func azkar(now: Date, settings: PrayerSettings?, calendar: Calendar = .local) -> Azkar {
        let today = settings?.times(on: now, calendar: calendar) ?? [:]
        guard let fajr = today[.fajr], let asr = today[.asr] else {
            return Azkar(morning: (4..<15).contains(calendar.component(.hour, from: now)), until: nil)
        }
        if now < fajr { return Azkar(morning: false, until: fajr) }
        if now < asr { return Azkar(morning: true, until: asr) }
        let tomorrow = calendar.date(byAdding: .day, value: 1, to: now) ?? now
        return Azkar(morning: false, until: settings?.times(on: tomorrow, calendar: calendar)[.fajr])
    }
}
