import AVFoundation
import TasmeeEngine
import XCTest
@testable import RafeeqRecite

final class RecitationSoundTests: XCTestCase {
    private var folder: URL!

    override func setUpWithError() throws {
        folder = FileManager.default.temporaryDirectory.appendingPathComponent("sound-\(UUID())")
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    }

    override func tearDown() { try? FileManager.default.removeItem(at: folder) }

    /// A 440 Hz tone as the engine writes it.
    private func tone(_ seconds: Int, to url: URL) throws {
        let samples = (0..<seconds * 16_000).map { i -> Int16 in
            Int16(8_000 * sin(2 * Double.pi * 440 * Double(i) / 16_000)).littleEndian
        }
        try samples.withUnsafeBytes { Data($0) }.write(to: url)
    }

    private func size(_ url: URL) throws -> Int { try XCTUnwrap(url.resourceValues(forKeys: [.fileSizeKey]).fileSize) }

    func testMakesASmallSoundFileOfTheSameLength() throws {
        let pcm = folder.appendingPathComponent("a.pcm")
        try tone(3, to: pcm)
        XCTAssertEqual(RecitationSound.durationMs(pcm), 3_000)
        let raw = try size(pcm)

        let sound = try RecitationSound.make(pcm, in: folder, id: "a")
        XCTAssertEqual(sound.lastPathComponent, "a.m4a")
        XCTAssertFalse(FileManager.default.fileExists(atPath: pcm.path))
        XCTAssertLessThan(try size(sound), raw)
        let made = try AVAudioFile(forReading: sound)
        XCTAssertEqual(Double(made.length) / made.fileFormat.sampleRate, 3, accuracy: 0.2)
    }

    func testAMissingRecordingMakesNothing() {
        let pcm = folder.appendingPathComponent("b.pcm")
        XCTAssertEqual(RecitationSound.durationMs(pcm), 0)
        XCTAssertThrowsError(try RecitationSound.make(pcm, in: folder, id: "b"))
        XCTAssertFalse(FileManager.default.fileExists(atPath: folder.appendingPathComponent("b.m4a").path))
    }
}

/// What the plugin asks of a session's recording, with nothing said in it.
final class SessionRecorderTests: XCTestCase {
    private var folder: URL!
    private var store: RecitationStore!
    private var recorder: SessionRecorder!

    override func setUp() {
        folder = FileManager.default.temporaryDirectory.appendingPathComponent("recorder-\(UUID())")
        store = RecitationStore(unsaved: folder, saved: folder.appendingPathComponent("saved"))
        recorder = SessionRecorder(folder: folder, store: store)
    }

    override func tearDown() { try? FileManager.default.removeItem(at: folder) }

    private func finish() -> String? {
        let ended = expectation(description: "finished")
        var made: String?
        recorder.finish { id, _ in
            made = id
            ended.fulfill()
        }
        wait(for: [ended], timeout: 10)
        return made
    }

    func testAnEmptyRecordingIsNoRecording() {
        XCTAssertNotNil(recorder.begin())
        XCTAssertEqual(recorder.eventMs(), 0)
        XCTAssertNil(finish())
        XCTAssertNil(recorder.current)
        XCTAssertEqual(try FileManager.default.contentsOfDirectory(atPath: folder.path), [])
    }

    func testFinishingNothingGivesNothing() {
        XCTAssertNil(finish())
        XCTAssertNil(recorder.eventMs())
    }

    func testGoesOnInTheSameRecordingUntilANewOne() {
        let first = recorder.begin()
        XCTAssertTrue(recorder.current === first)
        let second = recorder.begin()
        XCTAssertFalse(second === first)
        XCTAssertTrue(recorder.current === second)
        recorder.discard()
        XCTAssertNil(recorder.current)
    }
}
