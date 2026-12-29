import AVFoundation
import TasmeeEngine

/// Tasmee (Golden Quran), fully offline: the model ships in the app. Opens the
/// microphone through the SDK and follows the recitation with `TasmeeTracker`.
///
/// Main queue only. Each run has its own engine, released at `stop`: a stopped
/// engine still sends one last final, a released one sends nothing.
public final class TasmeeReciter {
    /// Why a run ended by itself. The raw values are the web code's error codes.
    public enum Failure: String {
        case microphone = "mic-unavailable"
        case model = "model-load-failed"
        case crashed = "engine-crashed"
        /// A call, or another app, took the microphone.
        case interrupted
        /// The app is out of sight.
        case left
    }

    /// New headphones close the microphone. It is opened again this many times a run.
    private static let maxRestarts = 5

    /// How long after its latest final a finishing run ends, and after the
    /// microphone closed at most.
    private static let finishQuiet: TimeInterval = 0.3
    private static let finishMax: TimeInterval = 1.5

    private let lastWords: LastWords
    /// Changes with every start and stop: work begun for an older run is dropped.
    private var run = 0
    private var engine: TasmeeEngine?
    /// Loaded by `prepare` for the next run.
    private var warm: TasmeeEngine?
    private var tracker: TasmeeTracker?
    private var onFailure: ((Failure) -> Void)?
    private var restarts = 0
    /// Called when a run that is finishing has ended.
    private var finishDone: (() -> Void)?
    /// When a finishing run ends at the latest.
    private var finishBy = Date.distantPast
    private var ending: DispatchWorkItem?
    private var routeObserver: NSObjectProtocol?

