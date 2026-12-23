import Capacitor

/// Adds the app's own plugins, which are not npm packages, so Capacitor does
/// not find them by itself.
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        guard let bridge else { return }
        bridge.registerPluginInstance(RafeeqPrayerPlugin())
        bridge.registerPluginInstance(RafeeqAutoPlugin())
        bridge.registerPluginInstance(RafeeqRecitePlugin())
        AlarmNotifications.shared.passOn(to: bridge.notificationRouter)
    }
}
