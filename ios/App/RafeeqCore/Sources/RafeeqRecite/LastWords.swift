import Foundation

/// The last word of every ayah in the app's own Tanzil text (the web build's
/// data/quran-text.json), keyed "surah:ayah". Tasmee needs it to know an ayah
/// that ends on a ta marbuta, which a reciter stops on with a ha. Empty when
/// the text cannot be read.
final class LastWords {
    private struct Text: Decodable {
        struct Verse: Decodable {
            let sura: Int
            let aya: Int
            let text: String
        }
        let verses: [Verse]
    }

    private let file: URL?
    private let lock = NSLock()
    private var words: [String: String]?

    init(file: URL?) { self.file = file }

    /// Call off the main queue the first time: 1.7 MB of JSON.
    func load() -> [String: String] {
        lock.lock()
        defer { lock.unlock() }
        if let words { return words }
        let data = file.flatMap { try? Data(contentsOf: $0) }
        let read = data.map(Self.parse) ?? [:]
        if read.isEmpty { NSLog("RafeeqRecite: the Quran text is unreadable") }
        words = read
        return read
    }

    static func parse(_ json: Data) -> [String: String] {
        guard let text = try? JSONDecoder().decode(Text.self, from: json) else { return [:] }
        var words: [String: String] = [:]
        for verse in text.verses {
            // A sajdah sign can follow the last word, so look for a letter.
            let last = verse.text.unicodeScalars.split { $0.properties.isWhitespace }
                .last { $0.contains { ("\u{0621}"..."\u{064A}").contains($0) } }
            if let last { words["\(verse.sura):\(verse.aya)"] = String(String.UnicodeScalarView(last)) }
        }
        return words
    }
}
