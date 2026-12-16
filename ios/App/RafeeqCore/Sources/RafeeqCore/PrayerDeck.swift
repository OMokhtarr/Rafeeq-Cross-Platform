import Foundation

/// The prayer widget's times at one moment. A port of PrayerDeck in
/// PrayerDeckService.kt.
public struct PrayerDeck: Equatable, Sendable {
    public struct Card: Equatable, Sendable {
        public let name: PrayerName
        /// The time shown: today's until its iqama window ends, then tomorrow's.
        public let at: Date
        /// What the timer counts down to.
        public let countdownTo: Date
        /// The prayer has come in, and the timer runs to the end of the
        /// usual wait for the iqama.
        public let toIqama: Bool
    }

    public let cards: [Card]
    /// The card to show first: the prayer now in, or the next time.
    public let current: Card?
    /// A Sunnah fast today or tomorrow.
    public let fast: (occasion: FastingOccasion, today: Bool)?

    public static func == (a: PrayerDeck, b: PrayerDeck) -> Bool {
        a.cards == b.cards && a.current == b.current
            && a.fast?.occasion == b.fast?.occasion && a.fast?.today == b.fast?.today
    }

    /// How long after its time a prayer still counts as the current one.
    static func iqamaWindow(_ name: PrayerName) -> TimeInterval {
        switch name {
        case .maghrib: return 10 * 60
        case .fajr: return 25 * 60
        case .dhuhr, .asr, .isha: return 20 * 60
        default: return 0
        }
    }

    /// Today's and tomorrow's times as a reader means them. The engine gives
    /// the night after each day's Maghrib; "today's" midnight and last third
    /// are the ones in the night that began yesterday.
    static func dayPair(_ settings: PrayerSettings, now: Date, calendar: Calendar) -> (DayTimes, DayTimes) {
        func on(_ offset: Int) -> DayTimes {
            settings.times(on: calendar.date(byAdding: .day, value: offset, to: now) ?? now, calendar: calendar)
        }
        func shift(_ day: DayTimes, nightFrom previous: DayTimes) -> DayTimes {
            var day = day
            for name in [PrayerName.midnight, .lastThird] { day[name] = previous[name] }
            return day
        }
        let today = on(0)
        return (shift(today, nightFrom: on(-1)), shift(on(1), nightFrom: today))
    }

    public init(_ settings: PrayerSettings, now: Date, calendar: Calendar = .local) {
        let (today, tomorrow) = Self.dayPair(settings, now: now, calendar: calendar)

        cards = settings.visible.compactMap { name in
            let window = Self.iqamaWindow(name)
            if let at = today[name] {
                let since = now.timeIntervalSince(at)
                if since >= 0, since < window {
                    return Card(name: name, at: at, countdownTo: at.addingTimeInterval(window), toIqama: true)
                }
                if since < 0 { return Card(name: name, at: at, countdownTo: at, toIqama: false) }
            }
            return tomorrow[name].map { Card(name: name, at: $0, countdownTo: $0, toIqama: false) }
        }
        current = cards.first(where: \.toIqama) ?? cards.min { $0.countdownTo < $1.countdownTo }

        let day = Day(now, calendar: calendar)
        if cards.isEmpty {
            fast = nil
        } else if today[.maghrib].map({ now < $0 }) ?? true, let occasion = FastingCalendar.reminder(for: day) {
            fast = (occasion, true)
        } else {
            fast = FastingCalendar.reminder(for: day.adding(1)).map { ($0, false) }
        }
    }
}
