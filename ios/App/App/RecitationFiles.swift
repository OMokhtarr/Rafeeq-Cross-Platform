import Foundation
import RafeeqCore

/// The verses saved on the phone, in the folder the web code saves them to
/// (audio-file-cache.service.ts), so each is there once for both.
@MainActor
final class RecitationFiles: RecitationLibrary {
    private let folder: URL
    private var downloading: Set<String> = []

    init() {
        let library = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)[0]
        var folder = library.appendingPathComponent("NoCloud/quran-audio", isDirectory: true)
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        // They can all be downloaded again.
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? folder.setResourceValues(values)
        self.folder = folder
    }

    private func file(_ verse: Verse, _ reciter: String) -> URL {
        folder.appendingPathComponent(Reciter.fileName(reciter, verse))
    }

    func saved(_ verse: Verse, reciter: String) -> URL? {
        let file = self.file(verse, reciter)
        return FileManager.default.fileExists(atPath: file.path) ? file : nil
    }

    func save(_ verses: [(verse: Verse, source: URL)], reciter: String) {
        for (verse, source) in verses {
            let target = file(verse, reciter)
            guard downloading.insert(target.path).inserted else { continue }
            Task {
                defer { downloading.remove(target.path) }
                guard let (temporary, response) = try? await URLSession.shared.download(from: source) else { return }
                if (response as? HTTPURLResponse)?.statusCode == 200 {
                    // The folder goes when the listener clears the downloads.
                    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
                    try? FileManager.default.moveItem(at: temporary, to: target)
                }
                try? FileManager.default.removeItem(at: temporary)
            }
        }
    }

    // MARK: - Lengths

    private struct Surah: Decodable {
        struct AudioFile: Decodable { let timestamps: [Timestamp]? }
        struct Timestamp: Decodable {
            let verseKey: String
            let timestampFrom: Double
            let timestampTo: Double
        }
        let audioFile: AudioFile
    }

    /// From Quran.com's public API: one request for the whole surah, and no
    /// sign-in, which only the web code has.
    func lengthsMs(of sura: Int, reciter: Reciter) async -> [Verse: Int] {
        // It numbers the reciters after the ninth differently.
        guard let id = Int(reciter.id), id <= 9,
              let url = URL(string: "https://api.quran.com/api/v4/chapter_recitations/\(id)/\(sura)?segments=true"),
              let (data, _) = try? await URLSession.shared.data(from: url) else { return [:] }
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        guard let surah = try? decoder.decode(Surah.self, from: data) else { return [:] }
        var lengths: [Verse: Int] = [:]
        for timestamp in surah.audioFile.timestamps ?? [] {
            guard let verse = Verse(key: timestamp.verseKey) else { continue }
            lengths[verse] = Int(timestamp.timestampTo - timestamp.timestampFrom)
        }
        return lengths
    }
}
