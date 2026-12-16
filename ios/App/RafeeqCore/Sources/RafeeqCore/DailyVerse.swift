import Foundation

/// The verse of the day, from the same daily_verses.json as Android
/// (Tanzil's text, never altered).
public struct DailyVerse: Decodable, Equatable, Sendable {
    public let surah: Int
    public let from: Int
    public let to: Int
    public let text: String

    private struct File: Decodable { let verses: [DailyVerse] }

    public static func load(_ data: Data) -> [DailyVerse] {
        (try? JSONDecoder().decode(File.self, from: data))?.verses ?? []
    }

    /// Both platforms show the same verse on the same day.
    public static func pick(_ verses: [DailyVerse], day: Day) -> DailyVerse? {
        guard !verses.isEmpty else { return nil }
        let n = verses.count
        return verses[(day.epoch % n + n) % n]
    }

    public func reference(arabic: Bool) -> String {
        let ayat = to > from ? "\(from)–\(to)" : "\(from)"
        return arabic
            ? "\(SurahNames.arabic[surah]) · \(ayat.arabicIndic)"
            : "\(SurahNames.english[surah]) \(surah):\(ayat)"
    }
}

public extension String {
    /// Western digits as Arabic-Indic ones; everything else as it is.
    var arabicIndic: String {
        String(String.UnicodeScalarView(unicodeScalars.map {
            ("0"..."9").contains($0) ? Unicode.Scalar($0.value - 0x30 + 0x660)! : $0
        }))
    }
}
