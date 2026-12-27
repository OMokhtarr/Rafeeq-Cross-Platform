import TasmeeEngine
import XCTest
@testable import RafeeqRecite

/// The same cases as Android's TasmeeWindowTest.kt.
final class TasmeeWindowTests: XCTestCase {
    private func w(_ ayah: Int, _ index: Int, _ status: WordMatchStatus, _ spoken: String = "") -> TasmeeWindow.Word {
        TasmeeWindow.Word(ayah: ayah, index: index, status: status, spoken: spoken)
    }

    func testSendsJudgedWordsInOrder() {
        var window = TasmeeWindow(surah: 1)
        let update = window.update(
            [w(2, 0, .correct), w(2, 1, .harakat, "لِلَّهَ"), w(2, 2, .wrong, "لله"), w(2, 3, .pending)], isFinal: false)

        XCTAssertEqual(update.window.map(\.word), [0, 1, 2])
        XCTAssertEqual(update.window.map(\.ok), [true, true, false])
        XCTAssertEqual(update.window.map(\.surah), [1, 1, 1])
        XCTAssertEqual(update.window.map(\.ayah), [2, 2, 2])
        XCTAssertEqual(update.window[2].heard, "لله")
        XCTAssertFalse(update.isFinal)
        XCTAssertFalse(update.relocate)
    }

    func testCurrentWordIsNotSent() {
        var window = TasmeeWindow(surah: 1)
        let update = window.update([w(1, 0, .correct), w(1, 1, .current), w(1, 2, .pending)], isFinal: false)
        XCTAssertEqual(update.window.map(\.word), [0])
    }

    func testFinalStartsANewWindow() {
        var window = TasmeeWindow(surah: 2)
        let first = window.update([w(5, 0, .correct), w(5, 1, .correct), w(5, 2, .pending)], isFinal: true)
        XCTAssertTrue(first.isFinal)
        XCTAssertEqual(first.window.map(\.word), [0, 1])

        // The session as the next take grades it: the settled words are still in it.
        let next = window.update(
            [w(5, 0, .correct), w(5, 1, .correct), w(5, 2, .correct), w(6, 0, .wrong, "قال"), w(6, 1, .pending)],
            isFinal: false)
        XCTAssertEqual(next.window.map { [$0.ayah, $0.word] }, [[5, 2], [6, 0]])
        XCTAssertFalse(next.isFinal)
    }

    func testAnInterimDoesNotMoveTheWindow() {
        var window = TasmeeWindow(surah: 1)
        _ = window.update([w(1, 0, .correct), w(1, 1, .pending)], isFinal: false)
        let again = window.update([w(1, 0, .correct), w(1, 1, .correct)], isFinal: false)
        XCTAssertEqual(again.window.map(\.word), [0, 1])
    }

    func testThreeWrongInARowAsksToRelocate() {
        var lost = TasmeeWindow(surah: 1)
        let relocating = lost.update(
            [w(3, 0, .correct), w(3, 1, .wrong, "a"), w(3, 2, .wrong, "b"), w(3, 3, .wrong, "c")], isFinal: false)
        XCTAssertTrue(relocating.relocate)
        XCTAssertTrue(relocating.isFinal)
        // The wrong run is most likely a repeated ayah graded against the next one: not sent.
        XCTAssertEqual(relocating.window.map(\.word), [0])

        var following = TasmeeWindow(surah: 1)
        let staying = following.update(
            [w(3, 0, .wrong, "a"), w(3, 1, .correct), w(3, 2, .wrong, "b"), w(3, 3, .wrong, "c")], isFinal: false)
        XCTAssertFalse(staying.relocate)
        XCTAssertFalse(staying.isFinal)
    }

    func testAWrongRunCarriesAcrossAFinal() {
        var window = TasmeeWindow(surah: 1)
        _ = window.update([w(4, 0, .correct), w(4, 1, .wrong, "a"), w(4, 2, .wrong, "b")], isFinal: true)
        let next = window.update(
            [w(4, 0, .correct), w(4, 1, .wrong, "a"), w(4, 2, .wrong, "b"), w(4, 3, .wrong, "c")], isFinal: false)
        XCTAssertTrue(next.relocate)
        XCTAssertEqual(next.window, [])
    }

    func testRelocationDropsTheWrongRunAndWhatFollowsIt() {
        var window = TasmeeWindow(surah: 1)
        let update = window.update(
            [
                w(7, 0, .correct), w(7, 1, .harakat, "x"), w(7, 2, .wrong, "a"), w(7, 3, .wrong, "b"),
                w(7, 4, .wrong, "c"), w(7, 5, .wrong, "d"), w(7, 6, .correct),
            ], isFinal: false)
        XCTAssertTrue(update.relocate)
        XCTAssertTrue(update.isFinal)
        XCTAssertEqual(update.window.map(\.word), [0, 1])
    }

    func testNamesTheFirstWordARelocationLeavesOut() {
        var window = TasmeeWindow(surah: 1)
        let lost = window.update(
            [w(2, 3, .correct), w(3, 1, .wrong, "a"), w(3, 2, .wrong, "b"), w(3, 3, .wrong, "c")], isFinal: false)
        XCTAssertEqual(lost.cutAt, TasmeeWindow.Place(ayah: 3, index: 1))

        var other = TasmeeWindow(surah: 1)
        XCTAssertNil(other.update([w(2, 3, .correct)], isFinal: true).cutAt)
    }

    func testWrongWithNothingHeard() {
        var window = TasmeeWindow(surah: 1)
        let update = window.update([w(1, 0, .wrong), w(1, 1, .wrong, "  ")], isFinal: false)
        XCTAssertEqual(update.window.map(\.heard), [nil, nil])
        XCTAssertFalse(update.window[0].ok)
    }
}
