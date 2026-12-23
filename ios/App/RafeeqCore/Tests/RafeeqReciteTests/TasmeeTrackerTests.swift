import TasmeeEngine
import XCTest
@testable import RafeeqRecite

/// The tracker fed with the sounds the Quran is written in, as the recognizer
/// would write them, and once with a real recitation.
final class TasmeeTrackerTests: XCTestCase {
    private var sent: [(words: [ReciteWord], isFinal: Bool)] = []
    /// The words of every settled window, in order.
    private var settled: [ReciteWord] { sent.filter(\.isFinal).flatMap(\.words) }

    private static let quranText: URL = {
        var folder = URL(fileURLWithPath: #filePath)
        // This file, RafeeqReciteTests, Tests, RafeeqCore, App, ios.
        for _ in 0..<6 { folder.deleteLastPathComponent() }
        return folder.appendingPathComponent("public/data/quran-text.json")
    }()

    private func makeTracker(at hint: ReciteHint? = nil) throws -> TasmeeTracker {
        XCTAssertNotNil(TasmeePhonemeSpans.load())
        return TasmeeTracker(hint: hint, lastWords: [:], resetStream: {}) { [weak self] words, isFinal in
            self?.sent.append((words, isFinal))
        }
    }

    private func sounds(_ surah: Int, _ ayahs: ClosedRange<Int>) throws -> String {
        try ayahs.map { try XCTUnwrap(TasmeePhonemeSpans.get(sura: surah, ayah: $0)).phonemes }.joined()
    }

    private func places(_ words: [ReciteWord]) -> [String] { words.map { "\($0.surah):\($0.ayah):\($0.word)" } }

    private func wait(upTo seconds: TimeInterval = 10, until done: @escaping () -> Bool) {
        let end = Date().addingTimeInterval(seconds)
        while !done(), Date() < end { RunLoop.main.run(until: Date().addingTimeInterval(0.05)) }
    }

    func testFindsThePlaceAndGradesWhatWasHeardBeforeIt() throws {
        let tracker = try makeTracker()
        tracker.heardFinal(try sounds(1, 1...3))
        wait { !self.settled.isEmpty }

        XCTAssertEqual(settled.first.map { places([$0]) }, ["1:1:0"])
        XCTAssertGreaterThanOrEqual(settled.count, 9, "\(places(settled))")
        XCTAssertTrue(settled.allSatisfy(\.ok), "\(settled)")
    }

    func testStartsAtTheHintedWord() throws {
        let ayah = try XCTUnwrap(TasmeePhonemeSpans.get(sura: 2, ayah: 255))
        let letters = Array(ayah.phonemes.unicodeScalars)
        var heard = String.UnicodeScalarView()
        heard.append(contentsOf: letters[ayah.cuts[2]..<ayah.cuts[9]])
        let tracker = try makeTracker(at: ReciteHint(surah: 2, ayah: 255, word: 3))
        tracker.heardFinal(String(heard))

        XCTAssertEqual(settled.first.map { places([$0]) }, ["2:255:3"])
        XCTAssertGreaterThanOrEqual(settled.count, 5, "\(places(settled))")
        XCTAssertTrue(settled.allSatisfy(\.ok), "\(settled)")
    }

    func testGoesOnIntoTheNextSurah() throws {
        let tracker = try makeTracker(at: ReciteHint(surah: 112, ayah: 1, word: 0))
        tracker.heardFinal(try sounds(112, 1...4))
        XCTAssertEqual(settled.last.map { places([$0]) }, ["112:4:4"])

        tracker.heardFinal(try sounds(113, 1...3))
        XCTAssertEqual(settled.first { $0.surah == 113 }.map { places([$0]) }, ["113:1:0"])
        XCTAssertTrue(settled.allSatisfy(\.ok), "\(settled)")
    }

    func testNothingIsReportedAfterTheEnd() throws {
        let tracker = try makeTracker(at: ReciteHint(surah: 1, ayah: 1, word: 0))
        tracker.heardPartial(try sounds(1, 1...1))
        let before = sent.count
        XCTAssertGreaterThan(before, 0)
        tracker.end()
        tracker.heardFinal(try sounds(1, 1...2))
        wait(upTo: 0.6) { false }
        XCTAssertEqual(sent.count, before)
    }

    func testReadsTheLastWordOfEveryAyah() {
        let words = LastWords(file: Self.quranText).load()
        XCTAssertEqual(words.count, 6236)
        XCTAssertEqual(words["101:9"]?.unicodeScalars.contains("\u{0629}"), true) // هاوية
        XCTAssertEqual(LastWords(file: nil).load(), [:])
    }

    /// Al-Ikhlas from a real voice, found and followed without a hint. The
    /// recording is fetched by ios-compile.yml.
    func testFollowsARealRecitation() throws {
        guard let path = ProcessInfo.processInfo.environment["RECITATION"] else {
            throw XCTSkip("RECITATION is not set")
        }
        let reciter = TasmeeReciter(quranText: Self.quranText)
        var failure: TasmeeReciter.Failure?
        reciter.start(
            hint: nil, listen: { $0.feedTestWav(URL(fileURLWithPath: path)) },
            onWords: { self.sent.append(($0, $1)) }, onFailure: { failure = $0 })
        wait(upTo: 60) { failure != nil || self.settled.contains { $0.ayah == 4 && $0.word == 4 } }
        reciter.stop()

        XCTAssertNil(failure)
        XCTAssertEqual(places(settled), [
            "112:1:0", "112:1:1", "112:1:2", "112:1:3", "112:2:0", "112:2:1",
            "112:3:0", "112:3:1", "112:3:2", "112:3:3",
            "112:4:0", "112:4:1", "112:4:2", "112:4:3", "112:4:4",
        ])
        XCTAssertTrue(settled.allSatisfy(\.ok), "\(settled)")
    }
}
