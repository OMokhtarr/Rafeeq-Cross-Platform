package com.rafeeq.quranquiz.recite

import ai.quranlab.tajweedformer.TajweedClient
import ai.quranlab.tajweedformer.TajweedError
import ai.quranlab.tajweedformer.TajweedEvent
import ai.quranlab.tajweedformer.TajweedModel
import ai.quranlab.tajweedformer.TajweedSession
import ai.quranlab.tajweedformer.TajweedSessionOptions
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.rafeeq.quranquiz.BuildConfig
import com.rafeeq.quranquiz.auto.RafeeqAudioUrls
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.cancel
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.goldenquran.tasmee.TasmeeRecording

/**
 * TajweedFormer V4 (Quran Lab, NPL-1.3), on the device after a one-time download of its model
 * and reference data by the SDK. It needs the app's Quran Lab key ([BuildConfig.QURANLAB_KEY]),
 * which only debug builds carry; release builds do not carry the SDK either (see build.gradle),
 * so nothing outside this file and [RafeeqRecitePlugin]'s `backendFor` may refer to it.
 *
 * The model writes the sounds it hears, with no gaps between words and no place in the Qur'an.
 * [TajweedTracker] finds the place and the words, against the expected sounds the model's
 * reference data gives for every ayah.
 *
 * The mic ([ReciteMic], 16 kHz) opens at once; what is recited while the model loads waits in a
 * buffer of [BUFFER_FRAMES]. A window is settled when the model reports 1.5 s of silence. A take
 * holds at most 20 minutes, so a longer run goes on in a new one.
 *
 * Everything runs on the main thread except the tracker's work. Work begun for a run that has
 * since stopped is dropped, and a session opened for it is cancelled.
 */
class TajweedBackend(context: Context) : ReciteBackend {

    private val ctx = context.applicationContext
    private val main = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    /** Bumped by every [start] and [stop]: work begun for an older run is dropped. */
    private var run = 0
    private var sink: ReciteSink? = null
    private var job: Job? = null
    private var session: TajweedSession? = null
    private var mic: ReciteMic? = null
    private var audio: Channel<FloatArray>? = null
    private val opening = Mutex()

    override fun prepare(onProgress: (Long, Long) -> Unit, done: (String?) -> Unit) {
        scope.launch {
            val code = try {
                TajweedEngine.get(ctx, onProgress)
                null
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                codeFor(e, "load failed")
            }
            done(code)
        }
    }

    override fun start(hint: Hint?, sink: ReciteSink, recording: TasmeeRecording?) {
        stop()
        val id = run
        this.sink = sink
        val audio = Channel<FloatArray>(BUFFER_FRAMES, BufferOverflow.DROP_OLDEST).also { this.audio = it }
        mic = ReciteMic(
            onFrame = { audio.trySend(it) },
            onError = { code -> main.post { if (id == run) fail(code) } },
        ).also { it.start() }
        job = scope.launch {
            try {
                val engine = TajweedEngine.get(ctx, null)
                val tracker = TajweedTracker(engine.quran, hint)
                while (id == run && take(id, engine.model, tracker, audio)) tracker.restartTake()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                if (id == run) fail(codeFor(e, "run failed"))
            }
        }
    }

    override fun stop() {
        run++
        mic?.stop()
        mic = null
        audio?.close()
        audio = null
        job?.cancel()
        job = null
        session?.cancel()
        session = null
        sink = null
    }

    override fun release() {
        stop()
        scope.cancel()
    }

    /** One take, until the run stops or the take is full. True when a new take should go on. */
    private suspend fun take(
        id: Int,
        model: TajweedModel,
        tracker: TajweedTracker,
        audio: Channel<FloatArray>,
    ): Boolean {
        // Not cancellable: a session the model opens is either kept for this run or cancelled,
        // never lost to a stop that lands while it opens. The model allows one at a time, so a new
        // run waits for the session a stopped one was still opening.
        opening.withLock {
            if (id != run) return false
            withContext(NonCancellable) {
                val opened = model.session(TajweedSessionOptions(sampleRate = RATE))
                if (id == run) session = opened else opened.cancel()
            }
        }
        val session = session?.takeIf { id == run } ?: return false

        var heard = IntArray(0)
        val turn = Mutex()
        suspend fun track(isFinal: Boolean) = turn.withLock {
            val sounds = heard
            val update = withContext(Dispatchers.Default) { tracker.update(sounds, isFinal) }
            if (update != null && id == run) sink?.words(update.words, update.isFinal)
        }

        var full = false
        coroutineScope {
            val chunks = launch(start = CoroutineStart.UNDISPATCHED) {
                // A failed take is reported by its push or its Ended event, not from here.
                session.chunks.catch { Log.d(TAG, "chunks ended") }.collect { chunk ->
                    heard = chunk.decoded.tokens
                        .filter { it.id != TajweedSounds.WORD_BAR && it.id != TajweedSounds.BLANK }
                        .map { it.id }
                        .toIntArray()
                    track(isFinal = false)
                }
            }
            val events = launch(start = CoroutineStart.UNDISPATCHED) {
                session.events.collect { event ->
                    when (event) {
                        is TajweedEvent.SpeechEnded -> track(isFinal = true)
                        is TajweedEvent.Ended -> {
                            event.error?.let { throw it }
                            full = event.reason == TajweedEvent.Ended.Reason.LIMIT
                        }
                        else -> Unit
                    }
                }
            }
            try {
                for (frame in audio) session.push(frame)
            } catch (e: TajweedError) {
                // The take is over: its Ended event says why.
                if (e.code != "session_closed") throw e
            }
            chunks.join()
            events.join()
        }
        if (id != run) return false
        track(isFinal = true)
        this.session = null
        return full
    }

