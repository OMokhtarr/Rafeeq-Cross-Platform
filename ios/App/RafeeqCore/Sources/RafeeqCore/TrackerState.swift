import Foundation

/// The prayers ticked on one day when the app last ran.
public struct TrackerSnapshot: Equatable, Sendable {
    public let day: Day
    public let done: Set<String>

    public init?(json: String) {
        guard let o = jsonObject(json), let key = o["day"] as? String, let day = Day(key: key) else { return nil }
        self.day = day
        done = Set(o["done"] as? [String] ?? [])
    }
}

/// A tick made on the widget. It records the state it set, never a toggle,
/// so applying it twice is harmless.
public struct TrackerChange: Equatable, Sendable {
    public let day: Day
    public let item: PrayerName
    public let done: Bool

    public init(day: Day, item: PrayerName, done: Bool) {
        self.day = day
        self.item = item
        self.done = done
    }
}

public enum TrackerRules {
    public static func done(on day: Day, snapshot: TrackerSnapshot?, changes: [TrackerChange]) -> Set<PrayerName> {
        var done = Set(snapshot?.day == day ? snapshot!.done.compactMap(PrayerName.init) : [])
        for change in changes where change.day == day {
            if change.done { done.insert(change.item) } else { done.remove(change.item) }
        }
        return done
    }

    /// Whether a prayer can be ticked: not before its time, except between
    /// midnight and Fajr, when the day being tracked is yesterday. A missing
    /// time never locks.
    public static func isOpen(at: Date?, now: Date, previousDay: Bool) -> Bool {
        previousDay || at.map { now >= $0 } ?? true
    }
}
