import Foundation

/// The recordings of recite sessions on this phone, as on Android
/// (RecitationStore.kt). A saved one is two files that come and go together:
/// its sound, `<id>.m4a`, and its details, `<id>.json`, which the web code
/// writes and reads (recitations.service.ts).
///
/// `unsaved` is a cache folder. `saved` is kept out of backups: a recording
/// never leaves the phone.
public final class RecitationStore {
    enum Failure: Error { case notARecording, noSound }

    private static let sound = "m4a"
    private static let details = "json"

    private let unsaved: URL
    private let saved: URL
    private let files = FileManager.default
    private let lock = NSLock()

    public init(unsaved: URL, saved: URL) {
        self.unsaved = unsaved
        self.saved = saved
    }

    /// Keep the unsaved recording `id`, with its `details`. When it cannot be
    /// kept, nothing of it is left among the saved ones and the unsaved sound
    /// stays, to try again.
    public func save(_ id: String, details: String) throws {
        try check(id)
        lock.lock()
        defer { lock.unlock() }
        guard let sound = soundIn(unsaved, id) else { throw Failure.noSound }
        do {
            try files.createDirectory(at: saved, withIntermediateDirectories: true)
            var folder = saved
            var values = URLResourceValues()
            values.isExcludedFromBackup = true
            try folder.setResourceValues(values)
            // The details first: a sound is listed only with them.
            try Data(details.utf8).write(to: file(saved, id, Self.details), options: .atomic)
            try files.moveItem(at: sound, to: file(saved, id, Self.sound))
        } catch {
            remove(id, from: saved)
            throw error
        }
    }

    /// The details of every saved recording. What a crash left half saved is removed.
    public func list() -> [String] {
        lock.lock()
        defer { lock.unlock() }
        let byId = Dictionary(grouping: contents(saved)) { $0.deletingPathExtension().lastPathComponent }
        return byId.values.compactMap { parts in
            let types = Set(parts.map(\.pathExtension))
            guard types.isSuperset(of: [Self.sound, Self.details]) else {
                parts.forEach { try? files.removeItem(at: $0) }
                return nil
            }
            return parts.first { $0.pathExtension == Self.details }.flatMap { try? String(contentsOf: $0, encoding: .utf8) }
        }
    }

    public func delete(_ id: String) throws {
        try check(id)
        lock.lock()
        defer { lock.unlock() }
        remove(id, from: saved)
    }

    /// The sound of the saved or unsaved recording `id`; nil when it is gone.
    public func sound(_ id: String) throws -> URL? {
        try check(id)
        lock.lock()
        defer { lock.unlock() }
        return soundIn(saved, id) ?? soundIn(unsaved, id)
    }

    /// Delete the unsaved recording `id`.
    func discard(_ id: String) throws {
        try check(id)
        lock.lock()
        defer { lock.unlock() }
        remove(id, from: unsaved)
    }

    /// Delete every recording that was not saved.
    public func clearUnsaved() {
        lock.lock()
        defer { lock.unlock() }
        contents(unsaved).forEach { try? files.removeItem(at: $0) }
    }

    private func file(_ folder: URL, _ id: String, _ type: String) -> URL {
        folder.appendingPathComponent("\(id).\(type)")
    }

    private func contents(_ folder: URL) -> [URL] {
        (try? files.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
    }

    private func soundIn(_ folder: URL, _ id: String) -> URL? {
        let sound = file(folder, id, Self.sound)
        return files.fileExists(atPath: sound.path) ? sound : nil
    }

    private func remove(_ id: String, from folder: URL) {
        contents(folder).filter { $0.deletingPathExtension().lastPathComponent == id }
            .forEach { try? files.removeItem(at: $0) }
    }

    /// An id becomes a file name, so nothing but a recording's own is taken.
    private func check(_ id: String) throws {
        guard UUID(uuidString: id)?.uuidString == id else { throw Failure.notARecording }
    }
}
