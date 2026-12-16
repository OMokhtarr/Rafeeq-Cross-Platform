import Foundation

/// One ring: every alarm due in the same minute, as one.
public struct AlarmRing: Equatable, Sendable {
    public let at: Date
    public let alarmIds: [String]
    /// What it is for, e.g. "Fajr − 1:30 · Suhoor".
    public let title: String
}

/// When prayer alarms ring and the words they ring with: PrayerAlarmMath.kt
/// and AlarmText.kt. Pure, with the prayer times passed in.
public enum AlarmRules {
    /// Far enough that a Ramadan-only alarm always reaches the next Ramadan.
    static let horizonDays = 400

    public typealias TimesOn = (Day) -> DayTimes

    private static let ummAlQura: Calendar = {
        var calendar = Calendar(identifier: .islamicUmmAlQura)
        calendar.timeZone = TimeZone(secondsFromGMT: 0)!
        return calendar
    }()

    static func isRamadan(_ day: Day, shiftDays: Int) -> Bool {
        ummAlQura.component(.month, from: day.adding(-shiftDays).noonUTC) == 9
    }

    static func isoWeekday(_ day: Day) -> Int { (day.weekday + 5) % 7 + 1 }

    static func applies(_ alarm: PrayerAlarm, on day: Day, shiftDays: Int) -> Bool {
        alarm.enabled && alarm.days.contains(isoWeekday(day))
            && (!alarm.ramadanOnly || isRamadan(day, shiftDays: shiftDays))
    }

    /// The next ring of [alarm] strictly after [now], and the prayer it is
    /// measured from. The walk starts yesterday, whose "Isha +3:00" can
    /// still be due after midnight. A day without that prayer time
    /// (midnight sun) is skipped, never invented.
    static func next(
        _ alarm: PrayerAlarm, after now: Date, shiftDays: Int, calendar: Calendar = .local, times: TimesOn
    ) -> (ring: Date, prayer: Date)? {
        let start = Day(now, calendar: calendar).adding(-1)
        for i in 0...horizonDays {
            let day = start.adding(i)
            guard applies(alarm, on: day, shiftDays: shiftDays), let prayer = times(day)[alarm.prayer] else { continue }
            let ring = prayer.addingTimeInterval(Double(alarm.offsetMinutes) * 60)
            if ring > now { return (ring, prayer) }
        }
        return nil
    }

    /// The next [limit] rings, soonest first. iOS runs no code of ours when
    /// one is due, so they are booked ahead (AlarmBooker).
    static func upcoming(
        _ alarms: [PrayerAlarm], after now: Date, limit: Int, shiftDays: Int, arabic: Bool,
        calendar: Calendar = .local, times: @escaping TimesOn
    ) -> [AlarmRing] {
        var cache: [Day: DayTimes] = [:]
        let cached: TimesOn = { day in
            if let known = cache[day] { return known }
            let fresh = times(day)
            cache[day] = fresh
            return fresh
        }
        // Each alarm walked on its own, so a daily one filling the list
        // cannot hide a rarer one that rings sooner than its last ring.
        let due = alarms.flatMap { alarm -> [(ring: Date, prayer: Date, alarm: PrayerAlarm)] in
            var found: [(ring: Date, prayer: Date, alarm: PrayerAlarm)] = []
            var after = now
            while found.count < limit,
                  let n = next(alarm, after: after, shiftDays: shiftDays, calendar: calendar, times: cached) {
                found.append((n.ring, n.prayer, alarm))
                after = n.ring
            }
            return found
        }
        return Dictionary(grouping: due) { Int($0.ring.timeIntervalSince1970 / 60) }
            .values
            .map { group in
                let together = group.sorted { ($0.ring, $0.alarm.id) < ($1.ring, $1.alarm.id) }
                return AlarmRing(
                    at: together[0].ring,
                    alarmIds: together.map(\.alarm.id),
                    title: together
                        .map { line($0.alarm, prayer: $0.prayer, arabic: arabic, calendar: calendar) }
                        .joined(separator: arabic ? "، " : ", ")
                )
            }
            .sorted { $0.at < $1.at }
            .prefix(limit)
            .map { $0 }
    }

    // MARK: With the stored settings

    private static func timesOn(_ settings: PrayerSettings) -> TimesOn {
        { day in
            // Noon, so no clock change can move it to a neighbouring day.
            let c = Calendar.utc.dateComponents([.year, .month, .day], from: day.noonUTC)
            let noon = DateComponents(year: c.year, month: c.month, day: c.day, hour: 12)
            return Calendar.local.date(from: noon).map { settings.times(on: $0) } ?? [:]
        }
    }

    public static func nextRing(
        _ alarm: PrayerAlarm, after now: Date, alarms: AlarmSettings, prayers: PrayerSettings?
    ) -> Date? {
        guard let prayers else { return nil }
        return next(alarm, after: now, shiftDays: alarms.ramadanShiftDays, times: timesOn(prayers))?.ring
    }

    public static func upcoming(after now: Date, limit: Int, store: AlarmStore, prayers: PrayerSettings?) -> [AlarmRing] {
        guard let prayers else { return [] }
        return upcoming(
            store.alarms, after: now, limit: limit, shiftDays: store.settings.ramadanShiftDays,
            arabic: store.arabic, times: timesOn(prayers)
        )
    }

    // MARK: Words

    /// |minutes| as h:mm, e.g. -90 → "1:30".
    static func offset(_ minutes: Int) -> String { String(format: "%d:%02d", abs(minutes) / 60, abs(minutes) % 60) }

    /// The prayer, the signed offset when there is one, then the label.
    /// Arabic separates with "،": beside Arabic digits "·" reads as a zero.
    static func line(prayerName: String, offsetMinutes: Int, label: String, arabic: Bool) -> String {
        var line = prayerName
        if offsetMinutes != 0 {
            let size = offset(offsetMinutes)
            line += " \(offsetMinutes < 0 ? "−" : "+") \(arabic ? size.arabicIndic : size)"
        }
        return label.isEmpty ? line : line + (arabic ? "، " : " · ") + label
    }

    static func line(_ alarm: PrayerAlarm, prayer: Date, arabic: Bool, calendar: Calendar = .local) -> String {
        let name: WidgetText
        switch alarm.prayer {
        case .fajr: name = .prayerWidgetNameFajr
        // Judged by the prayer's own day, so an alarm after it agrees.
        case .dhuhr: name = Day(prayer, calendar: calendar).weekday == 6 ? .prayerWidgetNameJumuah : .prayerWidgetNameDhuhr
        case .asr: name = .prayerWidgetNameAsr
        case .maghrib: name = .prayerWidgetNameMaghrib
        default: name = .prayerWidgetNameIsha
        }
        return line(
            prayerName: name.text(arabic: arabic), offsetMinutes: alarm.offsetMinutes, label: alarm.label, arabic: arabic
        )
    }
}
