import RafeeqCore
import SwiftUI

/// The widgets' colours, language and number style. The colours are
/// WidgetLook.kt's and follow the app's own theme; the language follows the
/// phone. Gold for text and accents, never green, as everywhere in the app.
public struct Look {
    public let night: Bool
    public let arabic: Bool

    public init(night: Bool, arabic: Bool) {
        self.night = night
        self.arabic = arabic
    }

    public var background: Color { night ? Color(hex: 0x1A1A1A) : .white }
    var text: Color { night ? Color(hex: 0xE8E8E8) : Color(hex: 0x111111) }
    var subtext: Color { night ? Color(hex: 0xB0A898) : Color(hex: 0x3A3A3A) }
    var gold: Color { night ? Color(hex: 0xD4B48C) : Color(hex: 0xB8860B) }
    var goldFaint: Color { gold.opacity(night ? 0.2 : 0.13) }
    /// The prayer card, the same on both themes, and the ink on it.
    var card: Color { Color(hex: 0xD4B48C) }
    var onCard: Color { .black }
    /// The tracker page's done fill, and its gold on that fill.
    var doneFill: Color { Color(hex: 0x103D21) }
    var onDone: Color { Color(hex: 0xD4B48C) }

    /// Arabic-Indic digits in Arabic, whatever region the phone is set to.
    var locale: Locale { Locale(identifier: arabic ? "ar@numbers=arab" : "en_US") }

    public func string(_ text: WidgetText, _ values: String...) -> String {
        switch values.count {
        case 0: return text.text(arabic: arabic)
        case 1: return text.text(arabic: arabic, values[0])
        default: return text.text(arabic: arabic, values[0], values[1])
        }
    }

    func number(_ n: Int) -> String { arabic ? "\(n)".arabicIndic : "\(n)" }

    private func format(_ date: Date, _ pattern: String, hijri: Bool = false) -> String {
        let formatter = DateFormatter()
        formatter.locale = locale
        formatter.calendar = hijri ? Calendar(identifier: .islamicUmmAlQura) : .local
        formatter.timeZone = .current
        formatter.dateFormat = pattern
        return formatter.string(from: date)
    }

    func clock(_ date: Date, use24Hour: Bool) -> String { format(date, use24Hour ? "HH:mm" : "h:mm") }
    // iOS shortens these badly ("أربعاء", "Rajb."), so they stay whole.
    func day(_ date: Date) -> String { format(date, arabic ? "EEEE، d MMM" : "EEE, d MMM") }
    func hijriDay(_ date: Date, year: Bool) -> String { format(date, year ? "d MMMM yyyy" : "d MMMM", hijri: true) }

    func name(_ name: PrayerName, at: Date) -> String {
        switch name {
        case .fajr: return string(.prayerWidgetNameFajr)
        case .sunrise: return string(.prayerWidgetNameSunrise)
        case .duha: return string(.prayerWidgetNameDuha)
        case .dhuhr:
            return string(Day(at).weekday == 6 ? .prayerWidgetNameJumuah : .prayerWidgetNameDhuhr)
        case .asr: return string(.prayerWidgetNameAsr)
        case .maghrib: return string(.prayerWidgetNameMaghrib)
        case .isha: return string(.prayerWidgetNameIsha)
        case .midnight: return string(.prayerWidgetNameMidnight)
        case .lastThird: return string(.prayerWidgetNameLastThird)
        }
    }

    func fast(_ fast: (occasion: FastingOccasion, today: Bool)) -> String {
        let name: WidgetText
        switch fast.occasion {
        case .monday: name = .fastCardMonday
        case .thursday: name = .fastCardThursday
        case .whiteDays: name = .fastCardWhiteDays
        case .arafah: name = .fastCardArafah
        case .ashura: name = .fastCardAshura
        case .tasua: name = .fastCardTasua
        case .shawwal, .ramadan: name = .fastCardShawwal
        }
        return "\(string(name)) · \(string(fast.today ? .fastCardToday : .fastCardTomorrow))"
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(
            red: Double(hex >> 16 & 0xFF) / 255,
            green: Double(hex >> 8 & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255
        )
    }
}

extension View {
    /// Layout direction and digits for the widget's language.
    func speaking(_ look: Look) -> some View {
        environment(\.layoutDirection, look.arabic ? .rightToLeft : .leftToRight)
            .environment(\.locale, look.locale)
    }

    func oneLine(_ scale: CGFloat = 0.7) -> some View { lineLimit(1).minimumScaleFactor(scale) }
}
