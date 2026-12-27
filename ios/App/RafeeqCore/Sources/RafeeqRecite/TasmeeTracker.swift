import Foundation
import TasmeeEngine

/// Follows one recitation from what Tasmee's recognizer hears, without the
/// microphone. The same rules as Android's TasmeeBackend.kt; change both
/// together:
///  - Without a hint, what is heard goes to the SDK's detector. When it finds
///    the place, a session runs from there to the end of the surah, and what
///    was heard from the place on is graded at once.
///  - With a hint (the quiz), the session starts at the hinted word.
///  - Every hypothesis is graded on a copy of the committed session; only a
///    final moves it on, and a partial unchanged for 350 ms has its tail judged.
///  - Like the SDK's own TasmeeChecker, the take is cut at each ayah's end
///    (`AyahCut`), so its tajweed is graded without waiting for a pause. SDK
///    0.4.9 lost the first words of an ayah read on at that cut; since 0.8.1
///    the engine waits for a gap between two consonants.
///  - The engine is told which ayah is being recited (`ExpectedAyah`): it reads
///    doubtful sounds against that ayah and its neighbours. It expects nothing
///    while the place is not known, nor for the rest of a take the reciter was
///    lost in.
///  - Three wrong words in a row drop the session and look for the place again.
///  - At the end of a surah the next one opens from ayah 1.
///
/// Main queue only, like the SDK.
final class TasmeeTracker {
    private let lastWords: [String: String]
    private let resetStream: () -> Void
    private let expected: ExpectedAyah
    private let onWords: ([ReciteWord], Bool, [ReciteNote]) -> Void
    private let lane = TasmeePhonemeLane()
    private var detector: TasmeeAutoDetector!
    private var ended = false

    /// The current take's text so far; empty between takes.
    private var takeHeard = ""
    /// The start of the take that the detector must not see: heard before a
    /// relocation and already graded at the place that was lost.
    private var detectorSkip = HeardPrefix.none

    // The session being graded; nil while the place is not known.
    private var surah = 0
    private var committed: [TrackedAyah]?
    private var window: TasmeeWindow?
    private var notes: TasmeeNotes?
    private var ayahCut = AyahCut()
    private var pendingPartial = ""
    /// The start of the take that came before the recitation.
    private var dropPrefix = HeardPrefix.none
    /// What a partial completed, while the take's own final is still to come.
    private var finishing: [TrackedAyah]?
    /// Surah 114 is complete: nothing more to grade.
    private var finished = false

    private var settle: DispatchWorkItem?
    private var finishWait: DispatchWorkItem?

    /// The span table must be loaded already. `lastWords` is keyed "surah:ayah" (see `LastWords`);
    /// `resetStream` cuts the recognizer's take; `expect` tells it which ayah is
    /// being recited, or 0, 0 while that is not known.
    init(
        hint: ReciteHint?, lastWords: [String: String], resetStream: @escaping () -> Void,
        expect: @escaping (_ surah: Int, _ ayah: Int) -> Void,
        onWords: @escaping ([ReciteWord], Bool, [ReciteNote]) -> Void
    ) {
        self.lastWords = lastWords
        self.resetStream = resetStream
        expected = ExpectedAyah(tell: expect)
        self.onWords = onWords
        let only = hint?.surah
        detector = TasmeeAutoDetector(
            locator: {
                if let only { return SurahLocators.shared.locator(only) }
                return TasmeeAyahLocator.get()
            },
            onHeard: { _ in },
            onAmbiguous: { _ in },
            onResult: { [weak self] in self?.detected($0) })
        expected.unknown()
        // A hint outside the span table falls back to finding the place in its surah.
        if let hint { track(hint.surah, from: hint.ayah, word: hint.word) }
    }

    /// Something heard now would be graded: the place is known, and the Quran
    /// not complete.
    var isFollowing: Bool { committed != nil }

    /// Nothing more is reported.
    func end() {
        ended = true
        untrack()
        detector.reset()
    }

    // MARK: - What the recognizer heard

