import Capacitor
import RafeeqCore
import WidgetKit

/// The iPhone's half of Android's RafeeqPrayer plugin: only what needs native
/// code: the widgets' data and the ringing alarms (AlarmMethods.swift).
/// Prayer times, reminders and their settings are JavaScript here
/// (prayer-local.ts, ios-reminders.ts), so every other method stays
/// unimplemented, as the web code expects.
@objc(RafeeqPrayerPlugin)
class RafeeqPrayerPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "RafeeqPrayerPlugin"
    let jsName = "RafeeqPrayer"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setConfig", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPrayerWidget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setHifzWidget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setTrackerWidget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "takeTrackerWidgetChanges", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getAlarms", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveAlarm", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "deleteAlarm", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setAlarmSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "previewAlarm", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pickAlarmSound", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getAlarmHealth", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAlarmPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestFullScreenAlarms", returnType: CAPPluginReturnPromise),
    ]

    let store = WidgetStore()
    let alarmStore = AlarmStore()
    var soundPicker: SoundPicker?

    /// The app's theme, which the widgets are drawn in, and its language, for
    /// the alarms, the lock screen and the car.
    @objc func setConfig(_ call: CAPPluginCall) {
        if let night = call.getBool("appNight"), night != store.night {
            store.night = night
            WidgetCenter.shared.reloadAllTimelines()
        }
        if let lang = call.getString("appLang"), (lang == "ar") != alarmStore.arabic {
            alarmStore.arabic = lang == "ar"
            Task { await AlarmBooker.shared.rebook() }
            Task { @MainActor in Recitation.shared.session.refresh() }
        }
        call.resolve()
    }

    @objc func setPrayerWidget(_ call: CAPPluginCall) {
        // Every widget but the Hifz one follows the prayer times.
        if store.savePrayer(json: call.getString("json") ?? "") { WidgetCenter.shared.reloadAllTimelines() }
        // Sent on every opening too, which tops the alarms up.
        Task { await AlarmBooker.shared.rebook() }
        call.resolve()
    }

    @objc func setHifzWidget(_ call: CAPPluginCall) {
        if store.saveHifz(json: call.getString("json") ?? "") { WidgetCenter.shared.reloadTimelines(ofKind: "hifz") }
        call.resolve()
    }

    @objc func setTrackerWidget(_ call: CAPPluginCall) {
        if store.saveTracker(json: call.getString("json") ?? "") { WidgetCenter.shared.reloadTimelines(ofKind: "tracker") }
        call.resolve()
    }

    @objc func takeTrackerWidgetChanges(_ call: CAPPluginCall) {
        call.resolve([
            "changes": store.takeChanges().map { ["day": $0.day.key, "item": $0.item.rawValue, "done": $0.done] as [String: Any] }
        ])
    }
}
