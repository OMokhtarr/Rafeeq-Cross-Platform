import Foundation

/// What makes the sound: one verse at a time (RecitationPlayer.swift).
@MainActor
public protocol RecitationOutput: AnyObject {
    /// Whether it is meant to be playing, also while it loads.
    var isPlaying: Bool { get }
    /// False once the verse ended, failed or was unloaded: playing would be silent.
    var isLoaded: Bool { get }
    /// In the silence after a verse, which still counts as playing.
    var isSilent: Bool { get }
    /// How far into the verse.
    var positionMs: Int { get }
    var speed: Double { get set }
    func load(_ source: URL, fromMs: Int, playing: Bool)
    func loadIntro(_ source: URL)
    func play()
    func pause()
    func stop()
    func seek(toMs: Int)
}

/// The web code that owns the queue and the repeats while it runs
/// (usePlaybackQueue.ts).
@MainActor
public protocol RecitationBrain: AnyObject {
    /// It is listening. It is not when the car opened the app by itself.
    var isReady: Bool { get }
    /// iOS stops the web view's code soon after the app leaves the screen.
    var isOnScreen: Bool { get }
    /// The carAction events of driving-mode.plugin.ts.
    func send(_ action: String, _ details: [String: Any])
}

/// The verses saved on the phone, and what is known of them online.
@MainActor
public protocol RecitationLibrary: AnyObject {
    func saved(_ verse: Verse, reciter: String) -> URL?
    /// Saves verses that are about to play.
    func save(_ verses: [(verse: Verse, source: URL)], reciter: String)
    /// Every verse's length in a surah, or nothing if it can't be learned.
    func lengthsMs(of sura: Int, reciter: Reciter) async -> [Verse: Int]
}

/// What the lock screen and the car show.
public struct RecitationCard: Equatable {
    public var title = ""
    public var page = 0
    public var reciter = ""
    public var positionMs = 0
    public var totalMs = 0
    public var isPlaying = false
    /// 0 while the bar stands still during the silence after a verse.
    public var speed = 1.0
}

/// The recitation being played, the iPhone's counterpart of Android's
/// RafeeqMediaService.
///
/// Two parts take turns deciding what plays next. The web code does while the
/// app is on screen. Otherwise this does: iOS stops the web code when the
/// phone is locked, and it never runs when only the car has opened the app.
/// Returning to the app hands the session back without touching the sound.
@MainActor
public final class RecitationSession {
    /// Runs the work after some seconds, unless the returned closure is called first.
    public typealias Schedule = (TimeInterval, @escaping @MainActor () -> Void) -> () -> Void

    public weak var brain: RecitationBrain?
    /// Told whenever the lock screen's card changes; nil removes it.
    public var onChange: (RecitationCard?) -> Void = { _ in }

    private let output: RecitationOutput
    private let library: RecitationLibrary
    private let defaults: UserDefaults
    private let isArabic: () -> Bool
    private let now: () -> Date
    private let schedule: Schedule

    private struct Queue {
        var verses: [Verse]
        var reciter: String
        /// Addresses the web code looked up, for reciters unknown here.
        var addresses: [Verse: URL] = [:]
        var pages: [Int] = []
    }

    private enum Intro { case brains, ours }

    private var queue: Queue?
    private var index = 0
    /// Times the current verse has started in a row.
    private var play = 1
    private var hasEnded = false
    private var rules = RecitationRules()
    /// A surah picked in the car continues into the next one.
    private var rollsOn = false
    private var timeline: RecitationTimeline?
    private var verseLengthMs = 0
    private var askedForLengths = false

    /// Whether the web code decides what plays next.
    private var brainDrives = false
    /// The web code named a queue but no verse of it has loaded yet.
    private var announcedAt: Date?
    private var intro: Intro?
    /// The verse the web code was asked for and then was too slow to load. It
    /// may still come, and must not pull playback back.
    private var overtaken: Int?
    private var brainAnswered = false
    private var stopWaiting: (() -> Void)?
    /// The last range played to its end while the web code slept.
    private var finished = false
    private var offerAtNextVerse = false
    private var resumeAfterInterruption = false
    private var isShown = false

