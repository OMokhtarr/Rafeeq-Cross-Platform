package com.rafeeq.quranquiz.recite

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.goldenquran.tasmee.MistakeReason
import org.goldenquran.tasmee.TasmeeAutoDetector
import org.goldenquran.tasmee.TasmeeAyahLocator
import org.goldenquran.tasmee.TasmeeChecker
import org.goldenquran.tasmee.TasmeeEngine
import org.goldenquran.tasmee.TasmeePhonemeLane
import org.goldenquran.tasmee.TasmeePhonemeSpans
import org.goldenquran.tasmee.TasmeeRecording
import org.goldenquran.tasmee.TrackedAyah
import org.goldenquran.tasmee.TrackedSession
import org.goldenquran.tasmee.WordMatchStatus
import org.goldenquran.tasmee.WordRef
import org.json.JSONObject

/**
 * Tasmee (Golden Quran), fully offline: the model and the span table ship in the SDK's AAR.
 *
 * The SDK's [TasmeeChecker] grades one known passage. This is the same glue, rewritten so
 * the engine also feeds [TasmeeAutoDetector] while the place is not known yet:
 *  - Without a hint, partials and finals go to the detector. When it finds the place, a
 *    [TrackedSession] runs from there to the end of the surah, and what the detector heard
 *    from the place on is graded at once.
 *  - With a hint (the quiz), the session starts at the hinted word.
 *  - Once tracking, every hypothesis is graded on a copy of the committed session; only a
 *    final moves the baseline on, and a partial unchanged for 350 ms has its tail judged.
 *  - Like [TasmeeChecker], the take is cut at each ayah's end ([AyahCut]), so its tajweed is
 *    graded without waiting for a pause. SDK 0.4.9 lost the first words of an ayah read on
 *    at that cut; since 0.8.1 the engine waits for a gap between two consonants.
 *  - The engine is told which ayah is being recited ([ExpectedAyah]): it reads doubtful sounds
 *    against that ayah and its neighbours. It expects nothing while the place is not known,
 *    nor for the rest of a take the reciter was lost in.
 *  - [TasmeeWindow] turns each grade into the window JS gets. Three WRONG words in a row
 *    (a repeated ayah, a jump) drop the session and go back to the detector.
 *  - Inside a take the lane drops what it cannot match, and a take ends only at a pause. So when
 *    much is heard and no new word placed ([StallWatch]), the detector looks for the place too,
 *    while the session goes on. Whichever places the reciter first wins.
 *  - To find a lost place again, a second detector searches the current surah alone: it settles
 *    where the whole Qur'an still has several places that fit.
 *  - At the end of a surah the next one opens from ayah 1; after surah 114 it stays done.
 *
 * Everything here runs on the main thread: the engine and the detector call back on it,
 * and [RafeeqRecitePlugin] calls in on it. The SDK opens the mic itself, so [ReciteMic] is
 * not used. Each run gets its own [TasmeeEngine], released at [stop], so a late final from
 * a stopped run can never reach the next one. Its mic opens only [MicHandover.WAIT_MS] after the
 * last engine was released (one engine waits for its own last AudioRecord, but nothing in the
 * SDK says when a released engine's has closed), and a mic-unavailable is retried once.
 * An SDK call that throws while loading or starting ends the run with an error, never the app.
 */
class TasmeeBackend(context: Context) : ReciteBackend {

    private val ctx = context.applicationContext
    private val main = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val lane = TasmeePhonemeLane(ctx)

    /** Bumped by every [start] and [stop]: work begun for an older run is dropped. */
    private var run = 0
    private var engine: TasmeeEngine? = null
    /** Loaded by [prepare] for the next run. */
    private var warm: TasmeeEngine? = null
    private var sink: ReciteSink? = null
    private var detector: TasmeeAutoDetector? = null
    /** Searches the current surah alone while the place is looked for again. */
    private var nearDetector: TasmeeAutoDetector? = null
    /** The place is looked for while the session is still graded, as it stalled. */
    private var probing = false
    private var stall = StallWatch()
    /** The quiz's surah: the only one ever searched. */
    private var onlySurah: Int? = null
    /** When [ReciteSink.heard] was last called (elapsedRealtime). */
    private var heardAt = 0L
    private var startJob: Job? = null
    /** This run has already retried a mic-unavailable. */
    private var micRetried = false

