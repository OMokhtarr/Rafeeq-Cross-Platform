import XCTest
@testable import RafeeqCore

@MainActor
private final class FakeOutput: RecitationOutput {
    weak var session: RecitationSession?
    var isPlaying = false { didSet { if isPlaying != oldValue { session?.playingChanged() } } }
    var isLoaded = false
    var isSilent = false
    var positionMs = 0
    var speed = 1.0
    /// "001001" for a verse, "intro" for the bismillah.
    var played: [String] = []

    func load(_ source: URL, fromMs: Int, playing: Bool) {
        played.append(source.deletingPathExtension().lastPathComponent)
        isLoaded = true
        positionMs = fromMs
        isPlaying = playing
    }
    func loadIntro(_ source: URL) {
        played.append("intro")
        isLoaded = true
        isPlaying = true
    }
    func play() { if isLoaded { isPlaying = true } }
    func pause() { isPlaying = false }
    func stop() { isLoaded = false; isPlaying = false }
    func seek(toMs: Int) { positionMs = toMs }

    func endVerse() { isLoaded = false; session?.verseEnded() }
    func endIntro() { isLoaded = false; session?.introEnded() }
}

@MainActor
private final class FakeBrain: RecitationBrain {
    var isReady = true
    var isOnScreen = true
    var sent: [(action: String, details: [String: Any])] = []
    func send(_ action: String, _ details: [String: Any]) { sent.append((action, details)) }
    func last(_ action: String) -> [String: Any]? { sent.last { $0.action == action }?.details }
    var actions: [String] { sent.map(\.action) }
}

@MainActor
private final class FakeLibrary: RecitationLibrary {
    var lengths: [Verse: Int] = [:]
    var files: Set<Verse> = []
    func saved(_ verse: Verse, reciter: String) -> URL? {
        files.contains(verse) ? URL(fileURLWithPath: "/saved/\(Reciter.fileName(reciter, verse))") : nil
    }
    func save(_ verses: [(verse: Verse, source: URL)], reciter: String) {}
    func lengthsMs(of sura: Int, reciter: Reciter) async -> [Verse: Int] { lengths }
}

@MainActor
final class RecitationSessionTests: XCTestCase {
    private var output: FakeOutput!
    private var brain: FakeBrain!
    private var library: FakeLibrary!
    private var session: RecitationSession!
    private var defaults: UserDefaults!
    private var card: RecitationCard?
    private var clock = Date(timeIntervalSince1970: 0)
    private var timers: [(due: Date, work: @MainActor () -> Void, id: Int)] = []
    private var nextTimer = 0

    private let page = [142, 143, 144, 145].map { Verse(2, $0) }

    override func setUp() async throws {
        defaults = UserDefaults(suiteName: "recitation-tests")
        defaults.removePersistentDomain(forName: "recitation-tests")
        library = FakeLibrary()
        brain = FakeBrain()
        launch()
    }

    /// A new process: only what was written down survives.
    private func launch() {
        output = FakeOutput()
        timers = []
        session = RecitationSession(
            output: output, library: library, defaults: defaults, isArabic: { false },
            now: { [unowned self] in self.clock },
            schedule: { [unowned self] seconds, work in
                self.nextTimer += 1
                let id = self.nextTimer
                self.timers.append((self.clock.addingTimeInterval(seconds), work, id))
                return { [weak self] in self?.timers.removeAll { $0.id == id } }
            })
        output.session = session
        session.brain = brain
        session.onChange = { [unowned self] in self.card = $0 }
    }

    private func wait(_ seconds: TimeInterval) {
        clock += seconds
        while let i = timers.firstIndex(where: { $0.due <= clock }) { timers.remove(at: i).work() }
    }

    private func cdn(_ verse: Verse) -> URL { Reciter.named("7")!.url(of: verse) }

    /// The app plays a range and has loaded the verse at [index].
    private func appPlays(
        _ verses: [Verse]? = nil, at index: Int = 0, _ change: (inout RecitationRules) -> Void = { _ in }
    ) {
        let verses = verses ?? page
        session.setQueue(verses, addresses: [], reciter: "7", start: index)
        var rules = RecitationRules()
        change(&rules)
        session.update(rules: rules)
        session.load(cdn(verses[index]), index: index, playing: true)
        brain.sent = []
    }

    private func lock() {
        brain.isOnScreen = false
        session.wentOffScreen()
    }

    /// The web code calls this whenever the app returns to the screen.
    private func unlock() {
        brain.isOnScreen = true
        session.handOver()
    }

    // MARK: On screen the web code decides

    func testAsksTheAppForTheNextVerse() {
        appPlays()
        output.endVerse()
        XCTAssertEqual(brain.last("nativeTrackEnded")?["aya"] as? Int, 0)
        XCTAssertEqual(output.played, ["002142"])
        session.load(cdn(page[1]), index: 1, playing: true)
        wait(60)
        XCTAssertEqual(output.played, ["002142", "002143"])
    }

