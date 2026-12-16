import Capacitor

/// Adds the app's own plugins, which are not npm packages, so Capacitor does
/// not find them by itself.
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(RafeeqPrayerPlugin())
    }
}
