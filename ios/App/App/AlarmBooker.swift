import AlarmKit
import AppIntents
import CryptoKit
import RafeeqCore
import SwiftUI
import UserNotifications

/// Books the coming prayer alarms with iOS, which rings them with the app
/// closed. Prayer times move every day and nothing of ours runs at ring
/// time, so the next rings are booked ahead, and topped up whenever the app
/// opens, an alarm or the prayer settings change, or an alarm is stopped.
///
/// From iOS 26 they are real alarms (AlarmKit): they ring until stopped, in
/// silent mode and Focus too. Before it, and where the user refused alarms
/// but allows notifications, each is a notification with a 30-second sound.
actor AlarmBooker {
    static let shared = AlarmBooker()

    /// Weeks ahead for most people. AlarmKit has a limit it does not name;
    /// the soonest are booked first, so reaching it costs only the last ones.
    private static let alarmLimit = 40
    /// iOS keeps 64 notifications an app, and the reminders need most.
    private static let notificationLimit = 20

    private static let ringPrefix = "alarm-ring-"
    private static let snoozePrefix = "alarm-snooze-"
    private static let ownersKey = "alarm_owners"

    private let store = AlarmStore()
    private let widgets = WidgetStore()
    private var last: Task<Void, Never>?

    /// One booking at a time, so two quick changes cannot interleave.
    func rebook() async {
        let previous = last
        let task = Task {
            await previous?.value
            await book()
        }
        last = task
        await task.value
    }

    private func rings(_ limit: Int) -> [AlarmRing] {
        AlarmRules.upcoming(after: Date(), limit: limit, store: store, prayers: widgets.prayer)
    }

    private func book() async {
        if #available(iOS 26, *), AlarmManager.shared.authorizationState == .authorized {
            await bookNotifications([])
            await bookAlarms(rings(Self.alarmLimit))
        } else {
            await bookNotifications(rings(Self.notificationLimit))
        }
        AlarmSound.removeUnused(keeping: store.settings.soundFile)
    }

    private var enabledIds: Set<String> { Set(store.alarms.filter(\.enabled).map(\.id)) }

    // MARK: AlarmKit

    /// The same ring always gets the same id, so one already booked is left
    /// alone and one that changed in any way is replaced.
    @available(iOS 26, *)
    private func identifier(_ ring: AlarmRing, _ settings: AlarmSettings) -> UUID {
        let parts = [
            "\(Int(ring.at.timeIntervalSince1970))", ring.title, ring.alarmIds.joined(separator: ","),
            settings.soundFile ?? "", "\(settings.snoozeMinutes)", "\(store.arabic)",
        ]
        let hash = Array(SHA256.hash(data: Data(parts.joined(separator: "\n").utf8)))
        return hash.withUnsafeBytes { UUID(uuid: $0.load(as: uuid_t.self)) }
    }

    @available(iOS 26, *)
    private func bookAlarms(_ rings: [AlarmRing]) async {
        let manager = AlarmManager.shared
        guard let booked = try? manager.alarms else { return }
        let settings = store.settings
        let wanted = rings.map { (id: identifier($0, settings), ring: $0) }
        let wantedIds = Set(wanted.map(\.id))

        // One that is ringing or snoozed is no longer among the coming
        // rings. It is dropped only once its alarm is off or deleted.
        let owners = UserDefaults.standard.dictionary(forKey: Self.ownersKey) as? [String: [String]] ?? [:]
        let enabled = enabledIds
        var kept = wantedIds
        for alarm in booked where !wantedIds.contains(alarm.id) {
            let wantedStill = !enabled.isDisjoint(with: owners[alarm.id.uuidString] ?? [])
            if alarm.state != .scheduled, wantedStill {
                kept.insert(alarm.id)
            } else {
                try? manager.cancel(id: alarm.id)
            }
        }
        var newOwners = owners.filter { UUID(uuidString: $0.key).map(kept.contains) ?? false }
        for (id, ring) in wanted { newOwners[id.uuidString] = ring.alarmIds }
        UserDefaults.standard.set(newOwners, forKey: Self.ownersKey)

        let bookedIds = Set(booked.map(\.id))
        for (id, ring) in wanted where !bookedIds.contains(id) {
            do {
                _ = try await manager.schedule(id: id, configuration: configuration(ring, id, settings))
            } catch AlarmManager.AlarmError.maximumLimitReached {
                return
            } catch {
                NSLog("Rafeeq: an alarm could not be booked: \(error)")
            }
        }
    }

    @available(iOS 26, *)
    private func configuration(
        _ ring: AlarmRing, _ id: UUID, _ settings: AlarmSettings
    ) -> AlarmManager.AlarmConfiguration<PrayerAlarmInfo> {
        let arabic = store.arabic
        let stop = WidgetText.alarmStop.text(arabic: arabic)
        let title = LocalizedStringResource(stringLiteral: ring.title)
        let snoozeButton = AlarmButton(
            text: LocalizedStringResource(stringLiteral: WidgetText.alarmSnooze.text(arabic: arabic)),
            textColor: .black, systemImageName: "zzz"
        )
        let alert: AlarmPresentation.Alert
        if #available(iOS 26.1, *) {
            alert = AlarmPresentation.Alert(
                title: title, secondaryButton: snoozeButton, secondaryButtonBehavior: .countdown
            )
        } else {
            alert = AlarmPresentation.Alert(
                title: title,
                stopButton: AlarmButton(
                    text: LocalizedStringResource(stringLiteral: stop), textColor: .white, systemImageName: "stop.fill"
                ),
                secondaryButton: snoozeButton, secondaryButtonBehavior: .countdown
            )
        }
        return AlarmManager.AlarmConfiguration(
            countdownDuration: Alarm.CountdownDuration(preAlert: nil, postAlert: Double(settings.snoozeMinutes) * 60),
            schedule: .fixed(ring.at),
            attributes: AlarmAttributes(
                presentation: AlarmPresentation(
                    alert: alert, countdown: AlarmPresentation.Countdown(title: title, pauseButton: nil)
                ),
                metadata: PrayerAlarmInfo(stop: stop),
                tintColor: Color(red: 0xD4 / 255, green: 0xB4 / 255, blue: 0x8C / 255)
            ),
            stopIntent: PrayerAlarmStopped(alarm: id),
            sound: AlarmSound.exists(settings.soundFile).map { .named($0) } ?? .default
        )
    }

    // MARK: Notifications

    private func bookNotifications(_ rings: [AlarmRing]) async {
        let center = UNUserNotificationCenter.current()
        let pending = await center.pendingNotificationRequests()
        let enabled = enabledIds
        let old = pending.filter { request in
            if request.identifier.hasPrefix(Self.ringPrefix) { return true }
            // A snoozed one stays while its alarm does.
            let owners = request.content.userInfo["alarmIds"] as? [String] ?? []
            return request.identifier.hasPrefix(Self.snoozePrefix) && enabled.isDisjoint(with: owners)
        }
        center.removePendingNotificationRequests(withIdentifiers: old.map(\.identifier))
        guard !rings.isEmpty else { return }

        let arabic = store.arabic
        AlarmNotifications.shared.registerButtons(arabic: arabic)
        let sound = AlarmSound.exists(store.settings.soundFile) ?? AlarmSound.bundled
        for ring in rings {
            let content = UNMutableNotificationContent()
            content.title = ring.title
            content.body = WidgetText.alarmRinging.text(arabic: arabic)
            content.sound = UNNotificationSound(named: UNNotificationSoundName(sound))
            content.interruptionLevel = .timeSensitive
            content.categoryIdentifier = AlarmNotifications.category
            content.userInfo = [
                "alarmIds": ring.alarmIds,
                // What @capacitor/local-notifications hands the web code on
                // a tap, the same as the reminders' (ios-reminders.ts).
                "cap_extra": ["url": "rafeeq://prayer-times"],
            ]
            var when = Calendar.local.dateComponents([.year, .month, .day, .hour, .minute, .second], from: ring.at)
            when.timeZone = .current
            try? await center.add(UNNotificationRequest(
                identifier: "\(Self.ringPrefix)\(Int(ring.at.timeIntervalSince1970))",
                content: content,
                trigger: UNCalendarNotificationTrigger(dateMatching: when, repeats: false)
            ))
        }
    }

    /// Rings a notification again after the snooze time.
    func snooze(_ content: UNNotificationContent) async {
        try? await UNUserNotificationCenter.current().add(UNNotificationRequest(
            identifier: Self.snoozePrefix + UUID().uuidString,
            content: content,
            trigger: UNTimeIntervalNotificationTrigger(
                timeInterval: Double(store.settings.snoozeMinutes) * 60, repeats: false
            )
        ))
    }

    // MARK: Permission

    /// What the Alarms sheet warns about (AlarmHealth in the web code).
    func health() async -> [String: Bool] {
        var alarms: Bool?
        if #available(iOS 26, *) { alarms = AlarmManager.shared.authorizationState == .authorized }
        let settings = await UNUserNotificationCenter.current().notificationSettings()
        return [
            "notifications": alarms == true || settings.authorizationStatus == .authorized,
            "exactAlarms": true,
            "fullScreen": alarms != false,
            "batteryUnrestricted": true,
            "aggressiveBattery": false,
            "shortRing": alarms == nil,
        ]
    }

    /// Asks iOS for alarms where it has them. False when refused, now or
    /// before, or on an iPhone without them.
    func requestAlarms() async -> Bool {
        guard #available(iOS 26, *) else { return false }
        guard (try? await AlarmManager.shared.requestAuthorization()) == .authorized else { return false }
        await rebook()
        return true
    }

    /// Alarms, or notifications in their place. True when either may ring.
    func requestPermission() async -> Bool {
        if await requestAlarms() { return true }
        let options: UNAuthorizationOptions = [.alert, .sound, .badge]
        return (try? await UNUserNotificationCenter.current().requestAuthorization(options: options)) ?? false
    }
}

/// Runs when an alarm's Stop is pressed, with the app closed too: the moment
/// to book the next ones.
@available(iOS 26, *)
struct PrayerAlarmStopped: LiveActivityIntent {
    static let title: LocalizedStringResource = "Stop a prayer alarm"
    static let isDiscoverable = false

    @Parameter(title: "Alarm") var alarm: String

    init() {}

    init(alarm: UUID) { self.alarm = alarm.uuidString }

    func perform() async throws -> some IntentResult {
        if let id = UUID(uuidString: alarm) { try? AlarmManager.shared.stop(id: id) }
        await AlarmBooker.shared.rebook()
        return .result()
    }
}