    func heardPartial(_ text: String) {
        if ended || finished { return }
        takeHeard = text
        if committed == nil {
            detector.onPartial(HeardText.drop(takeHeard, detectorSkip))
        } else {
            trackPartial(text)
        }
    }

    func heardFinal(_ text: String) {
        if ended || finished { return }
        takeHeard = text
        if committed == nil {
            detector.onFinal(HeardText.drop(takeHeard, detectorSkip))
        } else {
            settle?.cancel()
            pendingPartial = ""
            let heard = HeardText.drop(text, dropPrefix)
            dropPrefix = .none
            judge(heard, isFinal: true, judgeTail: true)
            // The take's final did not complete the session: the partial's verdicts stand.
            if let finishing { complete(finishing) }
        }
        // The next take starts empty: nothing of it was heard before a relocation.
        takeHeard = ""
        detectorSkip = .none
        expected.takeEnded()
    }

    private func trackPartial(_ text: String) {
        if finishing != nil { return }
        let heard = HeardText.drop(text, dropPrefix)
        pendingPartial = heard
        judge(heard, isFinal: false, judgeTail: false)
        settle?.cancel()
        if committed != nil, HeardText.letterCount(heard) > 0 {
            settle = after(TasmeeChecker.TAIL_SETTLE_MS) { tracker in
                tracker.judge(tracker.pendingPartial, isFinal: false, judgeTail: true)
            }
        }
    }

    // MARK: - Finding the place

    private func detected(_ result: TasmeeAyahLocator.Result) {
        if ended { return }
        // Not found: listen afresh. The app's own silence timeout ends a
        // session where the reciter has stopped.
        guard case .found(let hit) = result, track(hit.sura, from: hit.ayah, word: hit.word) else {
            return detector.reset()
        }
        let handOff = detector.handOff(hit.heardStart)
        // The detector's open segment is the take less detectorSkip; the session grades the take.
        let skipped = HeardText.letterCount(takeHeard) - HeardText.letterCount(HeardText.drop(takeHeard, detectorSkip))
        let before = skipped + handOff.dropPrefix
        detectorSkip = .none
        if let final = handOff.final { judge(final, isFinal: true, judgeTail: true) }
        if committed == nil { return }
        dropPrefix = HeardText.prefix(takeHeard, before)
        if HeardText.letterCount(takeHeard) > before { trackPartial(takeHeard) }
    }

    // MARK: - Grading

    /// Grade from `word` of `surah`:`ayah` to the end of the surah. False, and
    /// nothing changed, when the span table has no such ayah.
    @discardableResult
    private func track(_ surah: Int, from ayah: Int, word: Int) -> Bool {
        guard ayah >= 1, let table = TasmeePhonemeSpans.load() else { return false }
        var last = ayah - 1
        while table["\(surah):\(last + 1)"] != nil { last += 1 }
        if last < ayah { return false }
        // The lane reads one thing from a word's text: whether an ayah ends on a ta marbuta.
        let session = TrackedSession.of(sura: surah, from: ayah, to: last) { a, w in
            w == (table["\(surah):\(a)"]?.cuts.count ?? 0) - 1 ? lastWords["\(surah):\(a)"] ?? "" : ""
        }
        if session.size == 0 { return false }
        let skip = min(max(word, 0), session[0].words.count)
        for w in 0..<skip { session.exclude(WordRef(0, w)) }
        if skip > 0 { session.advanceCursorAfter(WordRef(0, skip - 1)) }
        untrack()
        self.surah = surah
        committed = session.snapshot()
        window = TasmeeWindow(surah: surah)
        notes = TasmeeNotes(surah: surah)
        ayahCut = AyahCut()
        expectCurrentAyah(of: session)
        return true
    }

    private func expectCurrentAyah(of session: TrackedSession) {
        expected.at(surah, session[session.currentAyahIndex()].ayahNumber)
    }

    /// Drop the session, and what the lane carried over from it.
    private func untrack() {
        settle?.cancel()
        finishWait?.cancel()
        committed = nil
        window = nil
        notes = nil
        pendingPartial = ""
        dropPrefix = .none
        finishing = nil
        lane.reset()
    }