    func testIgnoresAVerseOutsideTheQueue() {
        appPlays()
        session.load(cdn(page[0]), index: page.count, playing: true)
        XCTAssertEqual(output.played, ["002142"])
        XCTAssertEqual(card?.title, SurahNames.english[2])
    }

    func testGoesOnWhenTheAppDoesNotAnswer() {
        appPlays()
        output.endVerse()
        wait(1.6)
        XCTAssertEqual(output.played, ["002142", "002143"])
        XCTAssertTrue(session.acknowledge(), "an answer after that is stale")
    }

    func testWaitsLongerForASlowDownload() {
        appPlays()
        output.endVerse()
        XCTAssertFalse(session.acknowledge())
        wait(1.6)
        wait(10)
        XCTAssertEqual(output.played, ["002142"])
        wait(5)
        XCTAssertEqual(output.played, ["002142", "002143"])
    }

    func testPassesCommandsOn() {
        appPlays()
        session.setLengths(Dictionary(uniqueKeysWithValues: page.map { ($0, 10_000) }), reciter: "7")
        session.skip(by: 1)
        session.seek(toBarMs: 25_000)
        session.turnPage(by: 1)
        session.userPause()
        XCTAssertEqual(brain.actions, ["next", "seekTo", "nativePlaying", "pause"])
        XCTAssertFalse(output.isPlaying)
        XCTAssertEqual(output.played, ["002142"])
    }

    // MARK: Locked

    func testGoesOnAtOnceWhileLocked() {
        appPlays()
        lock()
        output.endVerse()
        XCTAssertEqual(output.played, ["002142", "002143"])
        XCTAssertFalse(brain.actions.contains("nativeTrackEnded"))
    }

    func testStopsAfterTheRangeAndTellsTheApp() {
        appPlays()
        lock()
        for _ in page { output.endVerse() }
        XCTAssertEqual(output.played.count, 4)
        XCTAssertFalse(output.isPlaying)
        XCTAssertEqual(card?.isPlaying, false)
        unlock()
        XCTAssertEqual(brain.actions.last, "stop")
    }

    func testPlayAfterTheRangeFinishedStartsItAgain() {
        appPlays()
        lock()
        for _ in page { output.endVerse() }
        session.userPlay()
        XCTAssertEqual(output.played.last, "002142")
    }

    func testKeepsTheListenersRepeats() {
        appPlays(Array(page.prefix(2))) { $0.versePlays = 2; $0.rangePlays = 2 }
        lock()
        for _ in 0..<8 { output.endVerse() }
        XCTAssertEqual(output.played, [
            "002142", "002142", "002143", "002143", "002142", "002142", "002143", "002143",
        ])
        XCTAssertFalse(output.isPlaying)
    }

    func testCountsThePlaysTheAppAlreadyMade() {
        appPlays { $0.versePlays = 3 }
        output.endVerse()
        session.load(cdn(page[0]), index: 0, playing: true)
        lock()
        output.endVerse()
        output.endVerse()
        XCTAssertEqual(output.played, ["002142", "002142", "002142", "002143"])
    }

    func testRepeatsThePage() {
        // Page 23 ends with 2:153.
        appPlays([152, 153, 154].map { Verse(2, $0) }) { $0.repeatPage = true }
        lock()
        for _ in 0..<3 { output.endVerse() }
        XCTAssertEqual(output.played, ["002152", "002153", "002152", "002153"])
    }

    func testHandsTheSessionBackWithoutTouchingTheSound() {
        appPlays { $0.rangePlays = 3 }
        lock()
        output.endVerse()
        output.endVerse()
        output.positionMs = 4000
        let played = output.played
        unlock()
        let adopted = brain.last("adoptNative")
        XCTAssertEqual(adopted?["verses"] as? String, "2:142,2:143,2:144,2:145")
        XCTAssertEqual(adopted?["aya"] as? Int, 2)
        XCTAssertEqual(adopted?["positionMs"] as? Int, 4000)
        XCTAssertEqual(adopted?["rangeRemainingPasses"] as? Int, 3)
        XCTAssertEqual(adopted?["playing"] as? Bool, true)
        XCTAssertEqual(output.played, played)
        // And the app decides again.
        output.endVerse()
        XCTAssertEqual(brain.actions.last, "nativeTrackEnded")
    }

    func testReportsAPauseMadeWhileLocked() {
        appPlays()
        lock()
        session.userPause()
        XCTAssertTrue(brain.sent.isEmpty, "a sleeping app would act on it after unlocking")
        unlock()
        XCTAssertEqual(brain.last("adoptNative")?["playing"] as? Bool, false)
    }

