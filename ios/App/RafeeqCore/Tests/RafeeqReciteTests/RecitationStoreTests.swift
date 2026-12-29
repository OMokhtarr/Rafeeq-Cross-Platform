import XCTest
@testable import RafeeqRecite

final class RecitationStoreTests: XCTestCase {
    private let files = FileManager.default
    private var folder: URL!
    private var unsaved: URL!
    private var saved: URL!
    private var store: RecitationStore!
    private let id = UUID().uuidString

    override func setUpWithError() throws {
        folder = files.temporaryDirectory.appendingPathComponent("store-\(UUID())")
        unsaved = folder.appendingPathComponent("cache/recitations")
        saved = folder.appendingPathComponent("files/recitations")
        store = RecitationStore(unsaved: unsaved, saved: saved)
    }

    override func tearDown() { try? files.removeItem(at: folder) }

    @discardableResult
    private func recorded(_ id: String, _ type: String = "m4a") throws -> URL {
        try files.createDirectory(at: unsaved, withIntermediateDirectories: true)
        let sound = unsaved.appendingPathComponent("\(id).\(type)")
        try Data("sound".utf8).write(to: sound)
        return sound
    }

    private func names(_ folder: URL) -> [String] { (try? files.contentsOfDirectory(atPath: folder.path)) ?? [] }

    func testSavesTheSoundWithItsDetails() throws {
        let sound = try recorded(id)
        try store.save(id, details: "{\"id\":\"\(id)\"}")
        XCTAssertEqual(store.list(), ["{\"id\":\"\(id)\"}"])
        XCTAssertFalse(files.fileExists(atPath: sound.path))
        let kept = try XCTUnwrap(store.sound(id))
        XCTAssertEqual(kept.path, saved.appendingPathComponent("\(id).m4a").path)
        XCTAssertEqual(try String(contentsOf: kept, encoding: .utf8), "sound")
    }

    /// A recording never leaves the phone, so not in a backup either.
    func testSavedRecordingsAreNotBackedUp() throws {
        try recorded(id)
        try store.save(id, details: "{}")
        XCTAssertEqual(try saved.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup, true)
    }

    func testFindsASoundThatIsNotSavedYet() throws {
        let sound = try recorded(id)
        XCTAssertEqual(try store.sound(id)?.path, sound.path)
        XCTAssertNil(try store.sound(UUID().uuidString))
    }

    func testDeletingLeavesNothingBehind() throws {
        try recorded(id)
        try store.save(id, details: "{}")
        try store.delete(id)
        XCTAssertEqual(store.list(), [])
        XCTAssertEqual(names(saved), [])
        XCTAssertEqual(names(unsaved), [])
    }

    func testAFailedSaveKeepsTheUnsavedSound() throws {
        let sound = try recorded(id)
        // A file where the folder should be: nothing can be written in it.
        try files.createDirectory(at: saved.deletingLastPathComponent(), withIntermediateDirectories: true)
        try Data("in the way".utf8).write(to: saved)
        XCTAssertThrowsError(try store.save(id, details: "{}"))
        XCTAssertTrue(files.fileExists(atPath: sound.path))
    }

    func testSavingWithoutASoundFailsAndLeavesNoDetails() {
        XCTAssertThrowsError(try store.save(id, details: "{}"))
        XCTAssertEqual(names(saved), [])
    }

    func testHalfARecitationIsNotListedAndIsRemoved() throws {
        try files.createDirectory(at: saved, withIntermediateDirectories: true)
        try Data("{}".utf8).write(to: saved.appendingPathComponent("\(id).json"))
        try Data("sound".utf8).write(to: saved.appendingPathComponent("\(UUID()).m4a"))
        XCTAssertEqual(store.list(), [])
        XCTAssertEqual(names(saved), [])
    }

    func testClearingTheUnsavedLeavesTheSaved() throws {
        try recorded(id)
        try store.save(id, details: "{}")
        try recorded(UUID().uuidString, "pcm")
        store.clearUnsaved()
        XCTAssertEqual(names(unsaved), [])
        XCTAssertEqual(store.list().count, 1)
    }

    func testDiscardingRemovesOneUnsavedRecording() throws {
        try recorded(id)
        try recorded(id, "pcm")
        let other = try recorded(UUID().uuidString)
        try store.discard(id)
        XCTAssertEqual(names(unsaved), [other.lastPathComponent])
    }

    func testRefusesAnIdThatIsNoRecording() {
        for bad in ["../x", "", "a/b", "\(id)/.."] {
            XCTAssertThrowsError(try store.delete(bad))
            XCTAssertThrowsError(try store.save(bad, details: "{}"))
            XCTAssertThrowsError(try store.sound(bad))
        }
    }
}
