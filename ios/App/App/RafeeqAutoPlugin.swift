import Capacitor
import RafeeqCore

/// The iPhone's side of driving-mode.plugin.ts: the web code's way to the
/// recitation player, and the player's way back. The same calls and events as
/// Android's RafeeqAutoPlugin.kt, plus handOver().
@objc(RafeeqAutoPlugin)
class RafeeqAutoPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "RafeeqAutoPlugin"
    let jsName = "RafeeqAuto"
    let pluginMethods: [CAPPluginMethod] = [
        "jsReady", "handOver", "ackTrackEnded", "getNativeState", "setContentTree", "updatePlaybackState",
        "loadNativeTrack", "playNativeIntro", "setNativeQueue", "setVerseDurations", "nativePlay", "nativePause",
        "nativeStop", "nativeSeek", "nativeSetSpeed", "nativeSetVerseGap", "setPageLayout",
    ].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    private var brain: WebBrain?
    private var observers: [NSObjectProtocol] = []

    override func load() {
        DispatchQueue.main.async { [weak self] in
            MainActor.assumeIsolated { self?.connect() }
        }
    }

    deinit { observers.forEach { NotificationCenter.default.removeObserver($0) } }

    @MainActor
    private func connect() {
        let brain = WebBrain(plugin: self)
        self.brain = brain
        Recitation.shared.session.brain = brain
        for (name, onScreen) in [
            (UIScene.willEnterForegroundNotification, true), (UIScene.didEnterBackgroundNotification, false),
        ] {
            observers.append(NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { note in
                // Not the car's screen.
                guard note.object is UIWindowScene else { return }
                MainActor.assumeIsolated {
                    brain.isOnScreen = onScreen
                    if !onScreen { Recitation.shared.session.wentOffScreen() }
                }
            })
        }
    }

    /// Calls arrive on Capacitor's own queue, in order.
    private func run(_ call: CAPPluginCall, _ action: @escaping @MainActor (RecitationSession) -> Void) {
        DispatchQueue.main.async {
            MainActor.assumeIsolated { action(Recitation.shared.session) }
            call.resolve()
        }
    }

    // MARK: - Who decides

    @objc func jsReady(_ call: CAPPluginCall) {
        run(call) { [weak self] session in
            self?.brain?.isReady = true
            session.brainStarted()
        }
    }

    /// The app is back on screen: continue what went on without it.
    @objc func handOver(_ call: CAPPluginCall) { run(call) { $0.handOver() } }

    @objc func ackTrackEnded(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let stale = MainActor.assumeIsolated { Recitation.shared.session.acknowledge() }
            call.resolve(["stale": stale])
        }
    }

    @objc func getNativeState(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let state = MainActor.assumeIsolated { Recitation.shared.session.state }
            call.resolve(state)
        }
    }

    /// The car's lists are the same ones, built in (CarPlaySceneDelegate.swift).
    @objc func setContentTree(_ call: CAPPluginCall) { call.resolve() }

    @objc func updatePlaybackState(_ call: CAPPluginCall) {
        func count(_ key: String) -> Int? {
            let value = call.getInt(key) ?? 1
            return value < 0 ? nil : max(1, value)
        }
        var rules = RecitationRules()
        rules.versePlays = count("repeatVerse")
        rules.rangePlays = count("rangeRemainingPasses")
        rules.repeatPage = call.getBool("repeatPageActive") ?? false
        run(call) { $0.update(rules: rules) }
    }

    @objc func setPageLayout(_ call: CAPPluginCall) {
        let is1405 = call.getString("layout") == "1405"
        run(call) { $0.layout1405 = is1405 }
    }

    // MARK: - Sound

    @objc func loadNativeTrack(_ call: CAPPluginCall) {
        guard let url = call.getString("url").flatMap(URL.init(string:)) else { return call.reject("url required") }
        let index = call.getInt("index") ?? 0
        let playing = call.getBool("autoplay") ?? true
        run(call) { $0.load(url, index: index, playing: playing) }
    }

    @objc func playNativeIntro(_ call: CAPPluginCall) {
        guard let url = call.getString("url").flatMap(URL.init(string:)) else { return call.reject("url required") }
        run(call) { $0.playIntro(url) }
    }

    @objc func setNativeQueue(_ call: CAPPluginCall) {
        let addresses = (call.getArray("urls", String.self) ?? []).filter { !$0.isEmpty }.compactMap(URL.init(string:))
        let verses = self.verses(call)
        let reciter = call.getString("reciter") ?? ""
        let start = call.getInt("startIndex") ?? 0
        run(call) { $0.setQueue(verses, addresses: addresses, reciter: reciter, start: start) }
    }

    @objc func setVerseDurations(_ call: CAPPluginCall) {
        let lengths = call.getArray("durationsMs", Int.self) ?? []
        let byVerse = Dictionary(zip(verses(call), lengths)) { first, _ in first }
        let reciter = call.getString("reciter") ?? ""
        run(call) { $0.setLengths(byVerse, reciter: reciter) }
    }

    private func verses(_ call: CAPPluginCall) -> [Verse] {
        (call.getString("verses") ?? "").split(separator: ",").compactMap { Verse(key: String($0)) }
    }

    @objc func nativePlay(_ call: CAPPluginCall) { run(call) { $0.resume() } }
    @objc func nativePause(_ call: CAPPluginCall) { run(call) { $0.pause() } }
    @objc func nativeStop(_ call: CAPPluginCall) { run(call) { $0.stop() } }

    @objc func nativeSeek(_ call: CAPPluginCall) {
        let position = call.getInt("positionMs") ?? 0
        run(call) { $0.seek(inVerseMs: position) }
    }

    @objc func nativeSetSpeed(_ call: CAPPluginCall) {
        let speed = call.getDouble("speed") ?? 1
        run(call) { $0.setSpeed(speed) }
    }

    @objc func nativeSetVerseGap(_ call: CAPPluginCall) {
        let seconds = call.getDouble("seconds") ?? 0
        run(call) { _ in Recitation.shared.player.gap = seconds }
    }
}

/// The web code as the player sees it.
@MainActor
private final class WebBrain: RecitationBrain {
    private weak var plugin: RafeeqAutoPlugin?
    var isReady = false
    /// The web view is made when the app opens.
    var isOnScreen = true

    init(plugin: RafeeqAutoPlugin) { self.plugin = plugin }

    func send(_ action: String, _ details: [String: Any]) {
        var event = details
        event["action"] = action
        // Tells events that waited while the web code slept from fresh ones.
        event["sentAtMs"] = Int(Date().timeIntervalSince1970 * 1000)
        plugin?.notifyListeners("carAction", data: event)
    }
}