    /** The current take's text so far; empty between takes. */
    private var takeHeard = ""
    /**
     * The start of the current take that the detectors must not see: what was heard up to the
     * last word placed before the place was lost or the session stalled.
     */
    private var detectorSkip = HeardPrefix.NONE

    /** What this run's engine is told to expect; null between runs. */
    private var expected: ExpectedAyah? = null

    // The session being graded; null while the place is not known.
    private var sura = 0
    private var committed: List<TrackedAyah>? = null
    private var window: TasmeeWindow? = null
    /** The words of the last interim, until a final settles them. */
    private var openWindow: List<OutWord> = emptyList()
    /** The furthest word sent in this session, as (ayah, word). */
    private var furthest = 0 to 0
    private var notes: TasmeeNotes? = null
    private var ayahCut = AyahCut()
    private var pendingPartial = ""
    /** The start of this take that came before the recitation (detector hand-off). */
    private var dropPrefix = HeardPrefix.NONE
    /** What a partial completed, while the take's own final is still to come. */
    private var finishing: List<TrackedAyah>? = null
    /** Surah 114 is complete: nothing more to grade. */
    private var finished = false

    /** Called when a run that is finishing has ended; null when none is. */
    private var finishDone: (() -> Unit)? = null
    /** When a finishing run ends at the latest (elapsedRealtime). */
    private var finishBy = 0L
    private val endRun = Runnable { stop() }

    private val settle = Runnable { judge(pendingPartial, isFinal = false, judgeTail = true) }
    private val finishWait = Runnable { finishing?.let(::complete) }

    override fun prepare(onProgress: (Long, Long) -> Unit, done: (String?) -> Unit) {
        if (warm == null) {
            val created = newEngine()
            try {
                created.prepare()
            } catch (e: Throwable) {
                runCatching { created.release() }
                throw e
            }
            warm = created
        }
        scope.launch {
            val ready = withContext(Dispatchers.IO) {
                runCatching { TasmeePhonemeSpans.load(ctx) != null && TasmeeAyahLocator.get(ctx) != null }
                    .onFailure { Log.w(TAG, "model failed to load", it) }
                    .getOrDefault(false)
            }
            done(if (ready) null else "model-load-failed")
        }
    }

    override fun start(hint: Hint?, sink: ReciteSink, recording: TasmeeRecording?) {
        stop()
        val id = run
        this.sink = sink
        val engine = (warm ?: newEngine()).also { warm = null }
        this.engine = engine
        // The retry after a busy mic starts this same engine, so it goes on in the same file.
        engine.recording = recording
        onlySurah = hint?.surah
        detector = newDetector(id, onlySurah)
        startJob = scope.launch {
            try {
                val ready = withContext(Dispatchers.IO) {
                    CorpusLastWords.load(ctx)
                    TasmeePhonemeSpans.load(ctx) != null
                }
                if (id != run) return@launch
                if (!ready) return@launch fail("model-load-failed")
                expected = ExpectedAyah { surah, ayah -> engine.expect(surah, ayah) }.also { it.unknown() }
                // A hint outside the span table falls back to finding the place in its surah.
                if (hint != null) track(hint.surah, hint.ayah, hint.word)
                val wait = MicHandover.waitFrom(SystemClock.elapsedRealtime())
                if (wait > 0) delay(wait)
                engine.start()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                Log.w(TAG, "engine failed to start", e)
                if (id == run) fail("engine-crashed")
            }
        }
    }

    override fun stop() {
        run++
        startJob?.cancel()
        startJob = null
        main.removeCallbacks(settle)
        main.removeCallbacks(finishWait)
        stopSearching()
        detector = null
        stall = StallWatch()
        heardAt = 0
        engine?.let {
            // A failed release must not keep the rest of the run from being cleared.
            runCatching { it.release() }.onFailure { e -> Log.w(TAG, "engine failed to release", e) }
            MicHandover.released(SystemClock.elapsedRealtime())
        }
        engine = null
        expected = null
        sink = null
        untrack()
        finished = false
        micRetried = false
        takeHeard = ""
        main.removeCallbacks(endRun)
        // Last: whoever waits may start the next run.
        finishDone.also { finishDone = null }?.invoke()
    }

