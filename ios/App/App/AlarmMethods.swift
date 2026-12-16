import Capacitor
import RafeeqCore
import UIKit
import UniformTypeIdentifiers

/// The alarm half of RafeeqPrayerPlugin: the same methods as Android's, so
/// the Alarms sheet is the same page on both (prayer-alarms.types.ts).
extension RafeeqPrayerPlugin {
    private func next(_ alarm: PrayerAlarm) -> Any {
        let at = AlarmRules.nextRing(alarm, after: Date(), alarms: alarmStore.settings, prayers: store.prayer)
        if let at { return ISO8601DateFormatter().string(from: at) }
        return NSNull()
    }

    private func described(_ alarm: PrayerAlarm) -> [String: Any] {
        alarm.object.merging(["nextAt": next(alarm)]) { $1 }
    }

    private func options(_ call: CAPPluginCall) -> [String: Any] {
        call.dictionaryRepresentation as? [String: Any] ?? [:]
    }

    @objc func getAlarms(_ call: CAPPluginCall) {
        call.resolve(["alarms": alarmStore.alarms.map(described), "settings": alarmStore.settings.object])
    }

    /// Each change resolves once iOS has the new bookings, so the web code
    /// can then fit the reminders around them.
    @objc func saveAlarm(_ call: CAPPluginCall) {
        guard let alarm = PrayerAlarm(object: options(call)) else { return call.reject("Not an alarm") }
        alarmStore.save(alarm)
        Task {
            await AlarmBooker.shared.rebook()
            call.resolve(["alarm": described(alarm)])
        }
    }

    @objc func deleteAlarm(_ call: CAPPluginCall) {
        alarmStore.delete(id: call.getString("id") ?? "")
        rebook(call)
    }

    @objc func setAlarmSettings(_ call: CAPPluginCall) {
        // A null sound is the choice of the default one.
        alarmStore.settings = AlarmSettings(object: alarmStore.settings.object.merging(options(call)) { $1 })
        rebook(call)
    }

    private func rebook(_ call: CAPPluginCall) {
        Task {
            await AlarmBooker.shared.rebook()
            call.resolve()
        }
    }

    @objc func previewAlarm(_ call: CAPPluginCall) {
        guard let alarm = PrayerAlarm(object: options(call)) else { return call.reject("Not an alarm") }
        call.resolve(["nextAt": next(alarm)])
    }

    @objc func getAlarmHealth(_ call: CAPPluginCall) {
        Task { call.resolve(await AlarmBooker.shared.health()) }
    }

    @objc func requestAlarmPermission(_ call: CAPPluginCall) {
        Task { call.resolve(["granted": await AlarmBooker.shared.requestPermission()]) }
    }

    @objc func requestFullScreenAlarms(_ call: CAPPluginCall) {
        Task {
            let granted = await AlarmBooker.shared.requestAlarms()
            // iOS asks only once; after a refusal its Settings page is the way.
            if !granted { await openSettings() }
            call.resolve(["granted": granted])
        }
    }

    @MainActor
    private func openSettings() async {
        guard let settings = URL(string: UIApplication.openSettingsURLString) else { return }
        _ = await UIApplication.shared.open(settings)
    }

    /// iOS gives apps no list of its own sounds, so only a file can be picked.
    @objc func pickAlarmSound(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let picker = SoundPicker { [weak self] url in
                self?.soundPicker = nil
                guard let self, let url else { return call.resolve(["cancelled": true]) }
                self.use(url, call)
            }
            self.soundPicker = picker
            self.bridge?.viewController?.present(picker.controller, animated: true)
        }
    }

    private func use(_ url: URL, _ call: CAPPluginCall) {
        DispatchQueue.global(qos: .userInitiated).async {
            do {
                let file = try AlarmSound.importing(url)
                let name = url.deletingPathExtension().lastPathComponent
                var settings = self.alarmStore.settings
                settings.soundFile = file
                settings.soundName = name
                self.alarmStore.settings = settings
                Task {
                    await AlarmBooker.shared.rebook()
                    call.resolve(["uri": file, "name": name])
                }
            } catch {
                call.reject("This sound cannot be used", nil, error)
            }
        }
    }
}

/// The Files picker, for one audio file. Nil when the user backed out.
final class SoundPicker: NSObject, UIDocumentPickerDelegate {
    let controller = UIDocumentPickerViewController(forOpeningContentTypes: [.audio], asCopy: true)
    private let done: (URL?) -> Void

    init(done: @escaping (URL?) -> Void) {
        self.done = done
        super.init()
        controller.delegate = self
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        done(urls.first)
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { done(nil) }
}
