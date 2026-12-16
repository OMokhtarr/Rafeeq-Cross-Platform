/// What plays after a verse, following the repeats the listener chose. The
/// same rules as advance() in usePlaybackQueue.ts, for when that code is
/// asleep behind a locked screen or was never opened.
public struct RecitationRules: Equatable {
    /// Times each verse plays; nil is for ever.
    public var versePlays: Int? = 1
    /// Times the range still plays, this one included; nil is for ever.
    public var rangePlays: Int? = 1
    /// Stays on the current page.
    public var repeatPage = false

    public init() {}

    public enum Step: Equatable {
        /// The same verse once more.
        case again
        case verse(Int)
        case finished
    }

    /// The step after verse [index] ended for the [play]th time in a row.
    /// [pages] are the pages of the queue's verses.
    public mutating func step(after index: Int, play: Int, pages: [Int]) -> Step {
        if versePlays.map({ play < $0 }) ?? true { return .again }
        if repeatPage, let page = Self.pageRange(at: index, pages: pages), index == page.upperBound {
            return .verse(page.lowerBound)
        }
        if index + 1 < pages.count { return .verse(index + 1) }
        guard let left = rangePlays else { return .verse(0) }
        guard left > 1 else { return .finished }
        rangePlays = left - 1
        return .verse(0)
    }

    /// The verses next to [index] that share its page.
    static func pageRange(at index: Int, pages: [Int]) -> ClosedRange<Int>? {
        guard pages.indices.contains(index) else { return nil }
        var first = index, last = index
        while first > 0, pages[first - 1] == pages[index] { first -= 1 }
        while last + 1 < pages.count, pages[last + 1] == pages[index] { last += 1 }
        return first...last
    }
}

/// A queue's verses laid end to end, which is what the lock screen's and the
/// car's bar shows, though the player only ever holds one of them.
public struct RecitationTimeline: Equatable {
    private let starts: [Int]
    public let totalMs: Int

    /// Nil unless every verse's length is known: one missing would put all
    /// the later ones in the wrong place.
    public init?(_ verses: [Verse], lengthsMs: [Verse: Int]) {
        var starts: [Int] = [], elapsed = 0
        for verse in verses {
            guard let length = lengthsMs[verse], length > 0 else { return nil }
            starts.append(elapsed)
            elapsed += length
        }
        guard !starts.isEmpty else { return nil }
        self.starts = starts
        totalMs = elapsed
    }

    public func start(of index: Int) -> Int { starts[index] }

    /// The verse playing at [positionMs], and how far into it.
    public func locate(_ positionMs: Int) -> (index: Int, offsetMs: Int) {
        let position = max(0, positionMs)
        let index = (starts.firstIndex { $0 > position } ?? starts.count) - 1
        return (index, position - starts[index])
    }
}

/// A surah list longer than the car allows is split into groups of surahs.
public enum CarList {
    public static func groups(of count: Int, limit: Int) -> [ClosedRange<Int>] {
        guard count > limit, limit > 1 else { return [1...count] }
        // Enough groups to fit, and as few as that takes.
        let size = min(limit, max((count + limit - 1) / limit, 10))
        return stride(from: 1, through: count, by: size).map { $0...min($0 + size - 1, count) }
    }
}
