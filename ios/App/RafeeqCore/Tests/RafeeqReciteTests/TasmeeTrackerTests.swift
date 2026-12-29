import AVFoundation
import TasmeeEngine
import XCTest
@testable import RafeeqRecite

/// The tracker fed with the sounds the Quran is written in, as the recognizer
/// would write them, and once with a real recitation.
final class TasmeeTrackerTests: XCTestCase {
    private var sent: [(words: [ReciteWord], isFinal: Bool)] = []
    private var notes: [ReciteNote] = []
    /// What the engine was told to expect, as [surah, ayah].
    private var expected: [[Int]] = []
    /// How often the engine was told to end its take.
    private var cuts = 0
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
        return TasmeeTracker(
            hint: hint, lastWords: [:], resetStream: { [weak self] in self?.cuts += 1 },
            expect: { [weak self] surah, ayah in self?.expected.append([surah, ayah]) },
            onWords: { [weak self] words, isFinal, changed in
                self?.sent.append((words, isFinal))
                self?.notes += changed
            })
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

    /// A basmala is measured on a partial and cut from the final, which starts with
    /// a sign and holds its madds for as long as they were heard: longer or shorter.
    func testCutsAFinalAsItsPartialWasMeasured() throws {
        let basmala = try sounds(1, 1...1)
        let ayahs = try sounds(112, 1...2)
        for held in [1, 8] {
            sent = []
            let tracker = try makeTracker()
            tracker.heardPartial(basmala + ayahs)
            wait { self.sent.contains { $0.words.contains { $0.surah == 112 } } }
            tracker.heardFinal("\u{06DF}" + holdingMadds(of: basmala, for: held) + ayahs)

            XCTAssertEqual(settled.first.map { places([$0]) }, ["112:1:0"], "held for \(held)")
            XCTAssertGreaterThanOrEqual(settled.count, 5, "\(places(settled))")
            XCTAssertTrue(settled.allSatisfy(\.ok), "\(settled)")
            tracker.end()
        }
    }

    /// `sounds` with every madd written `letters` long.
    private func holdingMadds(of sounds: String, for letters: Int) -> String {
        let madds: Set<Unicode.Scalar> = ["\u{0627}", "\u{06E5}", "\u{06E6}"]
        var held = String.UnicodeScalarView()
        var last: Unicode.Scalar?
        for letter in sounds.unicodeScalars {
            if !madds.contains(letter) {
                held.append(letter)
            } else if letter != last {
                held.append(contentsOf: repeatElement(letter, count: letters))
            }
            last = letter
        }
        return String(held)
    }

    /// No final comes while the reciter does not pause, so the partial alone must do.
    func testFollowsAJumpWithoutAPause() throws {
        let tracker = try makeTracker(at: ReciteHint(surah: 67, ayah: 1, word: 0))
        let start = try sounds(67, 1...1)
        tracker.heardPartial(start)
        XCTAssertEqual(sent.last?.words.last?.ayah, 1)

        var heard = String.UnicodeScalarView(start.unicodeScalars)
        for letter in try sounds(67, 20...21).unicodeScalars {
            heard.append(letter)
            if heard.count % 5 != 0 { continue }
            tracker.heardPartial(String(heard))
            // The detectors search off the main queue.
            wait(upTo: 0.05) { false }
        }
        wait { self.sent.last?.words.last?.ayah == 21 }
        XCTAssertEqual(sent.last?.words.last.map { [$0.surah, $0.ayah] }, [67, 21])
        tracker.end()
    }

    func testExpectsTheHintedAyah() throws {
        let tracker = try makeTracker(at: ReciteHint(surah: 2, ayah: 255, word: 3))
        XCTAssertEqual(expected.last, [2, 255])
        tracker.end()
    }

    func testExpectsNothingUntilThePlaceIsFound() throws {
        let tracker = try makeTracker()
        XCTAssertEqual(expected, [[0, 0]])
        tracker.heardFinal(try sounds(1, 1...3))
        wait { !self.settled.isEmpty }
        XCTAssertEqual(expected.last?.first, 1)
    }

    func testCutsTheTakeOnceAtTheEndOfAnAyah() throws {
        let tracker = try makeTracker(at: ReciteHint(surah: 112, ayah: 1, word: 0))
        let ayah = try sounds(112, 1...1)
        tracker.heardPartial(ayah)
        wait { self.cuts > 0 }
        XCTAssertEqual(cuts, 1)
        tracker.heardPartial(ayah)
        wait(upTo: 0.6) { false }
        XCTAssertEqual(cuts, 1)
        tracker.end()
    }