    /// `quranText` is the web build's data/quran-text.json.
    public init(quranText: URL?) {
        lastWords = LastWords(file: quranText)
        routeObserver = NotificationCenter.default.addObserver(
            forName: .AVAudioEngineConfigurationChange, object: nil, queue: nil
        ) { [weak self] note in
            weak var changed = note.object as? AVAudioEngine
            // Not from inside the notification, where stopping the audio
            // engine can deadlock, and once the change has settled.
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                // An engine that is gone was closed by a stop or an earlier restart.
                if let changed, !changed.isRunning { self?.reopenMicrophone() }
            }
        }
    }

    deinit {
        if let routeObserver { NotificationCenter.default.removeObserver(routeObserver) }
        engine?.release()
        warm?.release()
    }

    /// Load the model and the tables ahead of `start`.
    public func prepare(_ done: @escaping (Failure?) -> Void) {
        if warm == nil {
            let engine = newEngine()
            warm = engine
            engine.prepare()
        }
        DispatchQueue.global(qos: .userInitiated).async { [lastWords] in
            _ = lastWords.load()
            // The locator is built from the span table, so it covers both.
            let ready = TasmeeAyahLocator.get() != nil
            DispatchQueue.main.async { done(ready ? nil : .model) }
        }
    }

    /// Open the microphone, which must be allowed already, and listen. `onHeard`
    /// is called while something is recited, whether or not its words can be
    /// placed, about once a second. `recording` is written with what the microphone
    /// hears.
    public func start(
        hint: ReciteHint?, recording: TasmeeRecording? = nil, onHeard: @escaping () -> Void,
        onWords: @escaping ([ReciteWord], Bool, [ReciteNote]) -> Void, onFailure: @escaping (Failure) -> Void
    ) {
        start(
            hint: hint, listen: { $0.start() }, recording: recording, onHeard: onHeard, onWords: onWords,
            onFailure: onFailure)
    }

    /// `listen` gives the engine its sound: the microphone, or a recording in tests.
    func start(
        hint: ReciteHint?, listen: @escaping (TasmeeEngine) -> Void, recording: TasmeeRecording? = nil,
        onHeard: @escaping () -> Void = {},
        onWords: @escaping ([ReciteWord], Bool, [ReciteNote]) -> Void, onFailure: @escaping (Failure) -> Void
    ) {
        stop()
        let id = run
        let engine = warm ?? newEngine()
        warm = nil
        self.engine = engine
        // New headphones start this same engine again, so it goes on in the same file.
        engine.recording = recording
        self.onFailure = onFailure
        restarts = 0
        DispatchQueue.global(qos: .userInitiated).async { [weak self, lastWords] in
            let ready = TasmeePhonemeSpans.load() != nil
            let words = lastWords.load()
            DispatchQueue.main.async {
                guard let self, id == self.run else { return }
                guard ready else { return self.fail(.model) }
                self.tracker = TasmeeTracker(
                    hint: hint, lastWords: words, resetStream: { [weak engine] in engine?.resetStream() },
                    expect: { [weak engine] surah, ayah in engine?.expect(sura: surah, ayah: ayah) },
                    onHeard: Self.everySecond(onHeard), onWords: onWords)
                listen(engine)
            }
        }
    }

    /// `action`, called at most once a second.
    private static func everySecond(_ action: @escaping () -> Void) -> () -> Void {
        var last = Date.distantPast
        return {
            if Date().timeIntervalSince(last) < 1 { return }
            last = Date()
            action()
        }
    }

    /// Close the microphone. Nothing more is reported.
    public func stop() {
        run += 1
        onFailure = nil
        tracker?.end()
        tracker = nil
        engine?.release()
        engine = nil
        ending?.cancel()
        ending = nil
        // Last: whoever waits may start the next run.
        let done = finishDone
        finishDone = nil
        done?()
    }

    /// Close the microphone and end the run once what was still being heard has
    /// been graded. `done` is called once, when it has ended, whatever ended it.
    public func finish(_ done: @escaping () -> Void) {
        // Nothing would be graded: not listening yet, place not known, or
        // already finishing.
        guard let engine, let tracker, tracker.isFollowing, finishDone == nil else {
            stop()
            return done()
        }
        finishDone = done
        finishBy = Date().addingTimeInterval(Self.finishMax)
        endRun(after: Self.finishMax)
        // What was still being heard arrives as the last finals.
        engine.stop()
    }

    /// While finishing: end soon after the latest final, or at once when the
    /// place is lost.
    private func continueFinishing() {
        if finishDone == nil { return }
        // A queued final can come before the last one.
        let left = min(Self.finishQuiet, finishBy.timeIntervalSinceNow)
        endRun(after: tracker?.isFollowing == true ? max(left, 0) : 0)
    }

    private func endRun(after seconds: TimeInterval) {
        ending?.cancel()
        let item = DispatchWorkItem { [weak self] in self?.stop() }
        ending = item
        DispatchQueue.main.asyncAfter(deadline: .now() + seconds, execute: item)
    }

    /// End the run, if there is one, because the app may no longer listen. One that
    /// is finishing has closed the microphone already and ends by itself.
    public func interrupt(_ reason: Failure) {
        if engine != nil, finishDone == nil { fail(reason) }
    }

    private func fail(_ reason: Failure) {
        let report = onFailure
        stop()
        report?(reason)
    }

    private func newEngine() -> TasmeeEngine {
        weak var made: TasmeeEngine?
        let engine = TasmeeEngine(
            onPartial: { [weak self] text in
                if let made, let self, self.engine === made { self.tracker?.heardPartial(text) }
            },
            onFinal: { [weak self] text in
                if let made, let self, self.engine === made {
                    self.tracker?.heardFinal(text)
                    self.continueFinishing()
                }
            },
            onError: { [weak self] reason in
                if let made { self?.failed(made, reason) }
            },
            onListening: {},
            onLevel: { _, _ in })
        made = engine
        return engine
    }

    private func failed(_ failed: TasmeeEngine, _ reason: String) {
        NSLog("RafeeqRecite: engine error %@", reason)
        if failed === warm {
            // The next run makes its own, and reports what goes wrong.
            warm = nil
            failed.release()
        } else if failed === engine {
            switch reason {
            case "mic-unavailable", "mic-silent": fail(.microphone)
            case "model-load-failed": fail(.model)
            default: fail(.crashed)
            }
        }
    }

    private func reopenMicrophone() {
        guard let engine, engine.isRunning else { return }
        restarts += 1
        if restarts > Self.maxRestarts { return fail(.microphone) }
        // The words of the open take arrive as a final first.
        engine.stop()
        engine.start()
    }
}
