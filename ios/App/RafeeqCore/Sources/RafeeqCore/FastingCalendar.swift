import Foundation

/// The Sunnah fasts. Raw values are the web code's keys.
public enum FastingOccasion: String, Sendable {
    case ramadan, arafah, ashura, tasua, shawwal, whiteDays, monday, thursday
}

/// A port of FastingCalendar.kt, checked against the same
/// fasting-occasions.json that holds Android and the web code together.
public enum FastingCalendar {
    private static let ummAlQura: Calendar = {
        var calendar = Calendar(identifier: .islamicUmmAlQura)
        calendar.timeZone = TimeZone(secondsFromGMT: 0)!
        return calendar
    }()

    private static func hijri(_ day: Day) -> (month: Int, day: Int) {
        let c = ummAlQura.dateComponents([.month, .day], from: day.noonUTC)
        return (c.month ?? 0, c.day ?? 0)
    }

    private static func ordinary(_ day: Day, _ hijriDay: Int) -> FastingOccasion? {
        if (13...15).contains(hijriDay) { return .whiteDays }
        switch day.weekday {
        case 2: return .monday
        case 5: return .thursday
        default: return nil
        }
    }

    public static func occasion(on day: Day) -> FastingOccasion? {
        switch hijri(day) {
        case (10, 1), (12, 10...13): return nil // Eid and the days of Tashriq
        case (9, _): return .ramadan
        case (12, 9): return .arafah
        case (1, 10): return .ashura
        case (1, 9): return .tasua
        case (10, _): return .shawwal
        case (_, let d): return ordinary(day, d)
        }
    }

    /// What to announce for [day]: Ramadan never, and Shawwal's six only on
    /// the 2nd, the first day they can start.
    public static func reminder(for day: Day) -> FastingOccasion? {
        switch occasion(on: day) {
        case .ramadan: return nil
        case .shawwal:
            let d = hijri(day).day
            return d == 2 ? .shawwal : ordinary(day, d)
        case let other: return other
        }
    }
}