    /// How long the web code gets to answer, and then to load a slow verse.
    static let answerTime = 1.5
    static let loadingTime = 13.5
    /// A queue announced longer ago than this failed to load in the app.
    static let announcementLife = 10.0

    public init(
        output: RecitationOutput, library: RecitationLibrary, defaults: UserDefaults = .standard,
        isArabic: @escaping () -> Bool, now: @escaping () -> Date = Date.init, schedule: @escaping Schedule
    ) {
        self.output = output
        self.library = library
        self.defaults = defaults
        self.isArabic = isArabic
        self.now = now
        self.schedule = schedule
        let speed = defaults.double(forKey: Key.speed)
        if speed > 0 { output.speed = speed }
        restore()
    }

    // MARK: - From the web code

    /// A new queue. It comes twice: first without addresses, the moment the
    /// listener presses play, then with those the web code looked up.
    public func setQueue(_ verses: [Verse], addresses: [URL], reciter: String, start: Int) {
        guard addresses.isEmpty else {
            guard let queue, queue.reciter == reciter, Set(verses).isSubset(of: queue.verses) else { return }
            for (verse, address) in zip(verses, addresses) where !address.isFileURL {
                self.queue?.addresses[verse] = address
            }
            persist()
            return
        }
        guard verses.indices.contains(start) else { return }
        replaceQueue(Queue(verses: verses, reciter: reciter), at: start)
        rollsOn = false
        brainDrives = true
        announcedAt = now()
    }

    /// Plays one verse the web code chose.
    public func load(_ source: URL, index newIndex: Int, playing: Bool) {
        guard let queue, queue.verses.indices.contains(newIndex) else { return }
        if !brainDrives {
            // Loaded too late: playback went on without it.
            if announcedAt == nil, intro == nil, newIndex == index, output.isLoaded {
                brainDrives = true
                overtaken = nil
                tellPlaying()
                return
            }
            if newIndex == overtaken { return }
        }
        stopWatch()
        brainDrives = true
        announcedAt = nil
        intro = nil
        overtaken = nil
        finished = false
        play = newIndex == index && hasEnded ? play + 1 : 1
        hasEnded = false
        index = newIndex
        verseLengthMs = 0
        isShown = true
        persistIndex()
        output.load(source, fromMs: 0, playing: playing)
        refresh()
    }

    /// Plays the bismillah before the web code's first verse.
    public func playIntro(_ source: URL) {
        // Playback started without it in the meantime; the answer to its
        // acknowledge() tells it so.
        guard brainDrives else { return tellIntroEnded() }
        intro = .brains
        isShown = true
        output.loadIntro(source)
        refresh()
    }

    /// The web code heard that a verse or the bismillah ended. Returns true
    /// when that is old news, because playback went on without it.
    public func acknowledge() -> Bool {
        guard brainDrives else { return true }
        brainAnswered = true
        return false
    }

    /// The web code's repeats, which apply here too once it sleeps.
    public func update(rules: RecitationRules) {
        guard brainDrives else { return }
        self.rules = rules
        refresh()
    }

    public func setLengths(_ lengthsMs: [Verse: Int], reciter: String) {
        guard let queue, queue.reciter == reciter else { return }
        timeline = RecitationTimeline(queue.verses, lengthsMs: lengthsMs)
        defaults.set(queue.verses.map { lengthsMs[$0] ?? 0 }, forKey: Key.lengths)
        refresh()
    }

    public var layout1405: Bool {
        get { defaults.bool(forKey: Key.layout1405) }
        set {
            defaults.set(newValue, forKey: Key.layout1405)
            if let verses = queue?.verses {
                let pages = self.pages(of: verses)
                queue?.pages = pages
            }
            refresh()
        }
    }

    public func resume() { output.play() }

    public func pause() {
        resumeAfterInterruption = false
        stopWatch()
        output.pause()
    }

