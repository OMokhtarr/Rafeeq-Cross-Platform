import RafeeqCore
import UserNotifications

/// The Snooze and Stop buttons on an alarm that rings as a notification.
///
/// iOS has one listener for every notification of the app, and Capacitor's
/// exists only while the web page does. A button can be pressed with the app
/// closed, so this listens from launch and passes everything else on.
final class AlarmNotifications: NSObject, UNUserNotificationCenterDelegate {
    static let shared = AlarmNotifications()
    static let category = "PRAYER_ALARM"

    private static let snooze = "prayer-alarm-snooze"
    private static let stop = "prayer-alarm-stop"

    private weak var capacitor: UNUserNotificationCenterDelegate?
    /// A reminder tapped to open the app, until the page is there to hear it.
    private var waiting: UNNotificationResponse?

    func listen() { UNUserNotificationCenter.current().delegate = self }

    /// Takes the place back from Capacitor's own listener, which its bridge
    /// has just set, and stands in front of it.
    func passOn(to capacitor: UNUserNotificationCenterDelegate) {
        self.capacitor = capacitor
        listen()
        if let response = waiting {
            waiting = nil
            capacitor.userNotificationCenter?(.current(), didReceive: response) {}
        }
    }

    func registerButtons(arabic: Bool) {
        func button(_ id: String, _ text: WidgetText) -> UNNotificationAction {
            UNNotificationAction(identifier: id, title: text.text(arabic: arabic), options: [])
        }
        UNUserNotificationCenter.current().setNotificationCategories([
            UNNotificationCategory(
                identifier: Self.category,
                actions: [button(Self.snooze, .alarmSnooze), button(Self.stop, .alarmStop)],
                intentIdentifiers: []
            )
        ])
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter, willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        if notification.request.content.categoryIdentifier != Self.category, let capacitor {
            capacitor.userNotificationCenter?(center, willPresent: notification, withCompletionHandler: completionHandler)
        } else {
            completionHandler([.banner, .list, .sound])
        }
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        let action = response.actionIdentifier
        if action == Self.snooze || action == Self.stop {
            Task {
                if action == Self.snooze {
                    await AlarmBooker.shared.snooze(response.notification.request.content)
                }
                await AlarmBooker.shared.rebook()
                completionHandler()
            }
        } else if let capacitor {
            capacitor.userNotificationCenter?(center, didReceive: response, withCompletionHandler: completionHandler)
        } else {
            waiting = response
            completionHandler()
        }
    }
}
