import Foundation

/// One ringing alarm tied to a prayer, e.g. "Fajr − 1:30, Suhoor, Ramadan
/// only". The same fields and limits as PrayerAlarmConfig.kt.
public struct PrayerAlarm: Equatable, Sendable {
    public static let maxOffset = 180
    public static let maxLabel = 40

    public let id: String
    public let prayer: PrayerName
    /// Negative before the prayer, positive after it.
    public let offsetMinutes: Int
    public let label: String
    public let enabled: Bool
    /// ISO weekdays (Monday is 1) of the prayer's day, not the ring's: an
    /// "Isha +3:00" ringing after midnight still belongs to that Isha's day.
    public let days: Set<Int>
    public let ramadanOnly: Bool

    public init(
        id: String, prayer: PrayerName, offsetMinutes: Int = 0, label: String = "",
        enabled: Bool = true, days: Set<Int> = [], ramadanOnly: Bool = false
    ) {
        self.id = id
        self.prayer = prayer
        self.offsetMinutes = min(max(offsetMinutes, -Self.maxOffset), Self.maxOffset)
        self.label = String(label.trimmingCharacters(in: .whitespacesAndNewlines).prefix(Self.maxLabel))
        self.enabled = enabled
        // No days would never ring, which reads as broken rather than as a
        // choice; switching the alarm off is how to silence it.
        let real = days.filter { (1...7).contains($0) }
        self.days = real.isEmpty ? Set(1...7) : real
        self.ramadanOnly = ramadanOnly
    }

    /// As the web code sends it. Nil for anything that is not a usable alarm.
    public init?(object o: [String: Any]) {
        guard let id = o["id"] as? String, !id.isEmpty,
              let prayer = (o["prayer"] as? String).flatMap(PrayerName.init), PrayerName.prayers.contains(prayer)
        else { return nil }
        self.init(
            id: id, prayer: prayer,
            offsetMinutes: (o["offsetMinutes"] as? NSNumber)?.intValue ?? 0,
            label: o["label"] as? String ?? "",
            enabled: o["enabled"] as? Bool ?? true,
            days: Set((o["days"] as? [NSNumber] ?? []).map(\.intValue)),
            ramadanOnly: o["ramadanOnly"] as? Bool ?? false
        )
    }

    public var object: [String: Any] {
        [
            "id": id, "prayer": prayer.rawValue, "offsetMinutes": offsetMinutes, "label": label,
            "enabled": enabled, "days": days.sorted(), "ramadanOnly": ramadanOnly,
        ]
    }
}

/// Settings shared by every alarm. No vibration choice: iOS decides that.
public struct AlarmSettings: Equatable, Sendable {
    public static let snoozeChoices = [5, 10, 15]

    /// A file in Library/Sounds; nil plays the default.
    public var soundFile: String?
    public var soundName: String?
    public var snoozeMinutes: Int
    /// +1: Ramadan starts a day later than the Umm al-Qura calendar says.
    public var ramadanShiftDays: Int

    public init(object o: [String: Any] = [:]) {
        soundFile = o["soundUri"] as? String
        soundName = o["soundName"] as? String
        let snooze = (o["snoozeMinutes"] as? NSNumber)?.intValue ?? 10
        snoozeMinutes = Self.snoozeChoices.contains(snooze) ? snooze : 10
        ramadanShiftDays = min(max((o["ramadanShiftDays"] as? NSNumber)?.intValue ?? 0, -1), 1)
    }

    /// As the web code reads it.
    public var object: [String: Any] {
        [
            "soundUri": soundFile as Any? ?? NSNull(), "soundName": soundName as Any? ?? NSNull(),
            "snoozeMinutes": snoozeMinutes, "ramadanShiftDays": ramadanShiftDays,
        ]
    }
}

/// The alarms, their settings and the app's language, beside the prayer
/// settings the rings are worked out from.
public final class AlarmStore {
    private enum Key {
        static let alarms = "prayer_alarms"
        static let settings = "alarm_settings"
        static let language = "app_lang"
    }

    private let defaults: UserDefaults

    public init(defaults: UserDefaults? = UserDefaults(suiteName: WidgetStore.appGroup)) {
        self.defaults = defaults ?? .standard
    }

    public private(set) var alarms: [PrayerAlarm] {
        get { (defaults.array(forKey: Key.alarms) as? [[String: Any]] ?? []).compactMap(PrayerAlarm.init(object:)) }
        set { defaults.set(newValue.map(\.object), forKey: Key.alarms) }
    }

    /// Adds [alarm], or replaces the one with its id in place.
    public func save(_ alarm: PrayerAlarm) {
        var list = alarms
        if let i = list.firstIndex(where: { $0.id == alarm.id }) { list[i] = alarm } else { list.append(alarm) }
        alarms = list
    }

    public func delete(id: String) { alarms = alarms.filter { $0.id != id } }

    public var settings: AlarmSettings {
        get { AlarmSettings(object: defaults.dictionary(forKey: Key.settings) ?? [:]) }
        // Property lists hold no null: an unset sound is left out.
        set { defaults.set(newValue.object.filter { !($0.value is NSNull) }, forKey: Key.settings) }
    }

    /// The app's language, which the alarms ring in. Arabic until told, like the app.
    public var arabic: Bool {
        get { defaults.string(forKey: Key.language) != "en" }
        set { defaults.set(newValue ? "ar" : "en", forKey: Key.language) }
    }
}
