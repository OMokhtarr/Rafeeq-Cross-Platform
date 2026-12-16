import XCTest
@testable import RafeeqCore

let repo = URL(fileURLWithPath: #filePath)
    .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

func instant(_ iso: String) -> Date { ISO8601DateFormatter().date(from: iso)! }

let cairo = TimeZone(identifier: "Africa/Cairo")!
let cairoSettings = PrayerSettings(json: """
{"lat":30.0444,"lng":31.2357,"method":"egyptian","madhab":"shafi","visibleTimes":["sunrise","midnight"],"placeEn":"Cairo"}
""")!

final class PrayerEngineTests: XCTestCase {
    struct Case: Decodable {
        let city: String, lat: Double, lng: Double, method: String, madhab: String, date: String
        let times: [String: String]
    }

    /// The fixture is what prayer-engine.ts gives (ios-core-sync.test.ts),
    /// so the widgets and the Prayer page cannot drift apart.
    func testMatchesTheWebEngine() throws {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("prayer-times.json")
        let cases = try JSONDecoder().decode([Case].self, from: Data(contentsOf: url))
        XCTAssertGreaterThan(cases.count, 30)
        let iso = ISO8601DateFormatter()
        let utc = Calendar.gregorian(in: TimeZone(secondsFromGMT: 0)!)
        for c in cases {
            let got = PrayerEngine.times(
                latitude: c.lat, longitude: c.lng, on: Day(key: c.date)!.noonUTC,
                method: c.method, madhab: c.madhab, calendar: utc
            )
            XCTAssertEqual(got.count, c.times.count, "\(c.city) \(c.date)")
            for (name, expected) in c.times {
                let at = try XCTUnwrap(got[PrayerName(rawValue: name)!], "\(c.city) \(c.date) \(name)")
                XCTAssertEqual(at.timeIntervalSince(iso.date(from: expected)!), 0, accuracy: 60, "\(c.city) \(c.date) \(name)")
            }
        }
    }

    func testMidnightSunHasNoTimes() {
        XCTAssertTrue(PrayerEngine.times(
            latitude: 69.65, longitude: 18.96, on: instant("2027-06-21T12:00:00Z"), method: "egyptian", madhab: "shafi"
        ).isEmpty)
    }
}

final class DayTests: XCTestCase {
    func testKeys() {
        XCTAssertEqual(Day(key: "1970-01-01")?.epoch, 0)
        XCTAssertEqual(Day(key: "2026-12-16")?.key, "2026-12-16")
        XCTAssertEqual(Day(key: "2026-12-16")?.weekday, 4) // Wednesday
        XCTAssertNil(Day(key: "2026-02-31"))
        XCTAssertNil(Day(key: "today"))
    }

    func testFollowsTheZone() {
        let late = instant("2026-12-16T22:30:00Z")
        XCTAssertEqual(Day(late, calendar: .gregorian(in: cairo)).key, "2026-12-17")
        XCTAssertEqual(Day(late, calendar: .utc).key, "2026-12-16")
    }

    /// The file that holds Android and the web code together.
    func testFastingMatchesAndroid() throws {
        let url = repo.appendingPathComponent("android/app/src/test/resources/fasting-occasions.json")
        let expected = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any])
        XCTAssertGreaterThan(expected.count, 300)
        for (key, value) in expected {
            XCTAssertEqual(FastingCalendar.occasion(on: Day(key: key)!)?.rawValue, value as? String, key)
        }
    }
}

final class DeckTests: XCTestCase {
    let calendar = Calendar.gregorian(in: cairo)

    func at(_ name: PrayerName, _ offset: TimeInterval, day: String = "2026-12-15T10:00:00Z") -> Date {
        cairoSettings.times(on: instant(day), calendar: calendar)[name]!.addingTimeInterval(offset)
    }

