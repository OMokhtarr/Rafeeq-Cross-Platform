import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        // Before the web view exists, so the plugins miss the notification and
        // the link reaches the app once, through App.getLaunchUrl().
        if let shortcut = connectionOptions.shortcutItem {
            openShortcut(shortcut)
        }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = CAPBridgeViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }

    func windowScene(_ windowScene: UIWindowScene,
                     performActionFor shortcutItem: UIApplicationShortcutItem,
                     completionHandler: @escaping (Bool) -> Void) {
        completionHandler(openShortcut(shortcutItem))
    }

    /// The app icon's long-press shortcuts (UIApplicationShortcutItems in
    /// Info.plist) each carry a rafeeq:// link that App.tsx routes, the same
    /// links as Android's xml/shortcuts.xml.
    @discardableResult
    private func openShortcut(_ item: UIApplicationShortcutItem) -> Bool {
        guard let link = item.userInfo?["url"] as? String, let url = URL(string: link) else { return false }
        return ApplicationDelegateProxy.shared.application(UIApplication.shared, open: url)
    }
}
