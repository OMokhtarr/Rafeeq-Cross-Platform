import TasmeeEngine
import XCTest
@testable import RafeeqRecite

/// The same cases as Android's TasmeeNotesTest.kt.
final class TasmeeNotesTests: XCTestCase {
    private func w(
        _ ayah: Int, _ index: Int, _ status: WordMatchStatus, _ reason: MistakeReason = .none
    ) -> TasmeeWindow.Word {
        TasmeeWindow.Word(ayah: ayah, index: index, status: status, reason: reason)
    }

    private func short(_ notes: [ReciteNote]) -> [String] {
        notes.map { "\($0.ayah):\($0.word)=\($0.reason ?? "null")" }
    }

    func testReportsJudgedWordsOnce() {
        var notes = TasmeeNotes(surah: 2)
        let words = [w(5, 0, .correct), w(5, 1, .harakat, .ghunnah), w(5, 2, .pending)]
        XCTAssertEqual(short(notes.update(words, cutAt: nil)), ["5:0=null", "5:1=ghunnah"])
        XCTAssertEqual(short(notes.update(words, cutAt: nil)), [])
    }

    func testAWordReadAgainProperlyClearsItsNote() {
        var notes = TasmeeNotes(surah: 2)
        _ = notes.update([w(5, 0, .harakat, .madd)], cutAt: nil)
        XCTAssertEqual(short(notes.update([w(5, 0, .correct)], cutAt: nil)), ["5:0=null"])
    }

    func testAWrongWordHasNoNote() {
        var notes = TasmeeNotes(surah: 2)
        XCTAssertEqual(short(notes.update([w(5, 0, .wrong)], cutAt: nil)), ["5:0=null"])
    }

    func testLeavesOutWhatARelocationLeavesOut() {
        var notes = TasmeeNotes(surah: 2)
        let words = [
            w(5, 0, .harakat, .vowel), w(5, 1, .wrong), w(5, 2, .harakat, .madd), w(6, 0, .harakat, .qalqalah),
        ]
        XCTAssertEqual(short(notes.update(words, cutAt: TasmeeWindow.Place(ayah: 5, index: 1))), ["5:0=vowel"])
    }

    func testNamesItsSurah() {
        var notes = TasmeeNotes(surah: 2)
        XCTAssertEqual(notes.update([w(5, 0, .correct)], cutAt: nil).map(\.surah), [2])
    }
}
