import Adhan
import Foundation

/// Every time the engine reports. Raw values are the web code's prayer keys.
/// Declared in timetable order; only the five in `prayers` are prayers.
public enum PrayerName: String, CaseIterable, Sendable {
    case fajr, sunrise, duha, dhuhr, asr, maghrib, isha, midnight
    case lastThird = "last_third"

    public static let prayers: [PrayerName] = [.fajr, .dhuhr, .asr, .maghrib, .isha]
}

/// A key is present only when it has a real time.
public typealias DayTimes = [PrayerName: Date]

/// Prayer times for the widgets, which run with no web view. The same rules
/// as prayer-engine.ts and PrayerTimesEngine.kt; PrayerEngineTests holds it
/// to times the web engine produced.
public enum PrayerEngine {
    /// Minutes after sunrise at which Duha is reported.
    static let duhaAfterSunrise: TimeInterval = 24 * 60

    private static let methods: [String: CalculationMethod] = [
        "egyptian": .egyptian,
        "umm_al_qura": .ummAlQura,
        "muslim_world_league": .muslimWorldLeague,
        "karachi": .karachi,
        "north_america": .northAmerica,
        "dubai": .dubai,
        "qatar": .qatar,
        "kuwait": .kuwait,
        "singapore": .singapore,
        "moon_sighting_committee": .moonsightingCommittee,
    ]

    /// Unknown values fall back to Egyptian and Shafi, as on Android.
    static func parameters(method: String, madhab: String) -> CalculationParameters {
        var params = (methods[method] ?? .egyptian).params
        params.madhab = madhab == "hanafi" ? .hanafi : .shafi
        // Adhan for Swift picks another rule above 48° unless told.
        params.highLatitudeRule = .middleOfTheNight
        return params
    }

    /// The times of the local calendar day containing [date], or empty when
    /// they cannot be computed (the midnight-sun window).
    public static func times(
        latitude: Double, longitude: Double, on date: Date,
        method: String, madhab: String, calendar: Calendar = .local
    ) -> DayTimes {
        let day = calendar.dateComponents([.year, .month, .day], from: date)
        guard let p = PrayerTimes(
            coordinates: Coordinates(latitude: latitude, longitude: longitude),
            date: day,
            calculationParameters: parameters(method: method, madhab: madhab)
        ) else { return [:] }

        var times: DayTimes = [
            .fajr: p.fajr,
            .sunrise: p.sunrise,
            .duha: p.sunrise.addingTimeInterval(duhaAfterSunrise),
            .dhuhr: p.dhuhr,
            .asr: p.asr,
            .maghrib: p.maghrib,
            .isha: p.isha,
        ]
        if let night = SunnahTimes(from: p) {
            times[.midnight] = night.middleOfTheNight
            times[.lastThird] = night.lastThirdOfTheNight
        }
        return times
    }
}