    override fun finish(done: () -> Unit) {
        val engine = engine
        // Nothing would be graded: not listening yet, place not known, or already finishing.
        if (engine == null || startJob?.isActive == true || !following() || finishDone != null) {
            stop()
            return done()
        }
        finishDone = done
        finishBy = SystemClock.elapsedRealtime() + FINISH_MAX_MS
        main.postDelayed(endRun, FINISH_MAX_MS)
        // The mic closes, and what was still being heard arrives as the last finals.
        runCatching { engine.stop() }.onFailure {
            Log.w(TAG, "engine failed to stop", it)
            stop()
        }
    }

    /** Something heard now would be graded: the place is known, and the Qur'an not complete. */
    private fun following() = committed != null

    /** While finishing: end soon after the latest final, or at once when the place is lost. */
    private fun continueFinishing() {
        if (finishDone == null) return
        // A queued final can come before the last one.
        val wait = if (following()) minOf(FINISH_QUIET_MS, finishBy - SystemClock.elapsedRealtime()) else 0
        main.removeCallbacks(endRun)
        main.postDelayed(endRun, maxOf(wait, 0))
    }

    override fun release() {
        stop()
        runCatching { warm?.release() }.onFailure { Log.w(TAG, "engine failed to release", it) }
        warm = null
        scope.cancel()
    }

    // ---- engine ---------------------------------------------------------------------------

    private fun newEngine(): TasmeeEngine {
        var self: TasmeeEngine? = null
        val created = TasmeeEngine(
            ctx,
            onPartial = { if (engine === self) onPartial(it) },
            onFinal = {
                if (engine === self) {
                    onFinal(it)
                    continueFinishing()
                }
            },
            onError = { if (engine === self) onEngineError(it) else if (warm === self) dropWarm(it) },
            onListening = {},
            onLevel = { _, _ -> },
        )
        self = created
        return created
    }

    /** The engine loaded ahead failed: the next run makes its own, and reports what goes wrong. */
    private fun dropWarm(reason: String) {
        Log.w(TAG, "warm engine error: $reason")
        val failed = warm ?: return
        warm = null
        // Not from inside its own callback.
        main.post { runCatching { failed.release() } }
    }

    private fun onEngineError(reason: String) {
        val code = when (reason) {
            "mic-unavailable", "mic-silent" -> "mic-unavailable"
            "model-load-failed" -> "model-load-failed"
            else -> "engine-crashed"
        }
        Log.w(TAG, "engine error: $reason")
        val engine = engine
        if (reason == "mic-unavailable" && !micRetried && engine != null && finishDone == null) {
            // Most likely the last run's AudioRecord was still closing: try once more.
            micRetried = true
            val id = run
            startJob = scope.launch {
                delay(MicHandover.WAIT_MS)
                if (id != run) return@launch
                try {
                    engine.start()
                } catch (e: Throwable) {
                    Log.w(TAG, "engine failed to restart", e)
                    fail("engine-crashed")
                }
            }
            return
        }
        fail(code)
    }

    /** Report [code] and end the run. */
    private fun fail(code: String) {
        val to = sink
        stop()
        to?.error(code, reciteErrorMessage(code))
    }

    private fun onPartial(text: String) {
        if (finished) return
        hear(text)
        if (committed != null) trackPartial(text)
        if (committed != null && finishing == null && !probing && stall.isStalled) {
            Log.d(TAG, "stalled in surah $sura: looking for the place")
            searchAgain(HeardText.prefix(takeHeard, stall.placedAt))
            probing = true
        }
        if (committed == null || probing) {
            val heard = HeardText.drop(takeHeard, detectorSkip)
            detector?.onPartial(heard)
            nearDetector?.onPartial(heard)
        }
    }

    private fun hear(text: String) {
        takeHeard = text
        stall.heard(HeardText.letterCount(text))
        val now = SystemClock.elapsedRealtime()
        if (now - heardAt >= HEARD_EVERY_MS) {
            heardAt = now
            sink?.heard()
        }
    }

