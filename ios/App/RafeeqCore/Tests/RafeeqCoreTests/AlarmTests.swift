import XCTest
@testable import RafeeqCore

/// The cases of PrayerAlarmMathTest.kt and AlarmTextTest.kt.
final class AlarmRulesTests: XCTestCase {
    private let calendar = Calendar.gregorian(in: cairo)

    private func at(_ y: Int, _ mo: Int, _ d: Int, _ h: Int, _ mi: Int = 0) -> Date {
        calendar.date(from: DateComponents(year: y, month: mo, day: d, hour: h, minute: mi))!
    }

    /// Fixed times every day: Fajr 04:30, Dhuhr 12:00, Isha at [isha]:00.
    private func fixed(isha: Int = 19) -> AlarmRules.TimesOn {
        { day in
            let c = day.key.split(separator: "-").map { Int($0)! }
            return [
                .fajr: self.at(c[0], c[1], c[2], 4, 30), .dhuhr: self.at(c[0], c[1], c[2], 12),
                .isha: self.at(c[0], c[1], c[2], isha),
            ]
        }
    }

    private func next(_ alarm: PrayerAlarm, _ now: Date, shift: Int = 0, _ times: AlarmRules.TimesOn? = nil) -> Date? {
        AlarmRules.next(alarm, after: now, shiftDays: shift, calendar: calendar, times: times ?? fixed())?.ring
    }

    private func upcoming(_ alarms: [PrayerAlarm], _ now: Date, limit: Int, arabic: Bool = false) -> [AlarmRing] {
        AlarmRules.upcoming(
            alarms, after: now, limit: limit, shiftDays: 0, arabic: arabic, calendar: calendar, times: fixed()
        )
    }

    // 2026-10-05 is a Monday.

    func testRingsThatMorningThenRollsToTomorrow() {
        let suhoor = PrayerAlarm(id: "a", prayer: .fajr, offsetMinutes: -90)
        XCTAssertEqual(next(suhoor, at(2026, 10, 5, 1)), at(2026, 10, 5, 3))
        XCTAssertEqual(next(suhoor, at(2026, 10, 5, 3, 30)), at(2026, 10, 6, 3))
    }

    func testAnIshaAlarmPastMidnightKeepsTheIshasWeekday() {
        let late = PrayerAlarm(id: "a", prayer: .isha, offsetMinutes: 180, days: [1])
        XCTAssertEqual(next(late, at(2026, 10, 5, 12), fixed(isha: 22)), at(2026, 10, 6, 1))
        XCTAssertEqual(next(late, at(2026, 10, 6, 0, 30), fixed(isha: 22)), at(2026, 10, 6, 1))
    }

    func testDaysNotChosenAreSkipped() {
        XCTAssertEqual(next(PrayerAlarm(id: "a", prayer: .fajr, days: [4]), at(2026, 10, 5, 12)), at(2026, 10, 8, 4, 30))
    }

    func testADayWithoutThePrayerIsSkipped() {
        let all = fixed()
        let times: AlarmRules.TimesOn = { $0.key == "2026-10-06" ? [:] : all($0) }
        XCTAssertEqual(next(PrayerAlarm(id: "a", prayer: .fajr), at(2026, 10, 5, 12), times), at(2026, 10, 7, 4, 30))
    }

    func testADisabledAlarmNeverRings() {
        XCTAssertNil(next(PrayerAlarm(id: "a", prayer: .fajr, enabled: false), at(2026, 10, 5, 1)))
        XCTAssertEqual(upcoming([], at(2026, 10, 5, 1), limit: 5), [])
    }

    func testRamadanFollowsTheShift() {
        let first = Day(key: "2027-02-08")! // 1 Ramadan 1448
        XCTAssertTrue(AlarmRules.isRamadan(first, shiftDays: 0))
        XCTAssertFalse(AlarmRules.isRamadan(first.adding(-1), shiftDays: 0))
        XCTAssertFalse(AlarmRules.isRamadan(first, shiftDays: 1))
        XCTAssertTrue(AlarmRules.isRamadan(first.adding(1), shiftDays: 1))
        XCTAssertTrue(AlarmRules.isRamadan(first.adding(-1), shiftDays: -1))
        let suhoor = PrayerAlarm(id: "a", prayer: .fajr, ramadanOnly: true)
        XCTAssertEqual(next(suhoor, at(2026, 7, 20, 0)), at(2027, 2, 8, 4, 30))
    }

