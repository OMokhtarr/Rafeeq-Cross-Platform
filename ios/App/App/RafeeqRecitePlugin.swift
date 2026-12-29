import AVFoundation
import Capacitor
import RafeeqRecite
import UIKit

/// The iPhone's side of ondevice.plugin.ts: recite mode heard by Tasmee, on
/// the phone. The same calls and events as Android's RafeeqRecitePlugin.kt.
/// Tasmee is the only engine here.
@objc(RafeeqRecitePlugin)
class RafeeqRecitePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "RafeeqRecitePlugin"
    let jsName = "RafeeqRecite"
    let pluginMethods: [CAPPluginMethod] = [
        "isAvailable", "prepare", "start", "stop", "finish", "finishRecording", "saveRecording",
        "listRecordings", "deleteRecording", "discardRecording", "recordingPath",
    ].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    private let recordings = RecitationStore(
        unsaved: RafeeqRecitePlugin.folder(in: .cachesDirectory),
        saved: RafeeqRecitePlugin.folder(in: .applicationSupportDirectory))

    private static func folder(in place: FileManager.SearchPathDirectory) -> URL {
        FileManager.default.urls(for: place, in: .userDomainMask)[0].appendingPathComponent("recitations")
    }

    // Main queue only from here down.
    private lazy var reciter = TasmeeReciter(
        quranText: Bundle.main.url(forResource: "quran-text", withExtension: "json", subdirectory: "public/data"))
    private lazy var recorder = SessionRecorder(
        folder: RafeeqRecitePlugin.folder(in: .cachesDirectory), store: recordings)
    /// The latest start. A stop or a newer start changes it, so the answer to
    /// an older microphone prompt no longer opens the microphone.
    private var latestStart = 0
    private var observers: [NSObjectProtocol] = []

    /// The app may play sound in the background, so iOS would leave the
    /// microphone open there. Leaving the app or a call ends the run instead; a
    /// recite session goes on after it with a new run (useAwayPause.ts).
    override func load() {
        // What a closed or crashed app left unsaved is gone when it opens again.
        recordings.clearUnsaved()
        observe(UIScene.didEnterBackgroundNotification) { plugin, note in
            if note.object is UIWindowScene { plugin.endRun(.left) } // Not the car's screen.
        }
        observe(AVAudioSession.interruptionNotification) { plugin, note in
            let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
            switch raw.flatMap(AVAudioSession.InterruptionType.init(rawValue:)) {
            case .began: plugin.endRun(.interrupted)
            case .ended: plugin.notifyListeners("reciteMicFree", data: [:])
            default: break
            }
        }
    }

    private func observe(_ name: Notification.Name, _ action: @escaping (RafeeqRecitePlugin, Notification) -> Void) {
        observers.append(NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] note in
            if let self { action(self, note) }
        })
    }

    private func endRun(_ reason: TasmeeReciter.Failure) {
        latestStart += 1
        reciter.interrupt(reason)
    }

    deinit { observers.forEach { NotificationCenter.default.removeObserver($0) } }

    @objc func isAvailable(_ call: CAPPluginCall) {
        call.resolve(["available": isTasmee(call)])
    }

    @objc func prepare(_ call: CAPPluginCall) {
        guard isTasmee(call) else { return reject(call, "model-missing") }
        DispatchQueue.main.async {
            self.reciter.prepare { failure in
                if let failure { self.reject(call, failure.rawValue) } else { call.resolve() }
            }
        }
    }

    @objc func start(_ call: CAPPluginCall) {
        guard isTasmee(call) else { return reject(call, "model-missing") }
        let place = call.getObject("hint")
        let hint = ReciteHint(
            surah: place?["surah"] as? Int ?? 0, ayah: place?["ayah"] as? Int ?? 0, word: place?["word"] as? Int ?? -1)
        let record = call.getString("record")
        DispatchQueue.main.async {
            self.latestStart += 1
            let id = self.latestStart
            AVAudioSession.sharedInstance().requestRecordPermission { allowed in
                DispatchQueue.main.async {
                    guard id == self.latestStart else { return self.reject(call, "cancelled") }
                    guard allowed else { return self.reject(call, "mic-denied") }
                    self.listen(from: hint, record: record)
                    call.resolve()
                }
            }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.latestStart += 1
            self.reciter.stop()
            call.resolve()
        }
    }

    /// Closes the microphone and resolves once the run has ended; until then its
    /// last finals still arrive.
    @objc func finish(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.latestStart += 1
            self.reciter.finish { call.resolve() }
        }
    }

    /// Closes the recording and makes its sound file; null when nothing was recorded.
    @objc func finishRecording(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.recorder.finish { id, durationMs in
                guard let id else { return call.resolve(["recording": NSNull()]) }
                call.resolve(["recording": ["id": id, "durationMs": durationMs] as [String: Any]])
            }
        }
    }

    @objc func discardRecording(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.recorder.discard()
            call.resolve()
        }
    }

    @objc func saveRecording(_ call: CAPPluginCall) {
        withRecordings(call) {
            try $0.save(call.getString("id") ?? "", details: call.getString("details") ?? "")
            return [:]
        }
    }

    @objc func listRecordings(_ call: CAPPluginCall) {
        withRecordings(call) { ["details": $0.list()] }
    }

    @objc func deleteRecording(_ call: CAPPluginCall) {
        withRecordings(call) {
            try $0.delete(call.getString("id") ?? "")
            return [:]
        }
    }

    /// The sound file of a recording, saved or not; rejects when it is gone.
    @objc func recordingPath(_ call: CAPPluginCall) {
        withRecordings(call) {
            guard let sound = try $0.sound(call.getString("id") ?? "") else { throw CocoaError(.fileNoSuchFile) }
            return ["path": sound.path]
        }
    }

    /// Answers `call` with what `work` gives; a file that cannot be read or written rejects it.
    private func withRecordings(_ call: CAPPluginCall, _ work: (RecitationStore) throws -> [String: Any]) {
        do {
            call.resolve(try work(recordings))
        } catch {
            NSLog("RafeeqRecite: recording: %@", "\(error)")
            reject(call, "recording-failed")
        }
    }

    /// `record` is "new" for a new session, "continue" to go on in the same
    /// recording. Without it an unsaved recording is left alone: a quiz or a voice
    /// search is not a session.
    private func listen(from hint: ReciteHint?, record: String?) {
        // Nothing of an older run may be written once its recording is closed.
        reciter.stop()
        let recording = record == "new" ? recorder.begin() : record == "continue" ? recorder.current : nil
        let timed = recording != nil
        reciter.start(
            hint: hint,
            recording: recording,
            onHeard: { [weak self] in self?.notifyListeners("reciteHeard", data: [:]) },
            onWords: { [weak self] words, isFinal, notes in
                let list = words.map { word -> [String: Any] in
                    var item: [String: Any] = [
                        "surah": word.surah, "ayah": word.ayah, "word": word.word, "ok": word.ok,
                    ]
                    item["heard"] = word.heard
                    return item
                }
                var event: [String: Any] = ["isFinal": isFinal, "words": list]
                if !notes.isEmpty {
                    event["tajweed"] = notes.map { note -> [String: Any] in
                        [
                            "surah": note.surah, "ayah": note.ayah, "word": note.word,
                            "reason": note.reason.map { $0 as Any } ?? NSNull(),
                        ]
                    }
                }
                if timed, let at = self?.recorder.eventMs() { event["at"] = at }
                self?.notifyListeners("reciteEvent", data: event)
            },
            onFailure: { [weak self] failure in
                guard let self else { return }
                self.notifyListeners(
                    "reciteError", data: ["code": failure.rawValue, "message": self.message(failure.rawValue)])
            })
    }

    private func isTasmee(_ call: CAPPluginCall) -> Bool { call.getString("engine") == "tasmee" }

    private func reject(_ call: CAPPluginCall, _ code: String) { call.reject(message(code), code) }

    /// The same words as Android's reciteErrorMessage.
    private func message(_ code: String) -> String {
        switch code {
        case "mic-denied": return "Microphone permission was denied."
        case "mic-unavailable": return "The microphone could not be opened."
        case "model-missing": return "The recitation engine is not available."
        case "model-load-failed": return "The recitation engine could not be loaded."
        case "cancelled": return "Recitation was stopped before it began."
        case "recording-failed": return "The recording could not be read or written."
        case "interrupted", "left": return "Recitation was interrupted."
        default: return "The recitation engine stopped unexpectedly."
        }
    }
}