    public func seek(inVerseMs position: Int) {
        output.seek(toMs: position)
        refresh()
    }

    public func setSpeed(_ speed: Double) {
        guard speed > 0 else { return }
        output.speed = speed
        defaults.set(speed, forKey: Key.speed)
        refresh()
    }

    /// The listener ended the session in the app: nothing is left to resume.
    public func stop() {
        stopWatch()
        announcedAt = nil
        intro = nil
        overtaken = nil
        finished = false
        resumeAfterInterruption = false
        brainDrives = false
        isShown = false
        output.stop()
        onChange(nil)
    }

    public var state: [String: Any] {
        [
            "nativeDriving": !brainDrives && output.isLoaded,
            "coldIndex": brainDrives ? -1 : index,
            "positionMs": output.positionMs,
            "playing": output.isPlaying,
            "resumable": output.isLoaded,
        ]
    }

    /// The web code has just started, knowing nothing: the app was opened, or
    /// iOS had thrown the web view away.
    public func brainStarted() {
        brainDrives = false
        overtaken = nil
        stopWatch()
        if announcedAt != nil, intro == nil { startVerse(index, withIntro: true) }
        handOver()
    }

    /// Gives the web code the session that went on without it.
    public func handOver() {
        guard let brain, brain.isReady, !brainDrives else { return }
        guard intro == nil else {
            offerAtNextVerse = true
            return
        }
        guard let queue, output.isLoaded else {
            if finished {
                finished = false
                brain.send("stop", [:])
            }
            return
        }
        brainDrives = true
        overtaken = nil
        offerAtNextVerse = false
        brain.send("adoptNative", [
            "verses": queue.verses.map(\.key).joined(separator: ","),
            "aya": index,
            "positionMs": output.positionMs,
            "playing": output.isPlaying,
            "reciter": queue.reciter,
            "rangeRemainingPasses": rules.rangePlays ?? -1,
            "repeatVerse": rules.versePlays ?? -1,
            "versePlay": play,
            "repeatPageActive": rules.repeatPage,
            "speed": output.speed,
            "started": true,
            "replace": true,
            "needsUrls": Reciter.named(queue.reciter) == nil && queue.addresses.isEmpty,
        ])
    }

    // MARK: - From the lock screen and the car

    public func userPlay() {
        resumeAfterInterruption = false
        guard output.isLoaded else { return startSaved() }
        output.play()
        tellOrTakeControl("play")
    }

    public func userPause() {
        pause()
        tellOrTakeControl("pause")
    }

    /// Moves by a number of verses.
    public func skip(by step: Int) {
        if isBrainInCharge { return brain!.send(step > 0 ? "next" : "prev", [:]) }
        guard let queue else { return }
        takeControl()
        let target = max(0, index + step)
        if queue.verses.indices.contains(target) {
            startVerse(target)
        } else if rollsOn {
            startNextSurah()
        }
    }

    /// Moves to a position on the card's bar.
    public func seek(toBarMs position: Int) {
        guard output.isLoaded, announcedAt == nil, intro == nil else { return }
        guard let timeline else { return seek(inVerseMs: position) }
        if isBrainInCharge { return brain!.send("seekTo", ["positionMs": position]) }
        takeControl()
        let target = timeline.locate(position)
        if target.index == index {
            output.seek(toMs: target.offsetMs)
            refresh()
        } else {
            startVerse(target.index, fromMs: target.offsetMs, playing: output.isPlaying)
        }
    }

    public static let speeds = [1.0, 1.25, 1.5, 1.75, 2.0]

    public func userSetSpeed(_ speed: Double) {
        setSpeed(speed)
        // It keeps and shows the speed. Arriving late does no harm.
        if brain?.isReady == true { brain?.send("setSpeed", ["positionMs": Int(speed * 1000)]) }
    }

    public func nextSpeed() {
        let faster = Self.speeds.first { $0 > output.speed + 0.01 }
        userSetSpeed(faster ?? Self.speeds[0])
    }