    func testCountsDownThenWaitsForIqamaThenMovesOn() {
        let before = PrayerDeck(cairoSettings, now: at(.asr, -60), calendar: calendar)
        XCTAssertEqual(before.current?.name, .asr)
        XCTAssertEqual(before.current?.toIqama, false)

        let during = PrayerDeck(cairoSettings, now: at(.asr, 60), calendar: calendar)
        XCTAssertEqual(during.current?.name, .asr)
        XCTAssertEqual(during.current?.toIqama, true)
        XCTAssertEqual(during.current?.countdownTo, at(.asr, 20 * 60))

        let after = PrayerDeck(cairoSettings, now: at(.asr, 20 * 60), calendar: calendar)
        XCTAssertEqual(after.current?.name, .maghrib)
        XCTAssertGreaterThan(after.cards.first { $0.name == .asr }!.at, at(.asr, 3600)) // tomorrow's
    }

    func testMidnightIsTheOneInThisNight() {
        let deck = PrayerDeck(cairoSettings, now: at(.isha, 30 * 60), calendar: calendar)
        XCTAssertEqual(deck.current?.name, .midnight)
        XCTAssertLessThan(deck.current!.at.timeIntervalSince(at(.isha, 0)), 8 * 3600)
    }

    func testFastMovesToTomorrowAtMaghrib() {
        // Wednesday, the eve of a Thursday fast, then the Thursday itself.
        let wednesday = PrayerDeck(cairoSettings, now: instant("2026-12-16T10:00:00Z"), calendar: calendar)
        XCTAssertEqual(wednesday.fast?.occasion, .thursday)
        XCTAssertEqual(wednesday.fast?.today, false)
        let thursday = PrayerDeck(cairoSettings, now: instant("2026-12-17T10:00:00Z"), calendar: calendar)
        XCTAssertEqual(thursday.fast?.today, true)
    }