    func testLeavesTheAppAloneWhenNothingHappened() {
        appPlays()
        lock()
        unlock()
        XCTAssertTrue(brain.sent.isEmpty)
    }

    func testSkipsAndSeeksWhileLocked() {
        appPlays()
        session.setLengths(Dictionary(uniqueKeysWithValues: page.map { ($0, 10_000) }), reciter: "7")
        lock()
        session.skip(by: 1)
        XCTAssertEqual(output.played.last, "002143")
        session.seek(toBarMs: 34_000)
        XCTAssertEqual(output.played.last, "002145")
        XCTAssertEqual(output.positionMs, 4000)
        XCTAssertEqual(card?.positionMs, 34_000)
        XCTAssertEqual(card?.totalMs, 40_000)
        session.skip(by: 1)
        XCTAssertEqual(output.played.last, "002145", "the range ends there")
    }

    // MARK: Locked while the app was still loading

    func testStartsTheQueueTheAppHadNoTimeToLoad() {
        session.setQueue([Verse(67, 1), Verse(67, 2)], addresses: [], reciter: "7", start: 0)
        lock()
        XCTAssertEqual(output.played, ["intro"])
        output.endIntro()
        XCTAssertEqual(output.played, ["intro", "067001"])
        output.endVerse()
        // The app wakes up and goes on where it stopped.
        session.load(cdn(Verse(67, 1)), index: 0, playing: true)
        XCTAssertEqual(output.played, ["intro", "067001", "067002"], "playback is not pulled back")
        unlock()
        XCTAssertEqual(brain.last("adoptNative")?["aya"] as? Int, 1)
    }

    func testAnswersABismillahAskedForTooLate() {
        session.setQueue([Verse(67, 1), Verse(67, 2)], addresses: [], reciter: "7", start: 0)
        lock()
        output.endIntro()
        session.playIntro(cdn(Verse(1, 1)))
        XCTAssertEqual(output.played, ["intro", "067001"])
        XCTAssertEqual(brain.actions.last, "nativeIntroEnded")
        XCTAssertTrue(session.acknowledge())
    }

    func testPlaysOnAfterABismillahThatEndedLocked() {
        session.setQueue([Verse(67, 1), Verse(67, 2)], addresses: [], reciter: "7", start: 0)
        session.playIntro(cdn(Verse(1, 1)))
        lock()
        output.endIntro()
        XCTAssertEqual(output.played, ["intro", "067001"])
    }

    func testDoesNotStartAQueueThatFailedLongAgo() {
        session.setQueue(page, addresses: [], reciter: "7", start: 0)
        wait(60)
        lock()
        XCTAssertTrue(output.played.isEmpty)
    }

    func testTakesOverADownloadTheAppLeftUnfinished() {
        appPlays()
        output.endVerse()
        _ = session.acknowledge()
        lock()
        XCTAssertEqual(output.played, ["002142", "002143"])
        // Its download ends after all: the same verse keeps playing.
        session.load(cdn(page[1]), index: 1, playing: true)
        XCTAssertEqual(output.played, ["002142", "002143"])
    }

    // MARK: The car, with the app closed

    func testPlaysASurahPickedInTheCarAndGoesOnToTheNext() {
        brain.isReady = false
        brain.isOnScreen = false
        session.playSurah(112, reciter: "7")
        output.endIntro()
        for _ in 1...4 { output.endVerse() }
        XCTAssertEqual(output.played, ["intro", "112001", "112002", "112003", "112004", "intro"])
        output.endIntro()
        XCTAssertEqual(output.played.last, "113001")
        XCTAssertEqual(card?.title, "Al-Falaq")
        XCTAssertTrue(brain.sent.isEmpty)
    }

    func testTheOpenedAppContinuesWhatTheCarStarted() {
        brain.isReady = false
        brain.isOnScreen = false
        session.playSurah(112, reciter: "7")
        output.endIntro()
        output.endVerse()
        brain.isReady = true
        brain.isOnScreen = true
        session.brainStarted()
        XCTAssertEqual(brain.last("adoptNative")?["verses"] as? String, "112:1,112:2,112:3,112:4")
        XCTAssertEqual(brain.last("adoptNative")?["aya"] as? Int, 1)
    }

    func testTheOpenAppFollowsTheCar() {
        appPlays()
        session.playSurah(112, reciter: "7")
        XCTAssertNil(brain.last("adoptNative"), "not before the first verse")
        output.endIntro()
        XCTAssertEqual(brain.last("adoptNative")?["aya"] as? Int, 0)
        // It still goes on to the next surah.
        for i in 0..<3 {
            output.endVerse()
            session.load(cdn(Verse(112, i + 2)), index: i + 1, playing: true)
        }
        output.endVerse()
        XCTAssertEqual(output.played.last, "intro")
    }

