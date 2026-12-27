import TasmeeEngine

/// A word whose harakat or tajweed verdict changed, as the web code gets it.
/// `word` is Tasmee's own index; a nil `reason` clears an earlier note.
public struct ReciteNote: Equatable, Sendable {
    public let surah: Int
    public let ayah: Int
    public let word: Int
    /// vowel, madd, ghunnah or qalqalah.
    public let reason: String?
}

/// Which words' harakat and tajweed verdicts changed since the last final of
/// one Tasmee session. Unlike `TasmeeWindow` it looks at settled words too: the
/// engine grades an ayah again when it is read again from its start, and a word
/// now said right must lose its note. A word seen for the first time is always
/// reported, since an earlier session may have left a note on it. The twin of
/// Android's TasmeeNotes.kt.
struct TasmeeNotes {
    let surah: Int
    private var known: [TasmeeWindow.Place: MistakeReason] = [:]

    init(surah: Int) { self.surah = surah }

    /// `words` is the whole session as a final graded it. `cutAt` is the first
    /// word that a relocation leaves out, with every word after it.
    mutating func update(_ words: [TasmeeWindow.Word], cutAt: TasmeeWindow.Place?) -> [ReciteNote] {
        var changed: [ReciteNote] = []
        for word in words where !word.status.isUnjudged {
            if let cutAt, (word.ayah, word.index) >= (cutAt.ayah, cutAt.index) { continue }
            let reason = word.status == .harakat ? word.reason : MistakeReason.none
            let place = TasmeeWindow.Place(ayah: word.ayah, index: word.index)
            if let before = known[place], before == reason { continue }
            known[place] = reason
            changed.append(ReciteNote(surah: surah, ayah: word.ayah, word: word.index, reason: Self.code(reason)))
        }
        return changed
    }

    private static func code(_ reason: MistakeReason) -> String? {
        switch reason {
        case .none: return nil
        case .vowel: return "vowel"
        case .madd: return "madd"
        case .ghunnah: return "ghunnah"
        case .qalqalah: return "qalqalah"
        }
    }
}
