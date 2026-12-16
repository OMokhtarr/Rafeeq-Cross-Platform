import Foundation

/// What the app and its widgets hand each other, in the App Group they
/// share. The app writes the snapshots; the widgets write only ticks.
public final class WidgetStore {
    public static let appGroup = "group.com.rafeeq.quranquiz"

    private enum Key {
        static let prayer = "prayer_settings"
        static let hifz = "hifz_snapshot"
        static let tracker = "tracker_snapshot"
        static let night = "app_night"
        static let change = "tracker_change_"
    }

    private let defaults: UserDefaults

    public init(defaults: UserDefaults? = UserDefaults(suiteName: WidgetStore.appGroup)) {
        self.defaults = defaults ?? .standard
    }

    public var prayer: PrayerSettings? { defaults.string(forKey: Key.prayer).flatMap(PrayerSettings.init) }
    public var hifz: HifzSnapshot? { defaults.string(forKey: Key.hifz).flatMap(HifzSnapshot.init) }
    public var tracker: TrackerSnapshot? { defaults.string(forKey: Key.tracker).flatMap(TrackerSnapshot.init) }

    /// The app's own theme, not the phone's. Dark until told, like the app.
    public var night: Bool {
        get { defaults.object(forKey: Key.night) as? Bool ?? true }
        set { defaults.set(newValue, forKey: Key.night) }
    }

    /// Each saves only what parses, and says whether anything changed, so
    /// the widgets are redrawn no more often than they need to be. Settings
    /// with no location are stored too: that is how losing one is told.
    public func savePrayer(json: String) -> Bool { jsonObject(json) != nil && save(json, Key.prayer) }
    public func saveHifz(json: String) -> Bool { HifzSnapshot(json: json) != nil && save(json, Key.hifz) }
    public func saveTracker(json: String) -> Bool { TrackerSnapshot(json: json) != nil && save(json, Key.tracker) }

    private func save(_ json: String, _ key: String) -> Bool {
        guard defaults.string(forKey: key) != json else { return false }
        defaults.set(json, forKey: key)
        return true
    }

    // MARK: Ticks

    /// The app and the widget are separate processes, so ticks are not kept
    /// in one list both would rewrite: each has its own key, and the app
    /// removes exactly the ones it read.
    public func addChange(_ change: TrackerChange, at now: Date = Date()) {
        let order = String(format: "%015.0f", now.timeIntervalSince1970 * 1000)
        defaults.set(
            [change.day.key, change.item.rawValue, change.done ? "1" : "0"],
            forKey: "\(Key.change)\(order)_\(UUID().uuidString)"
        )
    }

    private var storedChanges: [(key: String, change: TrackerChange?)] {
        defaults.dictionaryRepresentation()
            .filter { $0.key.hasPrefix(Key.change) }
            .sorted { $0.key < $1.key }
            .map { key, value in
                guard let parts = value as? [String], parts.count == 3,
                      let day = Day(key: parts[0]), let item = PrayerName(rawValue: parts[1]) else { return (key, nil) }
                return (key, TrackerChange(day: day, item: item, done: parts[2] == "1"))
            }
    }

    public var changes: [TrackerChange] { storedChanges.compactMap(\.change) }

    /// Hands the app every waiting tick, oldest first, and forgets them.
    public func takeChanges() -> [TrackerChange] {
        let stored = storedChanges
        stored.forEach { defaults.removeObject(forKey: $0.key) }
        return stored.compactMap(\.change)
    }

    /// Flips [item] on [day] as the widget shows it.
    public func tick(day: Day, item: PrayerName) {
        let done = TrackerRules.done(on: day, snapshot: tracker, changes: changes)
        addChange(TrackerChange(day: day, item: item, done: !done.contains(item)))
    }
}