    func testExpectsTheNextSurah() throws {
        let tracker = try makeTracker(at: ReciteHint(surah: 112, ayah: 1, word: 0))
        tracker.heardFinal(try sounds(112, 1...4))
        XCTAssertEqual(expected.last, [113, 1])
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

    /// Starts on the recording and waits for the first settled words.
    private func reciteAlIkhlas() throws -> TasmeeReciter {
        guard let path = ProcessInfo.processInfo.environment["RECITATION"] else {
            throw XCTSkip("RECITATION is not set")
        }
        let reciter = TasmeeReciter(quranText: Self.quranText)
        reciter.start(
            hint: ReciteHint(surah: 112, ayah: 1, word: 0),
            listen: { $0.feedTestWav(URL(fileURLWithPath: path)) },
            onWords: { words, isFinal, _ in self.sent.append((words, isFinal)) },
            onFailure: { XCTFail("\($0)") })
        wait(upTo: 60) { !self.settled.isEmpty }
        XCTAssertFalse(settled.isEmpty)
        return reciter
    }

    func testFinishGradesTheLastPhrase() throws {
        let reciter = try reciteAlIkhlas()
        // Into the next phrase, so that something is still being heard.
        let before = sent.count
        wait { self.sent.dropFirst(before).last?.isFinal == false }
        let finals = sent.filter(\.isFinal).count
        var done = 0
        reciter.finish { done += 1 }
        XCTAssertEqual(done, 0)
        wait(upTo: 2.5) { done > 0 }
        XCTAssertEqual(done, 1)
        XCTAssertGreaterThan(sent.filter(\.isFinal).count, finals)

        let after = sent.count
        wait(upTo: 1) { false }
        XCTAssertEqual(sent.count, after)
        XCTAssertEqual(done, 1)
    }

    func testStopReleasesAWaitingFinish() throws {
        let reciter = try reciteAlIkhlas()
        var done = 0
        reciter.finish { done += 1 }
        reciter.stop()
        XCTAssertEqual(done, 1)
        let after = sent.count
        wait(upTo: 2) { false }
        XCTAssertEqual(sent.count, after)
        XCTAssertEqual(done, 1)
    }

    func testFinishWithNothingRunning() {
        var done = 0
        TasmeeReciter(quranText: nil).finish { done += 1 }
        XCTAssertEqual(done, 1)
    }

    /// Al-Ikhlas from a real voice, found and followed without a hint, and
    /// recorded. The recitation is fetched by ios-compile.yml.
    func testFollowsARealRecitation() throws {
        guard let path = ProcessInfo.processInfo.environment["RECITATION"] else {
            throw XCTSkip("RECITATION is not set")
        }
        let reciter = TasmeeReciter(quranText: Self.quranText)
        var failure: TasmeeReciter.Failure?
        let clip = try AVAudioFile(forReading: URL(fileURLWithPath: path))
        let pcm = FileManager.default.temporaryDirectory.appendingPathComponent("\(UUID()).pcm")
        defer { try? FileManager.default.removeItem(at: pcm) }
        let recording = try TasmeeRecording(url: pcm)
        /// Where in the recording each event was heard, in samples.
        var heardAt: [Int64] = []
        reciter.start(
            hint: nil, listen: { $0.feedTestWav(URL(fileURLWithPath: path)) }, recording: recording,
            onWords: { words, isFinal, changed in
                self.sent.append((words, isFinal))
                self.notes += changed
                heardAt.append(recording.eventSample)
            },
            onFailure: { failure = $0 })
        wait(upTo: 60) { failure != nil || self.settled.contains { $0.ayah == 4 && $0.word == 4 } }
        // The last word can settle before the clip has ended.
        let halfASecond = Int64(TasmeeRecording.rate / 2)
        wait(upTo: 5) { recording.samples >= clip.length - halfASecond }
        reciter.stop()

        XCTAssertNil(failure)
        XCTAssertEqual(places(settled), [
            "112:1:0", "112:1:1", "112:1:2", "112:1:3", "112:2:0", "112:2:1",
            "112:3:0", "112:3:1", "112:3:2", "112:3:3",
            "112:4:0", "112:4:1", "112:4:2", "112:4:3", "112:4:4",
        ])
        XCTAssertTrue(settled.allSatisfy(\.ok), "\(settled)")
        // A master reciter: every note would be a false one.
        XCTAssertEqual(notes.filter { $0.reason != nil }, [])

        recording.close()
        let recorded = Double(RecitationSound.durationMs(pcm)) / 1_000
        XCTAssertEqual(recorded, Double(clip.length) / clip.fileFormat.sampleRate, accuracy: 0.5)
        XCTAssertEqual(heardAt, heardAt.sorted())
        XCTAssertGreaterThan(heardAt.last ?? 0, 0)
    }
}
