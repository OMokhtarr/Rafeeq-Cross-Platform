import XCTest
@testable import RafeeqRecite

final class StallWatchTests: XCTestCase {
    private var watch = StallWatch()

    func testStallsOnceEnoughIsHeardWithNoNewWord() {
        watch.heard(StallWatch.limit - 1)
        XCTAssertFalse(watch.isStalled)
        watch.heard(StallWatch.limit)
        XCTAssertTrue(watch.isStalled)
    }

    func testAHeldMaddIsNoStall() {
        for _ in 0..<100 { watch.heard(10) }
        XCTAssertFalse(watch.isStalled)
    }

    func testAPlacedWordStartsTheCountAgain() {
        watch.heard(30)
        watch.placed()
        XCTAssertEqual(watch.placedAt, 30)
        watch.heard(60)
        XCTAssertFalse(watch.isStalled)
        watch.heard(70)
        XCTAssertTrue(watch.isStalled)
    }

    func testCountsAcrossTakes() {
        watch.heard(25)
        watch.takeEnded()
        XCTAssertEqual(watch.placedAt, 0)
        watch.heard(15)
        XCTAssertTrue(watch.isStalled)
    }

    func testANewSessionHasPlacedNothingYet() {
        watch.placed()
        XCTAssertTrue(watch.hasPlaced)
        watch.sessionBegan()
        XCTAssertFalse(watch.hasPlaced)
    }
}
