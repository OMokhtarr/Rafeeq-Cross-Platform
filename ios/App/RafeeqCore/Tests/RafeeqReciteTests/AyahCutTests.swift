import XCTest
@testable import RafeeqRecite

final class AyahCutTests: XCTestCase {
    private var cut = AyahCut()

    func testTheAyahTheSessionStartsOnIsNotCut() {
        XCTAssertFalse(cut.isDue(ayah: 0, begun: false))
    }

    func testCutsOnceWhenTheReciterReachesANewAyah() {
        XCTAssertTrue(cut.isDue(ayah: 1, begun: false))
        // The next partial is graded from the same baseline, and says so again.
        XCTAssertFalse(cut.isDue(ayah: 1, begun: false))
        XCTAssertTrue(cut.isDue(ayah: 2, begun: false))
    }

    func testNeverCutsInsideAnAyahAlreadyBegun() {
        XCTAssertFalse(cut.isDue(ayah: 1, begun: true))
        XCTAssertTrue(cut.isDue(ayah: 2, begun: false))
    }

    func testAPartialThatTakesAnAyahBackDoesNotCutItAgain() {
        XCTAssertTrue(cut.isDue(ayah: 1, begun: false))
        XCTAssertFalse(cut.isDue(ayah: 0, begun: true))
        XCTAssertFalse(cut.isDue(ayah: 1, begun: false))
    }
}