    /// The first verse of the page [step] pages away, if the queue reaches it.
    private func pageStart(_ step: Int) -> Int? {
        guard let pages = queue?.pages, let page = RecitationRules.pageRange(at: index, pages: pages) else { return nil }
        let beyond = step > 0 ? page.upperBound + 1 : page.lowerBound - 1
        return RecitationRules.pageRange(at: beyond, pages: pages)?.lowerBound
    }

    public var hasNextPage: Bool { pageStart(1) != nil }
    public var hasPreviousPage: Bool { pageStart(-1) != nil }
    public var isRepeatingPage: Bool { rules.repeatPage }

    public func turnPage(by step: Int) {
        guard let queue, let target = pageStart(step) else { return }
        if isBrainInCharge {
            let verse = queue.verses[target]
            return brain!.send("jumpToAya", ["aya": verse.aya, "surah": verse.sura])
        }
        takeControl()
        startVerse(target)
    }

    public func toggleRepeatPage() {
        if isBrainInCharge { return brain!.send("replayPage", [:]) }
        takeControl()
        rules.repeatPage.toggle()
        refresh()
    }

    /// Plays a surah picked in the car, then the ones after it.
    public func playSurah(_ sura: Int, reciter: String) {
        let verses = QuranLayout.verses(of: sura)
        guard !verses.isEmpty else { return }
        replaceQueue(Queue(verses: verses, reciter: reciter), at: 0)
        rules = RecitationRules()
        rollsOn = true
        brainDrives = false
        // The app follows along when it is on screen.
        offerAtNextVerse = true
        startVerse(0, withIntro: true)
    }

    // MARK: - From the phone

    /// The app left the screen. Whatever the web code was still preparing has
    /// to start now: iOS suspends an app that has gone quiet.
    public func wentOffScreen() {
        guard brainDrives else { return }
        if stopWaiting != nil {
            overtake(withIntro: false)
        } else if let announcedAt, intro == nil, now().timeIntervalSince(announcedAt) < Self.announcementLife {
            overtake(withIntro: true)
        }
    }

    /// A call or another app took the sound.
    public func interrupted() {
        let wasPlaying = output.isPlaying || stopWaiting != nil
        if stopWaiting != nil { overtake(withIntro: false) }
        output.pause()
        resumeAfterInterruption = wasPlaying
    }

    public func interruptionEnded(mayResume: Bool) {
        if resumeAfterInterruption, mayResume { output.play() }
        resumeAfterInterruption = false
    }

    // MARK: - From the output

    /// The verse ended, and the silence after it.
    public func verseEnded() {
        // The last verse of the queue before this one: the new one is on its way.
        if announcedAt != nil, brainDrives { return }
        hasEnded = true
        let isLast = index + 1 == queue?.verses.count
        guard isBrainInCharge, !(rollsOn && isLast) else { return advance() }
        waitForBrain()
        brain?.send("nativeTrackEnded", ["aya": index])
    }

    public func introEnded() {
        let whose = intro
        intro = nil
        if whose == .ours { return startVerse(index) }
        if isBrainInCharge {
            waitForBrain()
        } else {
            overtake(withIntro: false)
        }
        tellIntroEnded()
    }

    public func failed() {
        if intro != nil { return introEnded() }
        refresh()
    }

    public func playingChanged() {
        if isBrainInCharge {
            tellPlaying()
        } else {
            takeControl()
        }
        refresh()
    }

    public func silenceBegan() { refresh() }

    /// About once a second.
    public func ticked(lengthMs: Int) {
        guard intro == nil, announcedAt == nil else { return }
        if isBrainInCharge {
            brain?.send("nativePosition", [
                "surah": index, "positionMs": output.positionMs, "durationMs": lengthMs,
            ])
        }
        if lengthMs != verseLengthMs {
            verseLengthMs = lengthMs
            if timeline == nil { refresh() }
        }
    }

    // MARK: - Who decides

    private var isBrainInCharge: Bool { brainDrives && brain?.isReady == true && brain?.isOnScreen == true }

