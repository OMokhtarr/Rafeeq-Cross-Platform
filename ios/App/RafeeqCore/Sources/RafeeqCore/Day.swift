import Foundation

/// A calendar day with no time or zone, counted in days from 1970-01-01.
public struct Day: Hashable, Comparable, Sendable {
    public let epoch: Int

    public init(epoch: Int) { self.epoch = epoch }

    /// The day [date] falls on in the calendar's zone.
    public init(_ date: Date, calendar: Calendar = .local) {
        let seconds = date.timeIntervalSince1970 + Double(calendar.timeZone.secondsFromGMT(for: date))
        epoch = Int((seconds / 86_400).rounded(.down))
    }

    /// Reads `yyyy-MM-dd`.
    public init?(key: String) {
        let parts = key.split(separator: "-", omittingEmptySubsequences: false)
        guard parts.count == 3, parts[0].count == 4, parts[1].count == 2, parts[2].count == 2,
              let y = Int(parts[0]), let m = Int(parts[1]), let d = Int(parts[2]) else { return nil }
        let made = Calendar.utc.date(from: DateComponents(year: y, month: m, day: d))
        guard let made else { return nil }
        epoch = Int((made.timeIntervalSince1970 / 86_400).rounded(.down))
        // 2026-02-31 would otherwise roll over into March.
        guard self.key == key else { return nil }
    }

    public var key: String {
        let c = Calendar.utc.dateComponents([.year, .month, .day], from: noonUTC)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    /// 1 is Sunday, as in `Calendar`. 1970-01-01 was a Thursday.
    public var weekday: Int { ((epoch + 4) % 7 + 7) % 7 + 1 }

    public func adding(_ days: Int) -> Day { Day(epoch: epoch + days) }

    var noonUTC: Date { Date(timeIntervalSince1970: Double(epoch) * 86_400 + 43_200) }

    public static func < (a: Day, b: Day) -> Bool { a.epoch < b.epoch }
}

public extension Calendar {
    /// Gregorian in the phone's zone. Never `Calendar.current`, which is
    /// the Islamic or Persian calendar on phones set to one.
    static var local: Calendar { gregorian(in: .current) }

    static func gregorian(in zone: TimeZone) -> Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        return calendar
    }

    internal static let utc = gregorian(in: TimeZone(secondsFromGMT: 0)!)
}
