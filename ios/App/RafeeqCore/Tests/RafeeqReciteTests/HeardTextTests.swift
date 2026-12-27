import XCTest
@testable import RafeeqRecite

/// The same cases as Android's HeardTextTest.kt. Compared by scalars: Swift
/// calls two strings equal when only their signs are ordered differently.
final class HeardTextTests: XCTestCase {
    /// What is left of `final` once the first `letters` letters of `partial` are cut from it.
    private func cut(_ partial: String, _ letters: Int, _ final: String) -> [Unicode.Scalar] {
        scalars(HeardText.drop(final, HeardText.prefix(partial, letters)))
    }

    private func scalars(_ text: String) -> [Unicode.Scalar] { Array(text.unicodeScalars) }

    func testNothingToDropLeavesTheTextAlone() {
        XCTAssertEqual(scalars(HeardText.drop("\u{06DF}قُل هُوَ", .none)), scalars("\u{06DF}قُل هُوَ"))
    }

    func testIgnoresTheSignsOfAFinal() {
        XCTAssertEqual(cut("ءِننقُل", 4, "\u{06DF}ءِنن\u{06E1}قُل"), scalars("قُل"))
    }

    func testIgnoresHowLongAMaddWasMeasured() {
        XCTAssertEqual(cut("هَااقُل", 4, "هَااااقُل"), scalars("قُل"))
        XCTAssertEqual(cut("هَااااقُل", 6, "هَااقُل"), scalars("قُل"))
    }

    func testKeepsTheAyahsLetterInASharedRun() {
        XCTAssertEqual(cut("رِممَا", 3, "رِممَا"), scalars("مَا"))
        XCTAssertEqual(cut("رِممَا", 3, "رِمَا"), scalars("مَا"))
    }

    func testKeepsTheSignsOfWhatIsLeft() {
        XCTAssertEqual(cut("قُلننب", 3, "قُلنن\u{06E1}ب\u{06E0}"), scalars("نن\u{06E1}ب\u{06E0}"))
    }

    func testIgnoresWhitespace() {
        XCTAssertEqual(cut("ءِن نقُل", 4, "ءِ ننقُ ل"), scalars("قُل"))
    }

    func testCountsLettersOnly() {
        XCTAssertEqual(HeardText.letterCount("\u{06DF}قُ ل\u{06E0}"), 3)
        XCTAssertEqual(cut("قُل", 9, "قُل"), [])
    }
}