    private func takeControl() {
        brainDrives = false
    }

    private func tellOrTakeControl(_ action: String) {
        if isBrainInCharge { brain?.send(action, [:]) } else { takeControl() }
    }

    private func tellPlaying() {
        if brain?.isReady == true { brain?.send("nativePlaying", ["surah": output.isPlaying ? 1 : 0]) }
    }

    private func tellIntroEnded() {
        if brain?.isReady == true { brain?.send("nativeIntroEnded", [:]) }
    }

    private func waitForBrain() {
        stopWatch()
        brainAnswered = false
        stopWaiting = schedule(Self.answerTime) { [weak self] in
            guard let self else { return }
            guard self.brainAnswered else { return self.overtake(withIntro: false) }
            // Awake, so the verse is probably still downloading.
            self.stopWaiting = self.schedule(Self.loadingTime) { [weak self] in
                self?.overtake(withIntro: false)
            }
        }
    }

    private func stopWatch() {
        stopWaiting?()
        stopWaiting = nil
    }

    /// Plays what the web code was asked for and has not delivered.
    private func overtake(withIntro: Bool) {
        stopWatch()
        takeControl()
        if announcedAt != nil {
            overtaken = index
            startVerse(index, withIntro: withIntro)
        } else {
            advance()
            overtaken = finished ? nil : index
        }
    }

    // MARK: - Playing without the web code

    private func advance() {
        takeControl()
        guard let queue else { return }
        switch rules.step(after: index, play: play, pages: queue.pages) {
        case .again: startVerse(index, play: play + 1)
        case let .verse(next): startVerse(next)
        case .finished:
            if rollsOn, queue.verses[index].sura < 114 { startNextSurah() } else { finish() }
        }
    }

    private func startNextSurah() {
        guard let queue, let last = queue.verses.last, last.sura < 114 else { return }
        playSurah(last.sura + 1, reciter: queue.reciter)
    }

    private func finish() {
        index = 0
        persistIndex()
        finished = true
        output.stop()
        refresh()
        if brain?.isOnScreen == true { handOver() }
    }

    /// Play was pressed with nothing loaded: the last queue, or Al-Fatihah.
    private func startSaved() {
        guard let queue else { return playSurah(1, reciter: Reciter.standard.id) }
        takeControl()
        rollsOn = queue.verses == QuranLayout.verses(of: queue.verses[0].sura)
        offerAtNextVerse = true
        startVerse(index, withIntro: true)
    }

    private func startVerse(
        _ newIndex: Int, fromMs: Int = 0, playing: Bool = true, play newPlay: Int = 1, withIntro: Bool = false
    ) {
        guard let queue, queue.verses.indices.contains(newIndex) else { return }
        announcedAt = nil
        finished = false
        intro = nil
        index = newIndex
        play = newPlay
        hasEnded = false
        verseLengthMs = 0
        isShown = true
        persistIndex()
        learnLengths()

        let verse = queue.verses[newIndex]
        let ahead = queue.verses[newIndex...].prefix(4).compactMap { next in
            source(of: next, in: queue).map { (verse: next, source: $0) }
        }
        library.save(ahead.filter { !$0.source.isFileURL }, reciter: queue.reciter)

        // At-Tawbah has none, and in Al-Fatihah it is the first verse.
        let bismillah = Verse(1, 1)
        if withIntro, verse.aya == 1, verse.sura != 1, verse.sura != 9, let source = self.source(of: bismillah, in: queue) {
            intro = .ours
            output.loadIntro(source)
            return refresh()
        }
        guard let source = self.source(of: verse, in: queue) else {
            output.stop()
            return refresh()
        }
        output.load(source, fromMs: fromMs, playing: playing)
        refresh()
        if offerAtNextVerse, brain?.isOnScreen == true { handOver() }
    }

    private func source(of verse: Verse, in queue: Queue) -> URL? {
        library.saved(verse, reciter: queue.reciter)
            ?? queue.addresses[verse]
            ?? Reciter.named(queue.reciter)?.url(of: verse)
    }

