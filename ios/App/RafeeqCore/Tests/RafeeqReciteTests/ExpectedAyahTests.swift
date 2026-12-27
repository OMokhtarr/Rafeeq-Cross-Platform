import XCTest
@testable import RafeeqRecite

/// The same cases as Android's ExpectedAyahTest.kt.
final class ExpectedAyahTests: XCTestCase {
    private var told: [[Int]] = []
    private lazy var expected = ExpectedAyah { [unowned self] surah, ayah in self.told.append([surah, ayah]) }

    func testTellsTheEngineOnlyWhenTheAyahChanges() {
        expected.at(2, 5)
        expected.at(2, 5)
        expected.at(2, 6)
        XCTAssertEqual(told, [[2, 5], [2, 6]])
    }

    func testKeepsStillAfterLosingThePlaceUntilTheTakeEnds() {
        expected.at(67, 4)
        expected.lost()
        expected.at(67, 3)
        expected.at(67, 4)
        XCTAssertEqual(told, [[67, 4], [0, 0]])
        expected.takeEnded()
        expected.at(67, 5)
        XCTAssertEqual(told, [[67, 4], [0, 0], [67, 4], [67, 5]])
    }

    func testATakeThatEndsWithThePlaceStillLostTellsNothing() {
        expected.at(67, 4)
        expected.lost()
        expected.takeEnded()
        XCTAssertEqual(told, [[67, 4], [0, 0]])
        expected.at(67, 3)
        XCTAssertEqual(told.last, [67, 3])
    }

    func testTellsANewRunThatNothingIsKnown() {
        expected.unknown()
        XCTAssertEqual(told, [[0, 0]])
    }
}