    private fun trackPartial(text: String) {
        if (finishing != null) return
        val heard = HeardText.drop(text, dropPrefix)
        pendingPartial = heard
        judge(heard, isFinal = false, judgeTail = false)
        main.removeCallbacks(settle)
        if (committed != null && heard.isNotBlank()) main.postDelayed(settle, TasmeeChecker.TAIL_SETTLE_MS)
    }

    private fun onFinal(text: String) {
        if (finished) return
        hear(text)
        val following = committed != null
        if (following) {
            main.removeCallbacks(settle)
            pendingPartial = ""
            val heard = HeardText.drop(text, dropPrefix)
            dropPrefix = HeardPrefix.NONE
            judge(heard, isFinal = true, judgeTail = true)
            // The take's final did not complete the session: the partial's verdicts stand.
            finishing?.let(::complete)
        }
        if (!following || probing) {
            val heard = HeardText.drop(takeHeard, detectorSkip)
            detector?.onFinal(heard)
            nearDetector?.onFinal(heard)
        }
        // The next take starts empty: nothing of it was heard before a relocation.
        takeHeard = ""
        detectorSkip = HeardPrefix.NONE
        stall.takeEnded()
        expected?.takeEnded()
    }

    // ---- finding the place ------------------------------------------------------------------

    /** A detector over the whole Qur'an, or over [surah] alone (a quiz hint). */
    private fun newDetector(id: Int, surah: Int?): TasmeeAutoDetector {
        var self: TasmeeAutoDetector? = null
        val created = TasmeeAutoDetector(
            scope,
            locator = { if (surah == null) TasmeeAyahLocator.get(ctx) else surahLocator(surah) },
            onHeard = {},
            onAmbiguous = {},
            onResult = { result -> self?.let { if (id == run) onDetected(it, result) } },
        )
        self = created
        return created
    }

    /** Look for the place afresh, in the current surah and in the whole Qur'an, past [skip]. */
    private fun searchAgain(skip: HeardPrefix) {
        stopSearching()
        detectorSkip = skip
        if (onlySurah == null) nearDetector = newDetector(run, sura)
    }

    private fun stopSearching() {
        detector?.reset()
        nearDetector?.reset()
        nearDetector = null
        probing = false
        detectorSkip = HeardPrefix.NONE
    }

    private fun onDetected(detector: TasmeeAutoDetector, result: TasmeeAyahLocator.Result) {
        if (detector !== this.detector && detector !== nearDetector) return
        if (result !is TasmeeAyahLocator.Result.Found) {
            // GaveUp: nothing is sent; listen afresh, and the app's silence timeout ends a
            // session where the reciter has stopped.
            detector.reset()
            return
        }
        val hit = result.hit
        val unsettled = openWindow
        // What the open take holds before the place must not be corrected towards it (ExpectedAyah).
        if (probing && takeHeard.isNotEmpty()) expected?.lost()
        if (!track(hit.sura, hit.ayah, hit.word)) {
            detector.reset()
            return
        }
        // The session that stalled ends here: what it last showed stands.
        if (unsettled.isNotEmpty()) sink?.words(unsettled, isFinal = true)
        val handOff = detector.handOff(hit.heardStart)
        // The detector's open segment is the take less detectorSkip; the session grades the take.
        val skipped = HeardText.letterCount(takeHeard) - HeardText.letterCount(HeardText.drop(takeHeard, detectorSkip))
        val before = skipped + handOff.dropPrefix
        stopSearching()
        handOff.final?.let { judge(it, isFinal = true, judgeTail = true) }
        if (committed == null) return
        dropPrefix = HeardText.prefix(takeHeard, before)
        if (HeardText.letterCount(takeHeard) > before) trackPartial(takeHeard)
    }

    private val surahLocators = HashMap<Int, TasmeeAyahLocator>()

    /** A locator over one surah. Called off the main thread, by the detector. */
    private fun surahLocator(surah: Int): TasmeeAyahLocator? {
        synchronized(surahLocators) {
            surahLocators[surah]?.let { return it }
            val table = TasmeePhonemeSpans.load(ctx) ?: return null
            val rows = ArrayList<TasmeeAyahLocator.Row>()
            var ayah = 1
            while (true) {
                val row = table["$surah:$ayah"] ?: break
                rows += TasmeeAyahLocator.Row(surah, ayah, row.phonemes, row.cuts)
                ayah++
            }
            if (rows.isEmpty()) return null
            return TasmeeAyahLocator(rows).also { surahLocators[surah] = it }
        }
    }