    /// The car's bar needs them, and the web code isn't there to send them.
    private func learnLengths() {
        guard timeline == nil, !askedForLengths, let queue, let reciter = Reciter.named(queue.reciter),
              let sura = queue.verses.first?.sura, queue.verses.allSatisfy({ $0.sura == sura }) else { return }
        askedForLengths = true
        Task { [weak self] in
            guard let lengths = await self?.library.lengthsMs(of: sura, reciter: reciter), !lengths.isEmpty else { return }
            guard let self, self.timeline == nil, self.queue?.verses == queue.verses else { return }
            self.setLengths(lengths, reciter: queue.reciter)
        }
    }

    // MARK: - The card

    /// Sends the card again: something on it changed, or the language did.
    public func refresh() {
        guard isShown, let queue else { return }
        let verse = queue.verses[index]
        var card = RecitationCard()
        card.title = (isArabic() ? SurahNames.arabic : SurahNames.english)[verse.sura]
        card.page = queue.pages[index]
        card.reciter = Reciter.named(queue.reciter)?.name ?? ""
        card.isPlaying = output.isPlaying
        card.speed = intro != nil || output.isSilent ? 0 : output.speed
        // Without every verse's length the bar is the current verse's.
        let position = intro == nil && announcedAt == nil && output.isLoaded ? output.positionMs : 0
        card.positionMs = (timeline?.start(of: index) ?? 0) + position
        card.totalMs = timeline?.totalMs ?? verseLengthMs
        onChange(card)
    }

    // MARK: - Kept for the next time

    private enum Key {
        static let verses = "recitation_verses"
        static let reciter = "recitation_reciter"
        static let addresses = "recitation_addresses"
        static let index = "recitation_index"
        static let lengths = "recitation_lengths"
        static let speed = "recitation_speed"
        static let layout1405 = "recitation_layout_1405"
    }

    private func pages(of verses: [Verse]) -> [Int] {
        let layout1405 = self.layout1405
        return verses.map { QuranLayout.page(of: $0, layout1405: layout1405) }
    }

    private func replaceQueue(_ new: Queue, at start: Int) {
        stopWatch()
        if queue?.verses != new.verses || queue?.reciter != new.reciter {
            timeline = nil
            defaults.removeObject(forKey: Key.lengths)
        }
        queue = new
        queue?.pages = pages(of: new.verses)
        index = start
        play = 1
        hasEnded = false
        askedForLengths = false
        announcedAt = nil
        intro = nil
        overtaken = nil
        finished = false
        persist()
        persistIndex()
    }

    private func persist() {
        guard let queue else { return }
        defaults.set(queue.verses.map(\.key), forKey: Key.verses)
        defaults.set(queue.reciter, forKey: Key.reciter)
        defaults.set(
            Dictionary(uniqueKeysWithValues: queue.addresses.map { ($0.key.key, $0.value.absoluteString) }),
            forKey: Key.addresses)
    }

    private func persistIndex() { defaults.set(index, forKey: Key.index) }

    private func restore() {
        let verses = (defaults.stringArray(forKey: Key.verses) ?? []).compactMap(Verse.init(key:))
        guard !verses.isEmpty, let reciter = defaults.string(forKey: Key.reciter) else { return }
        var saved = Queue(verses: verses, reciter: reciter)
        for (key, address) in defaults.dictionary(forKey: Key.addresses) as? [String: String] ?? [:] {
            if let verse = Verse(key: key) { saved.addresses[verse] = URL(string: address) }
        }
        saved.pages = pages(of: verses)
        queue = saved
        index = min(max(0, defaults.integer(forKey: Key.index)), verses.count - 1)
        if let lengths = defaults.array(forKey: Key.lengths) as? [Int], lengths.count == verses.count {
            timeline = RecitationTimeline(verses, lengthsMs: Dictionary(zip(verses, lengths)) { first, _ in first })
        }
    }
}
