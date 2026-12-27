import Foundation
import TasmeeEngine

/// Where the reciter is expected to start. `word` is Tasmee's own 0-based word.
public struct ReciteHint: Equatable, Sendable {
    public let surah: Int
    public let ayah: Int
    public let word: Int

    public init?(surah: Int, ayah: Int, word: Int) {
        guard (1...114).contains(surah), ayah >= 1, word >= 0 else { return nil }
        self.surah = surah
        self.ayah = ayah
        self.word = word
    }
}

/// A word placed in the Quran, as the web code gets it. `word` is Tasmee's own index.
public struct ReciteWord: Equatable, Sendable {
    public let surah: Int
    public let ayah: Int
    public let word: Int
    public let ok: Bool
    /// What was said, when it differs.
    public let heard: String?
}

/// Turns graded Tasmee sessions into the windows the web code expects: an
/// interim is a cumulative revision of the current window, and a final settles
/// it. The twin of Android's TasmeeWindow.kt; change both together.
///
/// A window holds the words judged after the last word of the previous final,
/// in session order. Words not judged yet are not sent.
///
/// Tasmee grades forward and cannot follow a reciter who repeats an ayah or
/// jumps: it marks what it hears wrong against the ayah it expected.
/// `relocateAfter` wrong words in a row (counted across finals) end the window
/// as a final and ask for the place to be found again. That final leaves out
/// the wrong run and every word after it: a repeated ayah is the usual cause,
/// and those words would be false mistakes.
struct TasmeeWindow {
    struct Word: Equatable {
        let ayah: Int
        let index: Int
        let status: WordMatchStatus
        var spoken = ""
        /// Why the word is harakat.
        var reason = MistakeReason.none
    }

    struct Place: Hashable {
        let ayah: Int
        let index: Int
    }

    struct Update: Equatable {
        let window: [ReciteWord]
        let isFinal: Bool
        let relocate: Bool
        /// The first word a relocation leaves out.
        let cutAt: Place?
    }

    /// Wrong words in a row that mean the reciter is no longer where Tasmee thinks.
    static let relocateAfter = 3

    let surah: Int
    /// The last word of the previous final.
    private var settled: (ayah: Int, index: Int)?
    /// Wrong words in a row at the end of the previous final.
    private var wrongRun = 0

    init(surah: Int) { self.surah = surah }

    /// `words` is the whole session as graded now, in session order.
    mutating func update(_ words: [Word], isFinal: Bool) -> Update {
        let judged = words.filter { !$0.status.isUnjudged && isAfterSettled($0) }
        var run = wrongRun
        /// Where the wrong run that asks to relocate starts in `judged`.
        var cut: Int?
        for (i, word) in judged.enumerated() {
            run = word.status == .wrong ? run + 1 : 0
            if run >= Self.relocateAfter, cut == nil { cut = max(0, i - run + 1) }
        }
        let relocate = cut != nil
        let settles = isFinal || relocate
        if settles {
            if let last = judged.last { settled = (last.ayah, last.index) }
            wrongRun = relocate ? 0 : run
        }
        let window = judged.prefix(cut ?? judged.count).map { word -> ReciteWord in
            let heard = word.spoken.trimmingCharacters(in: .whitespacesAndNewlines)
            return ReciteWord(
                surah: surah, ayah: word.ayah, word: word.index, ok: word.status != .wrong,
                heard: heard.isEmpty ? nil : heard)
        }
        let cutAt = cut.map { Place(ayah: judged[$0].ayah, index: judged[$0].index) }
        return Update(window: window, isFinal: settles, relocate: relocate, cutAt: cutAt)
    }

    private func isAfterSettled(_ word: Word) -> Bool {
        guard let settled else { return true }
        return (word.ayah, word.index) > (settled.ayah, settled.index)
    }
}