    // ---- grading ----------------------------------------------------------------------------

    /**
     * Grade from [word] of [surah]:[ayah] to the end of the surah. False (and nothing
     * changed) when the span table has no such ayah.
     */
    private fun track(surah: Int, ayah: Int, word: Int): Boolean {
        val table = TasmeePhonemeSpans.load(ctx) ?: return false
        var last = ayah - 1
        while (table["$surah:${last + 1}"] != null) last++
        if (ayah < 1 || last < ayah) return false
        val lastWords = CorpusLastWords.load(ctx)
        // The lane reads one thing from a word's text: whether an ayah ends on a ta marbuta.
        val session = TrackedSession.of(ctx, surah, ayah, last) { a, w ->
            if (w == (table["$surah:$a"]?.cuts?.size ?: 0) - 1) lastWords["$surah:$a"].orEmpty() else ""
        }
        if (session.size == 0) return false
        val skip = word.coerceIn(0, session[0].words.size)
        for (w in 0 until skip) session.exclude(WordRef(0, w))
        if (skip > 0) session.advanceCursorAfter(WordRef(0, skip - 1))
        untrack()
        sura = surah
        committed = session.snapshot()
        window = TasmeeWindow(surah)
        furthest = 0 to 0
        stall.sessionBegan()
        notes = TasmeeNotes(surah)
        ayahCut = AyahCut()
        expectCurrentAyah(session)
        return true
    }

    private fun expectCurrentAyah(session: TrackedSession) {
        expected?.at(sura, session[session.currentAyahIndex()].ayahNumber)
    }

    /** Drop the session (and what the lane carried over from it). */
    private fun untrack() {
        main.removeCallbacks(settle)
        main.removeCallbacks(finishWait)
        committed = null
        window = null
        openWindow = emptyList()
        notes = null
        pendingPartial = ""
        dropPrefix = HeardPrefix.NONE
        finishing = null
        lane.reset()
    }

    /** [TasmeeChecker.judge], with the window sent after each grade. */
    private fun judge(text: String, isFinal: Boolean, judgeTail: Boolean) {
        val base = committed ?: return
        val session = TrackedSession(base)
        if (lane.judge(session, sura, text, isFinal, judgeTail) != TasmeePhonemeLane.Outcome.GRADED) {
            // A final settles the window even when it changed nothing.
            if (isFinal) send(base, isFinal = true)
            return
        }
        val now = session.snapshot()
        if (isFinal) committed = now
        if (!send(now, isFinal)) return
        if (session.allComplete && !isFinal) {
            // A madd or ghunnah is measured in finals only: cut the take, and complete on its
            // final (or after FINISH_WAIT_MS on what this partial graded).
            if (finishing == null) {
                engine?.resetStream()
                main.postDelayed(finishWait, TasmeeChecker.FINISH_WAIT_MS)
            }
            finishing = now
            return
        }
        if (session.allComplete) return nextSurah()
        expectCurrentAyah(session)
        val current = session.currentAyahIndex()
        if (ayahCut.isDue(current, begun = now[current].firstUnjudgedIndex > 0)) {
            Log.d(TAG, "cut before $sura:${now[current].ayahNumber}")
            engine?.resetStream()
        }
    }

    private fun complete(ayahs: List<TrackedAyah>) {
        committed = ayahs
        if (send(ayahs, isFinal = true)) nextSurah()
    }

    /** The surah is complete: go on to the next one from ayah 1, or stop at the last. */
    private fun nextSurah() {
        if (sura < LAST_SURAH && track(sura + 1, 1, 0)) {
            engine?.resetStream()
        } else {
            untrack()
            finished = true
        }
    }