    func testFivePrayersAlwaysShow() {
        XCTAssertEqual(cairoSettings.visible, [.fajr, .sunrise, .dhuhr, .asr, .maghrib, .isha, .midnight])
        XCTAssertNil(PrayerSettings(json: #"{"method":"egyptian"}"#))
        XCTAssertNil(PrayerSettings(json: "nonsense"))
    }

    func testNextPrayerRollsToFajr() {
        XCTAssertEqual(cairoSettings.nextPrayer(after: at(.fajr, 1), calendar: calendar), .dhuhr)
        XCTAssertEqual(cairoSettings.nextPrayer(after: at(.isha, 1), calendar: calendar), .fajr)
    }

    func testBoundariesCoverEveryChange() {
        let now = at(.dhuhr, 60)
        let moments = DailyRules.boundaries(from: now, days: 2, settings: cairoSettings, calendar: calendar)
        XCTAssertEqual(moments, moments.sorted())
        XCTAssertEqual(moments.first, at(.dhuhr, 20 * 60))
        XCTAssertTrue(moments.contains(at(.asr, 0)))
        XCTAssertTrue(moments.contains(calendar.startOfDay(for: now.addingTimeInterval(86_400))))
        XCTAssertEqual(DailyRules.boundaries(from: now, days: 2, settings: nil, calendar: calendar).count, 2)
    }

    func testAzkarSets() {
        XCTAssertEqual(DailyRules.azkar(now: at(.fajr, -60), settings: cairoSettings, calendar: calendar),
                       .init(morning: false, until: at(.fajr, 0)))
        XCTAssertEqual(DailyRules.azkar(now: at(.fajr, 0), settings: cairoSettings, calendar: calendar),
                       .init(morning: true, until: at(.asr, 0)))
        XCTAssertEqual(DailyRules.azkar(now: at(.asr, 0), settings: cairoSettings, calendar: calendar),
                       .init(morning: false, until: at(.fajr, 0, day: "2026-12-16T10:00:00Z")))
        XCTAssertNil(DailyRules.azkar(now: at(.asr, 0), settings: nil, calendar: calendar).until)
    }

    func testDayStartsAtFajr() {
        let fajr = at(.fajr, 0)
        XCTAssertEqual(DailyRules.fajrDay(now: fajr.addingTimeInterval(-1), fajrToday: fajr, calendar: calendar).key, "2026-12-14")
        XCTAssertEqual(DailyRules.fajrDay(now: fajr, fajrToday: fajr, calendar: calendar).key, "2026-12-15")
    }
}

final class StateTests: XCTestCase {
    let today = Day(key: "2026-12-16")!

    func hifz(_ last: String, freezes: Int = 0, plan: Bool = true) -> HifzSnapshot {
        HifzSnapshot(json: #"{"streak":5,"lastActive":"\#(last)","freezes":\#(freezes),"hasPlan":\#(plan),"next":{"from":4,"to":6},"lastPage":77}"#)!
    }

    func testHifzStreak() {
        func check(_ s: HifzSnapshot?, _ streak: Int, _ status: HifzStatus, line: UInt = #line) {
            let got = HifzStatus.evaluate(s, today: today)
            XCTAssertEqual(got.streak, streak, line: line)
            XCTAssertEqual(got.status, status, line: line)
        }
        check(nil, 0, .noData)
        check(hifz("2026-12-16"), 5, .doneToday)
        check(hifz("2026-12-15"), 5, .keepGoing)
        check(hifz("2026-12-13", freezes: 2), 7, .keepGoing)
        check(hifz("2026-12-13", freezes: 1), 0, .start)
        check(hifz("2026-12-13", plan: false), 0, .noPlan)
        XCTAssertEqual(hifz("2026-12-16").next, 4...6)
        XCTAssertEqual(hifz("2026-12-16").lastPage, 77)
        XCTAssertNil(HifzSnapshot(json: #"{"lastActive":null,"next":null}"#)!.lastActive)
    }

    func testTicksSurviveUntilTheAppTakesThem() {
        let name = "rafeeq.tests.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: name)!
        defer { defaults.removePersistentDomain(forName: name) }
        let store = WidgetStore(defaults: defaults)

        XCTAssertTrue(store.saveTracker(json: #"{"day":"2026-12-16","done":["fajr"]}"#))
        XCTAssertFalse(store.saveTracker(json: #"{"day":"2026-12-16","done":["fajr"]}"#)) // unchanged
        XCTAssertFalse(store.saveTracker(json: "{}"))

        store.tick(day: today, item: .dhuhr)
        store.tick(day: today, item: .fajr)
        XCTAssertEqual(TrackerRules.done(on: today, snapshot: store.tracker, changes: store.changes), [.dhuhr])
        XCTAssertTrue(TrackerRules.done(on: today.adding(1), snapshot: store.tracker, changes: store.changes).isEmpty)

        let taken = store.takeChanges()
        XCTAssertEqual(Set(taken.map(\.item)), [.dhuhr, .fajr])
        XCTAssertEqual(taken.first { $0.item == .fajr }?.done, false)
        XCTAssertTrue(store.changes.isEmpty)
    }

    func testPrayersUnlockAtTheirTime() {
        let now = Date()
        XCTAssertFalse(TrackerRules.isOpen(at: now.addingTimeInterval(1), now: now, previousDay: false))
        XCTAssertTrue(TrackerRules.isOpen(at: now, now: now, previousDay: false))
        XCTAssertTrue(TrackerRules.isOpen(at: now.addingTimeInterval(1), now: now, previousDay: true))
        XCTAssertTrue(TrackerRules.isOpen(at: nil, now: now, previousDay: false))
    }

    func testVerseOfTheDay() throws {
        let url = repo.appendingPathComponent("android/app/src/main/assets/daily_verses.json")
        let verses = DailyVerse.load(try Data(contentsOf: url))
        XCTAssertGreaterThan(verses.count, 80)
        XCTAssertEqual(DailyVerse.pick(verses, day: Day(epoch: 0)), verses[0])
        XCTAssertEqual(DailyVerse.pick(verses, day: Day(epoch: verses.count + 3)), verses[3])
        XCTAssertNil(DailyVerse.pick([], day: today))
        let verse = verses.first { $0.surah == 2 && $0.from == 155 }!
        XCTAssertEqual(verse.reference(arabic: false), "Al-Baqarah 2:155–157")
        XCTAssertEqual(verse.reference(arabic: true), "البقرة · ١٥٥–١٥٧")
    }

    func testEveryTextExistsInBothLanguages() {
        for text in WidgetText.allCases {
            XCTAssertFalse(text.text(arabic: true, "1", "2").isEmpty)
            XCTAssertFalse(text.text(arabic: false, "1", "2").isEmpty)
        }
        XCTAssertEqual(WidgetText.hifzWidgetNextPages.text(arabic: false, "4", "6"), "Next: pages 4–6")
    }
}