    func testPlayContinuesTheLastQueueInANewProcess() {
        appPlays()
        session.setLengths(Dictionary(uniqueKeysWithValues: page.map { ($0, 10_000) }), reciter: "7")
        lock()
        output.endVerse()
        launch()
        session.userPlay()
        XCTAssertEqual(output.played, ["002143"])
        XCTAssertEqual(card?.positionMs, 10_000)
    }

    func testPlayStartsWithAlFatihahTheFirstTime() {
        session.userPlay()
        XCTAssertEqual(output.played, ["001001"])
    }

    func testTurnsPagesInTheCar() {
        brain.isReady = false
        session.playSurah(67, reciter: "7")
        output.endIntro()
        XCTAssertFalse(session.hasPreviousPage)
        session.turnPage(by: 1)
        XCTAssertEqual(output.played.last, "067013")
        XCTAssertEqual(card?.page, 563)
        session.turnPage(by: 1)
        XCTAssertFalse(session.hasNextPage)
        session.turnPage(by: -1)
        XCTAssertEqual(output.played.last, "067013")
    }

    func testKnowsTheWholeSurahsLength() async {
        library.lengths = Dictionary(uniqueKeysWithValues: QuranLayout.verses(of: 112).map { ($0, 3000) })
        session.playSurah(112, reciter: "7")
        output.endIntro()
        for _ in 0..<50 where card?.totalMs != 12_000 { await Task.yield() }
        XCTAssertEqual(card?.totalMs, 12_000)
    }

    func testPrefersSavedVerses() {
        library.files = [Verse(1, 1)]
        session.userPlay()
        XCTAssertEqual(output.played, ["9_1_1"])
    }

    // MARK: Calls

    func testResumesAfterACallOnlyWhatWasPlaying() {
        appPlays()
        session.interrupted()
        XCTAssertFalse(output.isPlaying)
        session.interruptionEnded(mayResume: true)
        XCTAssertTrue(output.isPlaying)

        session.userPause()
        session.interrupted()
        session.interruptionEnded(mayResume: true)
        XCTAssertFalse(output.isPlaying)
    }

    func testStopInTheAppLeavesNothing() {
        appPlays()
        session.stop()
        XCTAssertNil(card)
        session.update(rules: RecitationRules())
        XCTAssertNil(card)
        lock()
        unlock()
        XCTAssertTrue(brain.sent.allSatisfy { $0.action == "nativePlaying" })
    }
}

final class RecitationRulesTests: XCTestCase {
    func testFindsVersesOnTheBar() {
        let verses = [Verse(1, 1), Verse(1, 2), Verse(1, 3)]
        let timeline = RecitationTimeline(verses, lengthsMs: [verses[0]: 1000, verses[1]: 2000, verses[2]: 3000])!
        XCTAssertEqual(timeline.totalMs, 6000)
        for (position, index, offset) in [(-5, 0, 0), (0, 0, 0), (999, 0, 999), (1000, 1, 0), (3500, 2, 500), (9000, 2, 6000)] {
            let found = timeline.locate(position)
            XCTAssertEqual([found.index, found.offsetMs], [index, offset])
        }
        XCTAssertNil(RecitationTimeline(verses, lengthsMs: [verses[0]: 1000]))
    }

    func testPlacesVersesOnPages() {
        XCTAssertEqual(QuranLayout.page(of: Verse(1, 1), layout1405: false), 1)
        XCTAssertEqual(QuranLayout.page(of: Verse(114, 6), layout1405: false), 604)
        XCTAssertEqual(QuranLayout.page(of: Verse(92, 10), layout1405: false), 596)
        XCTAssertEqual(QuranLayout.page(of: Verse(92, 10), layout1405: true), 595)
        XCTAssertEqual(QuranLayout.verseCounts.reduce(0, +), 6236)
        XCTAssertNil(Verse(key: "1:8"))
        XCTAssertNil(Verse(key: "1"))
    }

    func testNamesFilesAsTheWebCodeDoes() {
        XCTAssertEqual(Reciter.fileName("abdul basit/1", Verse(2, 255)), "abdul_basit_1_2_255.mp3")
        XCTAssertEqual(
            Reciter.named("husary")?.url(of: Verse(2, 5)).absoluteString,
            "https://mirrors.quranicaudio.com/everyayah/Husary_64kbps/002005.mp3")
    }

    func testSplitsTheSurahsForCarsThatShowFew() {
        XCTAssertEqual(CarList.groups(of: 114, limit: 500), [1...114])
        let groups = CarList.groups(of: 114, limit: 12)
        XCTAssertLessThanOrEqual(groups.count, 12)
        XCTAssertEqual(groups.first, 1...10)
        XCTAssertEqual(groups.last, 111...114)
    }
}