    /**
     * Send the window for [ayahs]. False when Tasmee lost the reciter: the session is
     * dropped and the detector looks for the place again.
     */
    private fun send(ayahs: List<TrackedAyah>, isFinal: Boolean): Boolean {
        val window = window ?: return true
        val words = ayahs.toTWords()
        val update = window.update(words, isFinal)
        // A madd, ghunnah or qalqalah is measured in finals only.
        val changed = if (update.isFinal) notes?.update(words, update.cutAt).orEmpty() else emptyList()
        if (update.window.isNotEmpty() || update.isFinal) sink?.words(update.window, update.isFinal, changed)
        openWindow = if (update.isFinal) emptyList() else update.window
        update.window.lastOrNull()?.let(::placed)
        if (!update.relocate) return true
        untrack()
        expected?.lost()
        // The detectors get what was heard since the last word placed. Where this session placed
        // none, that would only lead back to the place just lost: they get what comes next.
        val graded = if (stall.hasPlaced) stall.placedAt else HeardText.letterCount(takeHeard)
        searchAgain(HeardText.prefix(takeHeard, graded))
        stall.lost()
        return false
    }

    /** [word] is the last one sent. Further on than any before it, the reciter is followed. */
    private fun placed(word: OutWord) {
        val (ayah, index) = furthest
        if (word.ayah < ayah || (word.ayah == ayah && word.word <= index)) return
        furthest = word.ayah to word.word
        stall.placed()
        if (probing) stopSearching()
    }

    private fun List<TrackedAyah>.toTWords(): List<TWord> = flatMap { ayah ->
        // Excluded words come before where the session started: never heard, never sent.
        ayah.words.mapIndexedNotNull { i, word ->
            if (word.excluded) {
                null
            } else {
                TWord(ayah.ayahNumber, i, word.status.toTStatus(), word.spokenText, word.reason.toTReason())
            }
        }
    }

    private fun WordMatchStatus.toTStatus(): TStatus = when (this) {
        WordMatchStatus.PENDING -> TStatus.PENDING
        WordMatchStatus.CURRENT -> TStatus.CURRENT
        WordMatchStatus.CORRECT -> TStatus.CORRECT
        WordMatchStatus.HARAKAT -> TStatus.HARAKAT
        WordMatchStatus.WRONG -> TStatus.WRONG
    }

    private fun MistakeReason.toTReason(): TReason = when (this) {
        MistakeReason.NONE -> TReason.NONE
        MistakeReason.VOWEL -> TReason.VOWEL
        MistakeReason.MADD -> TReason.MADD
        MistakeReason.GHUNNAH -> TReason.GHUNNAH
        MistakeReason.QALQALAH -> TReason.QALQALAH
    }

    private companion object {
        const val TAG = "TasmeeBackend"
        const val LAST_SURAH = 114

        /** The sink hears of the voice this often at most. */
        const val HEARD_EVERY_MS = 1_000L

        /** How long after its latest final a finishing run ends, and after the mic closed at most. */
        const val FINISH_QUIET_MS = 300L
        const val FINISH_MAX_MS = 1_500L
    }
}

/**
 * The last word of every ayah in the app's own Tanzil text (the web bundle's
 * data/quran-text.json, under assets/public). Tasmee's lane needs it to know an ayah that
 * ends on a ta marbuta, which a reciter stops on with a ha. Empty when it cannot be read.
 */
private object CorpusLastWords {
    private const val ASSET = "public/data/quran-text.json"

    @Volatile
    private var words: Map<String, String>? = null

    /** Call off the main thread the first time: ~1.7 MB of JSON. */
    fun load(context: Context): Map<String, String> = words ?: synchronized(this) {
        words ?: runCatching { parse(context) }
            .onFailure { Log.w("TasmeeBackend", "Quran text unreadable", it) }
            .getOrDefault(emptyMap())
            .also { words = it }
    }

    private fun parse(context: Context): Map<String, String> {
        val json = context.assets.open(ASSET).use { it.readBytes().toString(Charsets.UTF_8) }
        val verses = JSONObject(json).getJSONArray("verses")
        val out = HashMap<String, String>(verses.length() * 2)
        for (i in 0 until verses.length()) {
            val verse = verses.getJSONObject(i)
            // The last token with an Arabic letter: a sajdah sign can follow the last word.
            val last = verse.getString("text").split(Regex("\\s+"))
                .lastOrNull { token -> token.any { it in 'ء'..'ي' } } ?: continue
            out["${verse.getInt("sura")}:${verse.getInt("aya")}"] = last
        }
        return out
    }
}
