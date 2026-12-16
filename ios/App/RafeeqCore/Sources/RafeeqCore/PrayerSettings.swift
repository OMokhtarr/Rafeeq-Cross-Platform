import Foundation

/// The prayer settings the app sends (widget-bridge.ts), as prayer-local.ts
/// stores them. Anything missing or unreadable takes the app's default.
public struct PrayerSettings: Equatable, Sendable {
    public var latitude: Double
    public var longitude: Double
    public var method: String
    public var madhab: String
    public var use24Hour: Bool
    /// The chosen times, in timetable order. The five prayers are always in.
    public var visible: [PrayerName]
    public var placeEn: String?
    public var placeAr: String?

    /// Nil without a usable location: the widget then asks for one.
    public init?(json: String) {
        guard let o = jsonObject(json),
              let lat = (o["lat"] as? NSNumber)?.doubleValue, abs(lat) <= 90,
              let lng = (o["lng"] as? NSNumber)?.doubleValue, abs(lng) <= 180 else { return nil }
        latitude = lat
        longitude = lng
        method = o["method"] as? String ?? "egyptian"
        madhab = o["madhab"] as? String ?? "shafi"
        use24Hour = o["use24Hour"] as? Bool ?? false
        let chosen = Set((o["visibleTimes"] as? [String] ?? ["sunrise"]) + PrayerName.prayers.map(\.rawValue))
        visible = PrayerName.allCases.filter { chosen.contains($0.rawValue) }
        placeEn = o["placeEn"] as? String
        placeAr = o["placeAr"] as? String
    }

    public func place(arabic: Bool) -> String? {
        let name = arabic ? placeAr ?? placeEn : placeEn ?? placeAr
        return name?.isEmpty == false ? name : nil
    }

    public func times(on date: Date, calendar: Calendar = .local) -> DayTimes {
        PrayerEngine.times(
            latitude: latitude, longitude: longitude, on: date,
            method: method, madhab: madhab, calendar: calendar
        )
    }

    /// The next of the five prayers strictly after [now], rolling to
    /// tomorrow's Fajr. Nil when none can be computed.
    public func nextPrayer(after now: Date, calendar: Calendar = .local) -> PrayerName? {
        let today = times(on: now, calendar: calendar)
        return PrayerName.prayers.first { today[$0].map { $0 > now } ?? false }
            ?? (today.isEmpty ? nil : .fajr)
    }
}

func jsonObject(_ json: String) -> [String: Any]? {
    (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any]
}