    /// The SDK's TasmeeChecker.judge, with the window sent after each grade.
    private func judge(_ text: String, isFinal: Bool, judgeTail: Bool) {
        guard let base = committed else { return }
        let session = TrackedSession(base)
        guard lane.judge(session, sura: surah, text: text, isFinal: isFinal, judgeTail: judgeTail) == .graded else {
            // A final settles the window even when it changed nothing.
            if isFinal { send(base, isFinal: true) }
            return
        }
        let now = session.snapshot()
        if isFinal { committed = now }
        guard send(now, isFinal: isFinal) else { return }
        guard session.allComplete else {
            expectCurrentAyah(of: session)
            let current = session.currentAyahIndex()
            if ayahCut.isDue(ayah: current, begun: now[current].firstUnjudgedIndex > 0) { resetStream() }
            return
        }
        if isFinal { return nextSurah() }
        // A madd or ghunnah is measured in finals only: cut the take, and
        // complete on its final, or after a while on what this partial graded.
        if finishing == nil {
            resetStream()
            finishWait = after(TasmeeChecker.FINISH_WAIT_MS) { tracker in
                if let ayahs = tracker.finishing { tracker.complete(ayahs) }
            }
        }
        finishing = now
    }

    private func complete(_ ayahs: [TrackedAyah]) {
        committed = ayahs
        if send(ayahs, isFinal: true) { nextSurah() }
    }

    /// The surah is complete: go on to the next one, or stop at the last.
    private func nextSurah() {
        if surah < 114, track(surah + 1, from: 1, word: 0) {
            resetStream()
        } else {
            untrack()
            finished = true
        }
    }

    /// Send the window for `ayahs`. False when Tasmee lost the reciter: the
    /// session is dropped and the detector looks for the place again.
    @discardableResult
    private func send(_ ayahs: [TrackedAyah], isFinal: Bool) -> Bool {
        let graded = words(of: ayahs)
        guard let update = window?.update(graded, isFinal: isFinal) else { return true }
        // A madd, ghunnah or qalqalah is measured in finals only.
        let changed = update.isFinal ? notes?.update(graded, cutAt: update.cutAt) ?? [] : []
        if !update.window.isEmpty || update.isFinal { onWords(update.window, update.isFinal, changed) }
        if !update.relocate { return true }
        untrack()
        expected.lost()
        // The rest of this take reaches the detector without what was already heard of it.
        detectorSkip = HeardText.prefix(takeHeard, HeardText.letterCount(takeHeard))
        detector.reset()
        return false
    }

    /// Excluded words come before where the session started: never heard, never sent.
    private func words(of ayahs: [TrackedAyah]) -> [TasmeeWindow.Word] {
        ayahs.flatMap { ayah in
            ayah.words.enumerated().compactMap { i, word in
                word.excluded
                    ? nil
                    : TasmeeWindow.Word(
                        ayah: ayah.ayahNumber, index: i, status: word.status, spoken: word.spokenText,
                        reason: word.reason)
            }
        }
    }

    // MARK: -

    private func after(_ milliseconds: Int, _ work: @escaping (TasmeeTracker) -> Void) -> DispatchWorkItem {
        let item = DispatchWorkItem { [weak self] in
            if let self { work(self) }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + .milliseconds(milliseconds), execute: item)
        return item
    }
}

/// Locators over one surah each, for the quiz. The detector asks off the main queue.
private final class SurahLocators {
    static let shared = SurahLocators()

    private let lock = NSLock()
    private var made: [Int: TasmeeAyahLocator] = [:]

    func locator(_ surah: Int) -> TasmeeAyahLocator? {
        lock.lock()
        defer { lock.unlock() }
        if let locator = made[surah] { return locator }
        guard let table = TasmeePhonemeSpans.load() else { return nil }
        var rows: [TasmeeAyahLocator.Row] = []
        while let ayah = table["\(surah):\(rows.count + 1)"] {
            rows.append(TasmeeAyahLocator.Row(surah, rows.count + 1, ayah.phonemes, ayah.cuts))
        }
        if rows.isEmpty { return nil }
        let locator = TasmeeAyahLocator(rows)
        made[surah] = locator
        return locator
    }
}