    func testUpcomingIsSoonestFirstAndCut() {
        let rings = upcoming(
            [
                PrayerAlarm(id: "late", prayer: .fajr, offsetMinutes: 15),
                PrayerAlarm(id: "early", prayer: .fajr, offsetMinutes: -30, days: [2]),
            ],
            at(2026, 10, 5, 1), limit: 3
        )
        XCTAssertEqual(rings.map(\.at), [at(2026, 10, 5, 4, 45), at(2026, 10, 6, 4), at(2026, 10, 6, 4, 45)])
        XCTAssertEqual(rings.map(\.alarmIds), [["late"], ["early"], ["late"]])
    }

    func testAlarmsDueInTheSameMinuteRingTogether() {
        let rings = upcoming(
            [
                PrayerAlarm(id: "x", prayer: .fajr, offsetMinutes: -30, label: "Suhoor"),
                PrayerAlarm(id: "y", prayer: .fajr, offsetMinutes: -30),
            ],
            at(2026, 10, 5, 1), limit: 1
        )
        XCTAssertEqual(rings.map(\.alarmIds), [["x", "y"]])
        XCTAssertEqual(rings.first?.title, "Fajr − 0:30 · Suhoor, Fajr − 0:30")
    }

    func testDhuhrIsJumuahOnFridayOnly() {
        let dhuhr = PrayerAlarm(id: "a", prayer: .dhuhr, offsetMinutes: 5)
        XCTAssertEqual(
            upcoming([dhuhr], at(2026, 10, 8, 1), limit: 2).map(\.title), ["Dhuhr + 0:05", "Jumu'ah + 0:05"]
        )
    }

    func testLines() {
        XCTAssertEqual(AlarmRules.line(prayerName: "Fajr", offsetMinutes: -90, label: "Suhoor", arabic: false), "Fajr − 1:30 · Suhoor")
        XCTAssertEqual(AlarmRules.line(prayerName: "Isha", offsetMinutes: 0, label: "", arabic: false), "Isha")
        XCTAssertEqual(AlarmRules.line(prayerName: "الفجر", offsetMinutes: -90, label: "السحور", arabic: true), "الفجر − ١:٣٠، السحور")
        XCTAssertEqual(AlarmRules.line(prayerName: "العشاء", offsetMinutes: 0, label: "Test", arabic: true), "العشاء، Test")
    }
}

final class AlarmStoreTests: XCTestCase {
    private var defaults: UserDefaults!

    override func setUp() {
        defaults = UserDefaults(suiteName: "AlarmStoreTests")
        defaults.removePersistentDomain(forName: "AlarmStoreTests")
    }

    func testKeepsWhatItIsGiven() {
        let store = AlarmStore(defaults: defaults)
        let suhoor = PrayerAlarm(id: "a", prayer: .fajr, offsetMinutes: -90, label: "Suhoor", days: [1, 4], ramadanOnly: true)
        store.save(suhoor)
        store.save(PrayerAlarm(id: "b", prayer: .isha))
        store.save(PrayerAlarm(id: "a", prayer: .fajr, enabled: false))
        XCTAssertEqual(AlarmStore(defaults: defaults).alarms.map(\.id), ["a", "b"])
        XCTAssertFalse(store.alarms[0].enabled)
        store.delete(id: "a")
        XCTAssertEqual(store.alarms.map(\.id), ["b"])
    }

    func testReadsWhatTheWebCodeSends() {
        let alarm = PrayerAlarm(object: [
            "id": "a", "prayer": "maghrib", "offsetMinutes": 500, "label": "  Iftar ", "enabled": true,
            "days": [1, 9], "ramadanOnly": true,
        ])
        XCTAssertEqual(
            alarm, PrayerAlarm(id: "a", prayer: .maghrib, offsetMinutes: 180, label: "Iftar", days: [1], ramadanOnly: true)
        )
        XCTAssertNil(PrayerAlarm(object: ["id": "a", "prayer": "sunrise"]))
        XCTAssertNil(PrayerAlarm(object: ["prayer": "fajr"]))
    }

    func testSettingsAndLanguage() {
        let store = AlarmStore(defaults: defaults)
        XCTAssertEqual(store.settings, AlarmSettings())
        XCTAssertTrue(store.arabic)
        var settings = store.settings
        settings.snoozeMinutes = 5
        settings.soundFile = "alarm-1.caf"
        settings.ramadanShiftDays = -1
        store.settings = settings
        store.arabic = false
        XCTAssertEqual(AlarmStore(defaults: defaults).settings, settings)
        XCTAssertFalse(store.arabic)
        settings.soundFile = nil
        store.settings = settings
        XCTAssertNil(store.settings.soundFile)
    }
}
