import RafeeqCore
import SwiftUI

/// The prayer widget: the current time with its countdown when small, the
/// day's times in a row when medium, and in a list when large.
public struct PrayerWidgetView: View {
    public enum Size { case small, medium, large }

    private let look: Look
    private let settings: PrayerSettings?
    private let now: Date
    private let size: Size

    public init(look: Look, settings: PrayerSettings?, now: Date, size: Size) {
        self.look = look
        self.settings = settings
        self.now = now
        self.size = size
    }

    public var body: some View {
        Group {
            if let settings {
                let deck = PrayerDeck(settings, now: now)
                switch size {
                case .small: SmallPrayer(look: look, settings: settings, deck: deck, now: now)
                case .medium: PrayerRow(look: look, settings: settings, deck: deck, now: now)
                case .large: PrayerList(look: look, settings: settings, deck: deck, now: now)
                }
            } else {
                VStack(spacing: 8) {
                    Image(systemName: "mappin.and.ellipse").font(.system(size: 22)).foregroundColor(look.gold)
                    Text(look.string(.prayerWidgetPrompt))
                        .font(.system(size: 13))
                        .foregroundColor(look.text)
                        .multilineTextAlignment(.center)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .speaking(look)
    }
}

/// Counts down to the prayer, or through the wait for the iqama ("-12:30").
private struct Countdown: View {
    let card: PrayerDeck.Card
    let size: CGFloat
    /// Running timers take all the width offered, so this places the digits.
    var alignment = TextAlignment.center

    var body: some View {
        (card.toIqama ? Text("-") + Text(card.countdownTo, style: .timer) : Text(card.countdownTo, style: .timer))
            .font(.system(size: size, weight: .semibold).monospacedDigit())
            .oneLine(0.5)
            .multilineTextAlignment(alignment)
            .environment(\.layoutDirection, .leftToRight)
    }
}

private struct SmallPrayer: View {
    let look: Look
    let settings: PrayerSettings
    let deck: PrayerDeck
    let now: Date

    var body: some View {
        VStack(spacing: 8) {
            VStack(spacing: 1) {
                Text(look.day(now)).font(.system(size: 12, weight: .bold)).foregroundColor(look.text)
                Text(look.hijriDay(now, year: false)).font(.system(size: 11)).foregroundColor(look.subtext)
            }
            .oneLine()
            if let card = deck.current {
                HStack {
                    Text(look.name(card.name, at: card.at))
                    Spacer(minLength: 4)
                    Text(look.clock(card.at, use24Hour: settings.use24Hour))
                }
                .font(.system(size: 16, weight: .bold))
                .oneLine()
                .foregroundColor(look.onCard)
                .padding(.horizontal, 10)
                .padding(.vertical, 8)
                .background(look.card, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                Countdown(card: card, size: 24).foregroundColor(look.text)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

/// The dates, the place, and a Sunnah fast when one is near.
private struct PrayerHeader: View {
    let look: Look
    let settings: PrayerSettings
    let deck: PrayerDeck
    let now: Date

    var body: some View {
        VStack(spacing: 2) {
            HStack {
                Text(look.day(now)).font(.system(size: 14, weight: .bold))
                Spacer(minLength: 8)
                Text(look.hijriDay(now, year: true)).font(.system(size: 13))
            }
            .foregroundColor(look.text)
            HStack(spacing: 4) {
                if let place = settings.place(arabic: look.arabic) {
                    Image(systemName: "mappin").font(.system(size: 10))
                    Text(place)
                }
                Spacer(minLength: 8)
                if let fast = deck.fast { Text(look.fast(fast)).foregroundColor(look.gold) }
            }
            .font(.system(size: 12))
            .foregroundColor(look.subtext)
        }
        .oneLine()
    }
}

private struct PrayerRow: View {
    let look: Look
    let settings: PrayerSettings
    let deck: PrayerDeck
    let now: Date

    var body: some View {
        let today = settings.times(on: now)
        let next = settings.nextPrayer(after: now)
        VStack(spacing: 0) {
            PrayerHeader(look: look, settings: settings, deck: deck, now: now)
            Spacer(minLength: 8)
            HStack(spacing: 2) {
                // Six fit the width, the same six Android's row takes.
                ForEach(settings.visible.filter { today[$0] != nil }.prefix(6), id: \.self) { name in
                    let at = today[name]!
                    VStack(spacing: 4) {
                        Text(look.name(name, at: at))
                            .font(.system(size: 12, weight: name == next ? .bold : .regular))
                            .foregroundColor(name == next ? look.gold : look.text)
                        Text(look.clock(at, use24Hour: settings.use24Hour))
                            .font(.system(size: 14, weight: .semibold).monospacedDigit())
                            .foregroundColor(name == next ? look.onCard : look.text)
                            .padding(.vertical, 4)
                            .frame(maxWidth: .infinity)
                            .background(
                                name == next ? look.card : .clear,
                                in: RoundedRectangle(cornerRadius: 8, style: .continuous)
                            )
                    }
                    .oneLine(0.6)
                    .frame(maxWidth: .infinity)
                }
            }
            Spacer(minLength: 0)
        }
    }
}

private struct PrayerList: View {
    let look: Look
    let settings: PrayerSettings
    let deck: PrayerDeck
    let now: Date

    var body: some View {
        let today = settings.times(on: now)
        let next = settings.nextPrayer(after: now)
        VStack(spacing: 10) {
            PrayerHeader(look: look, settings: settings, deck: deck, now: now)
            if let card = deck.current {
                HStack {
                    Text(look.name(card.name, at: card.at)).font(.system(size: 18, weight: .bold)).oneLine()
                    Spacer(minLength: 8)
                    Countdown(card: card, size: 22, alignment: look.arabic ? .leading : .trailing)
                        .frame(maxWidth: 130)
                }
                .foregroundColor(look.onCard)
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
                .background(look.card, in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            }
            VStack(spacing: 0) {
                ForEach(settings.visible.filter { today[$0] != nil }, id: \.self) { name in
                    let at = today[name]!
                    HStack {
                        Text(look.name(name, at: at))
                        Spacer(minLength: 8)
                        Text(look.clock(at, use24Hour: settings.use24Hour)).monospacedDigit()
                    }
                    .font(.system(size: 15, weight: name == next ? .bold : .regular))
                    .foregroundColor(name == next ? look.gold : look.text)
                    .oneLine()
                    .padding(.horizontal, 14)
                    .frame(maxHeight: .infinity)
                }
            }
        }
    }
}