    /** Report [code] and end the run. */
    private fun fail(code: String) {
        val to = sink
        stop()
        to?.error(code, reciteErrorMessage(code))
    }

    private fun codeFor(e: Throwable, what: String): String {
        val error = e as? TajweedError
        // The SDK says what to do about each of its errors (key, app registration, connection).
        if (error != null) Log.w(TAG, "$what: ${error.code}. ${error.fix}") else Log.w(TAG, what, e)
        return tajweedErrorCode(error?.code)
    }

    companion object {
        private const val TAG = "TajweedBackend"
        private const val RATE = 16_000

        /** Audio kept while the model loads: 15 s of [ReciteMic]'s 100 ms frames. */
        private const val BUFFER_FRAMES = 150

        /** The model is open and ready; until then a start may first download it. */
        val isLoaded: Boolean get() = TajweedEngine.instance != null
    }
}

/**
 * The open model and the expected sounds of the Qur'an, made once per process and kept: the SDK
 * allows one client, and opening the model takes seconds. A failed load is tried again by the
 * next caller.
 */
private class TajweedEngine(val model: TajweedModel, val quran: TajweedQuran) {
    companion object {
        private const val TAG = "TajweedBackend"
        private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

        @Volatile
        var instance: TajweedEngine? = null
            private set

        private var loading: Deferred<TajweedEngine>? = null

        /** Where download progress goes: the last [prepare][ReciteBackend.prepare] that asked. */
        @Volatile
        private var progress: ((Long, Long) -> Unit)? = null

        suspend fun get(context: Context, onProgress: ((Long, Long) -> Unit)?): TajweedEngine {
            instance?.let { return it }
            if (onProgress != null) progress = onProgress
            val load = synchronized(this) {
                loading ?: scope.async { load(context) }.also { loading = it }
            }
            return load.await()
        }

        private suspend fun load(context: Context): TajweedEngine = try {
            val client = TajweedClient.current ?: TajweedClient(context, BuildConfig.QURANLAB_KEY)
            // prefetch only reports the first download. It asks the server each time and waits for an
            // update's download, while model() opens what is on the phone at once, also offline.
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            if (!prefs.getBoolean(DOWNLOADED, false)) {
                client.prefetch { done, total -> progress?.invoke(done, total) }
            }
            val model = client.model()
            val reference = checkNotNull(model.reference) { "this model build has no reference data" }
            reference.fetch()
            val ayahs = ArrayList<TajweedAyah>()
            for ((surah, count) in RafeeqAudioUrls.SURAH_VERSE_COUNTS.toSortedMap()) {
                for (ayah in 1..count) ayahs += TajweedAyah(surah, ayah, reference.units(surah, ayah))
            }
            val quran = TajweedQuran(ayahs)
            // JS reads each word's text by its number, so both must split the Qur'an alike.
            if (quran.wordCount != CORPUS_WORDS) {
                Log.w(TAG, "word count ${quran.wordCount}, the app's text has $CORPUS_WORDS: some words may be off")
            }
            TajweedEngine(model, quran).also {
                instance = it
                prefs.edit().putBoolean(DOWNLOADED, true).apply()
            }
        } catch (e: Throwable) {
            synchronized(this) { loading = null }
            throw e
        } finally {
            // It holds on to the plugin that asked.
            progress = null
        }

        private const val PREFS = "rafeeq_tajweedformer"
        private const val DOWNLOADED = "downloaded"

        /** Words of public/data/quran-text.json, without the basmalas before each ayah 1. */
        private const val CORPUS_WORDS = 77_433
    }
}
