import RafeeqCore
import SwiftUI

public struct VerseWidgetView: View {
    private let look: Look
    private let verse: DailyVerse?

    public init(look: Look, verse: DailyVerse?) {
        self.look = look
        self.verse = verse
    }

    public var body: some View {
        VStack(spacing: 6) {
            HStack(spacing: 6) {
                Image(systemName: "book.fill").font(.system(size: 11))
                Text(look.string(.verseWidgetTitle)).font(.system(size: 12, weight: .bold))
                Spacer(minLength: 8)
                if let verse {
                    Text(verse.reference(arabic: look.arabic)).font(.system(size: 12)).foregroundColor(look.subtext)
                }
            }
            .foregroundColor(look.gold)
            .oneLine()
            if let verse {
                // One-line verses and Ayat al-Kursi share this space, so
                // the largest size that fits is chosen.
                FittedVerse(text: verse.text, color: look.text)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .frame(maxHeight: .infinity, alignment: .top)
        .speaking(look)
    }
}

private struct FittedVerse: View {
    let text: String
    let color: Color

    private func line(_ size: CGFloat) -> some View {
        Text(text)
            .font(.system(size: size))
            .lineSpacing(size * 0.2)
            .foregroundColor(color)
            .multilineTextAlignment(.center)
            .environment(\.layoutDirection, .rightToLeft)
    }

    var body: some View {
        if #available(iOS 16, macOS 13, *) {
            ViewThatFits(in: .vertical) {
                line(24)
                line(21)
                line(18)
                line(16)
                line(14)
                line(12.5)
                line(11)
                line(10)
                line(10).minimumScaleFactor(0.7)
            }
        } else {
            line(22).minimumScaleFactor(0.4)
        }
    }
}

public struct HifzWidgetView: View {
    private let look: Look
    private let snapshot: HifzSnapshot?
    private let today: Day
    private let wide: Bool

    /// [wide] is the medium size, which also has the "continue reading"
    /// button: only that size lets iOS give a widget a second link.
    public init(look: Look, snapshot: HifzSnapshot?, today: Day, wide: Bool) {
        self.look = look
        self.snapshot = snapshot
        self.today = today
        self.wide = wide
    }

    private func statusText(_ status: HifzStatus) -> String {
        switch status {
        case .noData: return look.string(.hifzWidgetNoData)
        case .noPlan: return look.string(.hifzWidgetNoPlan)
        case .doneToday: return look.string(.hifzWidgetDoneToday)
        case .keepGoing: return look.string(.hifzWidgetKeepGoing)
        case .start: return look.string(.hifzWidgetStart)
        }
    }

    private func nextText(_ pages: ClosedRange<Int>) -> String {
        pages.count > 1
            ? look.string(.hifzWidgetNextPages, look.number(pages.lowerBound), look.number(pages.upperBound))
            : look.string(.hifzWidgetNextPage, look.number(pages.lowerBound))
    }

    public var body: some View {
        let shown = HifzStatus.evaluate(snapshot, today: today)
        VStack(alignment: .leading, spacing: 4) {
            Text(look.string(.hifzWidgetTitle)).font(.system(size: 12, weight: .bold)).foregroundColor(look.gold)
            Spacer(minLength: 0)
            HStack(spacing: 8) {
                Image(systemName: "leaf.fill").font(.system(size: 22)).foregroundColor(look.gold)
                VStack(alignment: .leading, spacing: 0) {
                    Text(look.number(shown.streak)).font(.system(size: 28, weight: .bold)).foregroundColor(look.gold)
                    Text(look.string(.hifzWidgetDays)).font(.system(size: 12)).foregroundColor(look.subtext)
                }
                Spacer(minLength: 0)
                if wide { continueButton }
            }
            Spacer(minLength: 0)
            HStack(spacing: 4) {
                if shown.status == .doneToday {
                    Image(systemName: "checkmark").font(.system(size: 11, weight: .bold)).foregroundColor(look.gold)
                }
                Text(statusText(shown.status)).font(.system(size: 12)).foregroundColor(look.text)
            }
            if let next = snapshot?.next, shown.status != .doneToday {
                Text(nextText(next)).font(.system(size: 11)).foregroundColor(look.subtext)
            }
        }
        .oneLine()
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .speaking(look)
    }

