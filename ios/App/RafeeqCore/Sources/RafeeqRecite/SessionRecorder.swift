import Foundation
import TasmeeEngine

/// The recording of the recite session under way, or of the last one until it
/// is saved or dropped, as on Android (SessionRecorder.kt). The engine writes
/// it: a session paused to hear an ayah goes on in the same file.
///
/// Trouble with a file never reaches the recitation: `begin` gives nil and the
/// session runs without a recording. Main queue only. The sound file is made on
/// a queue of its own, and so is every deletion, so a recording dropped while
/// its sound is being made is deleted once that is done.
public final class SessionRecorder {
    private let folder: URL
    private let store: RecitationStore
    private let files = DispatchQueue(label: "recitation-files", qos: .userInitiated)

    /// Being recorded; nil once finished.
    public private(set) var current: TasmeeRecording?
    /// The recording not saved yet, finished or not.
    private var id: String?

    /// `folder` holds the unsaved recordings of `store`.
    public init(folder: URL, store: RecitationStore) {
        self.folder = folder
        self.store = store
    }

    /// A new recording for a new session; the last one, if it was not saved, is deleted.
    public func begin() -> TasmeeRecording? {
        discard()
        let id = UUID().uuidString
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let recording = try TasmeeRecording(url: folder.appendingPathComponent("\(id).pcm"))
            current = recording
            self.id = id
            return recording
        } catch {
            NSLog("RafeeqRecite: nothing will be recorded: %@", "\(error)")
            return nil
        }
    }

    /// How far into the recording the engine was at the event it is now reporting.
    public func eventMs() -> Int? {
        current.map { Int($0.eventSample) * 1_000 / TasmeeRecording.rate }
    }

    /// Close the recording and make its sound file. `done` gets no id when there is none.
    public func finish(_ done: @escaping (_ id: String?, _ durationMs: Int) -> Void) {
        guard let recording = current, let id else { return done(nil, 0) }
        current = nil
        files.async { [folder, store] in
            recording.close()
            let durationMs = RecitationSound.durationMs(recording.url)
            let made = durationMs > 0 && Self.makeSound(recording.url, in: folder, id: id)
            if !made { try? store.discard(id) }
            DispatchQueue.main.async {
                // Dropped while its sound was being made: there is nothing left to offer.
                done(made && id == self.id ? id : nil, durationMs)
            }
        }
    }

    private static func makeSound(_ recorded: URL, in folder: URL, id: String) -> Bool {
        do {
            _ = try RecitationSound.make(recorded, in: folder, id: id)
            return true
        } catch {
            NSLog("RafeeqRecite: no sound file was made: %@", "\(error)")
            return false
        }
    }

    /// Delete what was not saved. A saved recording has already left the folder.
    public func discard() {
        let open = current
        let dropped = id
        current = nil
        id = nil
        guard let dropped else { return }
        files.async { [store] in
            open?.close()
            try? store.discard(dropped)
        }
    }
}
