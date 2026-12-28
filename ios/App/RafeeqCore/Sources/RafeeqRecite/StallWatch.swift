/// Notices that the reciter is being heard while no new word is placed. Inside
/// a take the engine places nothing past a stretch it cannot match, and a take
/// ends only at a pause: a reciter who went back, skipped, or ran one long ayah
/// into the next was not followed until they stopped.
///
/// It counts letters heard, not time, so a held madd is no stall. One per run.
/// The twin of Android's StallWatch.kt.
struct StallWatch {
    /// Vowels count, so about six words. See StallWatch.kt for how it was chosen.
    static let limit = 40

    /// Letters the open take had when last heard.
    private var inTake = 0
    private var sincePlaced = 0
    /// Letters the open take had when the last word was placed.
    private(set) var placedAt = 0
    /// A word was placed since the session began.
    private(set) var hasPlaced = false

    var isStalled: Bool { sincePlaced >= Self.limit }

    /// The open take now has `letters` letters.
    mutating func heard(_ letters: Int) {
        if letters > inTake { sincePlaced += letters - inTake }
        inTake = letters
    }

    /// A word further on than any before it was placed.
    mutating func placed() {
        sincePlaced = 0
        placedAt = inTake
        hasPlaced = true
    }

    /// A session begins at a new place.
    mutating func sessionBegan() { hasPlaced = false }

    /// The place was lost, and is being looked for.
    mutating func lost() { sincePlaced = 0 }

    mutating func takeEnded() {
        inTake = 0
        placedAt = 0
    }
}
