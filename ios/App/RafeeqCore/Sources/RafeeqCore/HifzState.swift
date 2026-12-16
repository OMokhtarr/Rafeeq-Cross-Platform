import Foundation

/// What the Hifz widget shows on a given day, from the app's last snapshot.
/// A port of HifzWidgetState.kt.
public struct HifzSnapshot: Equatable, Sendable {
    /// The run of days ending at [lastActive].
    public let streak: Int
    public let lastActive: Day?
    /// Freezes available to bridge missed days.
    public let freezes: Int
    public let hasPlan: Bool
    /// The next unfinished session's pages.
    public let next: ClosedRange<Int>?
    /// The page last open in the Mushaf.
    public let lastPage: Int?

    public init?(json: String) {
        guard let o = jsonObject(json) else { return nil }
        let int = { (value: Any?) in (value as? NSNumber)?.intValue }
        streak = int(o["streak"]) ?? 0
        lastActive = (o["lastActive"] as? String).flatMap(Day.init(key:))
        freezes = int(o["freezes"]) ?? 0
        hasPlan = o["hasPlan"] as? Bool ?? false
        let pages = o["next"] as? [String: Any]
        if let from = int(pages?["from"]), from > 0 {
            next = from...max(from, int(pages?["to"]) ?? from)
        } else {
            next = nil
        }
        lastPage = int(o["lastPage"]).flatMap { (1...604).contains($0) ? $0 : nil }
    }
}

public enum HifzStatus: Sendable {
    /// The app has not sent anything yet.
    case noData
    case noPlan
    case doneToday
    /// The streak is alive and today still needs a session.
    case keepGoing
    /// No streak to keep: none yet, or it ran out.
    case start

    public static func evaluate(_ snapshot: HifzSnapshot?, today: Day) -> (streak: Int, status: HifzStatus) {
        guard let snapshot else { return (0, .noData) }
        let idle: HifzStatus = snapshot.hasPlan ? .start : .noPlan
        guard let last = snapshot.lastActive, snapshot.streak > 0 else { return (0, idle) }

        let gap = today.epoch - last.epoch
        if gap <= 0 { return (snapshot.streak, .doneToday) }
        // Bridged days count toward the streak, and only a gap the freezes
        // cover in full is bridged.
        let missed = gap - 1
        return missed <= snapshot.freezes ? (snapshot.streak + missed, .keepGoing) : (0, idle)
    }
}
