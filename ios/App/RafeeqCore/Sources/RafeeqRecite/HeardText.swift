import Foundation

/// The start of a take: `runs` whole runs of one letter, then `rest` letters of
/// the next run.
struct HeardPrefix: Equatable {
    static let none = HeardPrefix(runs: 0, rest: 0)

    let runs: Int
    let rest: Int
}

/// Cuts from a take what came before the recitation. It is measured on a
/// partial and cut from later partials and from the take's final, and Tasmee
/// does not write the two alike: a final also carries signs, and a madd in it is
/// as long as it was held. So a prefix is counted in runs of the same letter,
/// not in characters. The twin of Android's HeardText.kt.
///
/// Letters are Unicode scalars: a Swift Character would swallow the vowel signs.
enum HeardText {
    private typealias Scalars = [Unicode.Scalar]

    /// Began in quiet, no qalqalah, no ghunnah: signs only a final has.
    private static let signs: Set<Unicode.Scalar> = ["\u{06DF}", "\u{06E0}", "\u{06E1}"]

    /// How many letters `text` has. Vowel signs count; whitespace and Tasmee's
    /// own signs do not.
    static func letterCount(_ text: String) -> Int { text.unicodeScalars.filter(isLetter).count }

    /// The first `letters` letters of `text`; all of it when it has fewer.
    static func prefix(_ text: String, _ letters: Int) -> HeardPrefix {
        let heard = Scalars(text.unicodeScalars.filter(isLetter))
        let n = min(letters, heard.count)
        if n <= 0 { return .none }
        let runs = (0..<n).filter { $0 == 0 || heard[$0] != heard[$0 - 1] }.count
        if n == heard.count || heard[n] != heard[n - 1] { return HeardPrefix(runs: runs, rest: 0) }
        var start = n - 1
        while start > 0, heard[start - 1] == heard[n - 1] { start -= 1 }
        return HeardPrefix(runs: runs - 1, rest: n - start)
    }

    /// `text` without `prefix`. The last letter of a run the prefix ends inside
    /// is kept: the run is shared (a basmala's م before a م), and what follows
    /// needs its letter.
    static func drop(_ text: String, _ prefix: HeardPrefix) -> String {
        if prefix == .none { return text }
        let heard = Scalars(text.unicodeScalars.filter { !$0.properties.isWhitespace })
        var at = skipSigns(heard, 0)
        for _ in 0..<prefix.runs { at = runEnd(heard, at) }
        let shared = heard[at..<runEnd(heard, at)].filter(isLetter).count
        for _ in 0..<max(0, min(prefix.rest, shared - 1)) { at = skipSigns(heard, at + 1) }
        var left = String.UnicodeScalarView()
        left.append(contentsOf: heard[at...])
        return String(left)
    }

    /// The end of the run at `from`, with the signs in and after it.
    private static func runEnd(_ text: Scalars, _ from: Int) -> Int {
        var at = from
        while at < text.count, text[at] == text[from] || signs.contains(text[at]) { at += 1 }
        return at
    }

    private static func skipSigns(_ text: Scalars, _ from: Int) -> Int {
        var at = from
        while at < text.count, signs.contains(text[at]) { at += 1 }
        return at
    }

    private static func isLetter(_ scalar: Unicode.Scalar) -> Bool {
        !scalar.properties.isWhitespace && !signs.contains(scalar)
    }
}