    private var continueButton: some View {
        let page = snapshot?.lastPage
        return Link(destination: URL(string: page.map { "rafeeq://page/\($0)" } ?? "rafeeq://page")!) {
            Text(page.map { look.string(.hifzWidgetContinue, look.number($0)) } ?? look.string(.hifzWidgetOpenMushaf))
                .font(.system(size: 13, weight: .semibold))
                .foregroundColor(look.gold)
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .background(look.goldFaint, in: Capsule())
        }
    }
}

public struct AzkarWidgetView: View {
    private let look: Look
    private let azkar: DailyRules.Azkar
    private let use24Hour: Bool

    public init(look: Look, azkar: DailyRules.Azkar, use24Hour: Bool) {
        self.look = look
        self.azkar = azkar
        self.use24Hour = use24Hour
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Image(systemName: azkar.morning ? "sun.max.fill" : "moon.fill")
                .font(.system(size: 28))
                .foregroundColor(look.gold)
            Spacer(minLength: 4)
            Text(look.string(azkar.morning ? .azkarWidgetMorning : .azkarWidgetEvening))
                .font(.system(size: 16, weight: .bold))
                .foregroundColor(look.text)
            Text(untilText).font(.system(size: 12)).foregroundColor(look.subtext)
        }
        .oneLine()
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .speaking(look)
    }

    private var untilText: String {
        guard let until = azkar.until else { return look.string(.azkarWidgetTap) }
        return look.string(
            azkar.morning ? .azkarWidgetUntilAsr : .azkarWidgetUntilFajr,
            look.clock(until, use24Hour: use24Hour)
        )
    }
}

/// One prayer on the tracker widget. Outside the view because the view is
/// generic: nested, Swift cannot work the type out from a closure.
public struct TrackerCell {
    public let item: PrayerName
    public let day: Day
    /// Done, or its time has come. A locked one opens the tracker.
    public let tappable: Bool
}

/// Today's five prayers. [cell] wraps each one in what a tap does: the
/// extension gives it a button where iOS has them (17 and later).
public struct TrackerWidgetView<Wrapped: View>: View {
    private let look: Look
    private let settings: PrayerSettings?
    private let store: WidgetStore
    private let now: Date
    private let cell: (TrackerCell, AnyView) -> Wrapped

    public init(
        look: Look, settings: PrayerSettings?, store: WidgetStore, now: Date,
        @ViewBuilder cell: @escaping (TrackerCell, AnyView) -> Wrapped
    ) {
        self.look = look
        self.settings = settings
        self.store = store
        self.now = now
        self.cell = cell
    }

    public var body: some View {
        let times = settings?.times(on: now) ?? [:]
        let day = DailyRules.fajrDay(now: now, fajrToday: times[.fajr])
        let done = TrackerRules.done(on: day, snapshot: store.tracker, changes: store.changes)
        VStack(alignment: .leading, spacing: 8) {
            Text(look.string(.trackerWidgetLabel)).font(.system(size: 12, weight: .bold)).foregroundColor(look.gold)
            HStack(spacing: 6) {
                ForEach(PrayerName.prayers, id: \.self) { item in
                    let isDone = done.contains(item)
                    let open = TrackerRules.isOpen(at: times[item], now: now, previousDay: day != Day(now))
                    cell(
                        TrackerCell(item: item, day: day, tappable: open || isDone),
                        AnyView(mark(look.name(item, at: times[item] ?? now), done: isDone, open: open))
                    )
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .speaking(look)
    }

    private func mark(_ name: String, done: Bool, open: Bool) -> some View {
        VStack(spacing: 8) {
            Image(systemName: done ? "checkmark.circle.fill" : "circle")
                .font(.system(size: 26))
                .foregroundColor(done ? look.onDone : open ? look.gold : look.subtext.opacity(0.35))
            Text(name)
                .font(.system(size: 12, weight: done ? .bold : .regular))
                .foregroundColor(done ? look.onDone : open ? look.text : look.subtext)
                .oneLine(0.6)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(
            done ? look.doneFill : look.goldFaint.opacity(0.5),
            in: RoundedRectangle(cornerRadius: 12, style: .continuous)
        )
    }
}
