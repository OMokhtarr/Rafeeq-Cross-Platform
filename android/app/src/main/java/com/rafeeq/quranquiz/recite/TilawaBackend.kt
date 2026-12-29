package com.rafeeq.quranquiz.recite

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import com.rafeeq.quranquiz.auto.RafeeqAudioUrls
import dev.tilawa.DownloadProgress
import dev.tilawa.Passage
import dev.tilawa.SessionPolicy
import dev.tilawa.Tilawa
import dev.tilawa.TilawaEvent
import dev.tilawa.TilawaException
import dev.tilawa.TilawaOptions
import dev.tilawa.TilawaSession
import dev.tilawa.WordRef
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
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.goldenquran.tasmee.TasmeeRecording

/**
 * Tilawa (yazinsai), on the device after a one-time download: the SDK fetches its lite model
 * and Quran reference from tilawa.dev on the first `create`, checks them, and caches them in
 * noBackupFilesDir/tilawa. Telemetry is off.
 *
 * `create` takes seconds, so the engine is made once (by [prepare], or by the first [start])
 * and kept for the life of the process. Each run opens a session on it:
 *  - without a hint, free recitation (Tilawa finds the place);
 *  - with a hint (the quiz), memorization from the hinted ayah to the end of the surah.
 * The mic ([ReciteMic], 16 kHz) opens at once, and what is recited while the engine loads is
 * pushed once the session is open, up to [BUFFER_FRAMES] (the oldest is dropped past that).
 * Pushes run one at a time on one coroutine.
 *
 * [TilawaWindow] turns the session's positions and confirmed wrong words into windows. Tilawa
 * has no final: one is sent after [FINAL_AFTER_MS] with no change to the window. While a
 * mistake on a word of the window is suspected, that final waits for Tilawa's verdict (up to
 * [TilawaWindow.HOLD_MAX_MS] after the last change), so a pause after a wrong word does not
 * send it as correct.
 *
 * Everything here runs on the main thread, and [RafeeqRecitePlugin] calls in on it. Work begun
 * for a run that has since stopped is dropped, and a session opened for it is disposed.
 */
class TilawaBackend(context: Context) : ReciteBackend {

    private val ctx = context.applicationContext
    private val main = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    /** Bumped by every [start] and [stop]: work begun for an older run is dropped. */
    private var run = 0
    private var sink: ReciteSink? = null
    private var job: Job? = null
    private var session: TilawaSession? = null
    private var mic: ReciteMic? = null
    private var audio: Channel<FloatArray>? = null
    private var window = TilawaWindow()
    /** When the window last changed (uptimeMillis). */
    private var changedAt = 0L

    private val settle = Runnable { closeIfDue() }

    override fun prepare(onProgress: (Long, Long) -> Unit, done: (String?) -> Unit) {
        scope.launch {
            val code = try {
                TilawaEngine.get(ctx, onProgress)
                null
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                Log.w(TAG, "create failed", e)
                codeFor(e)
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
            val tilawa = try {
                TilawaEngine.get(ctx, null)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                Log.w(TAG, "create failed", e)
                return@launch fail(codeFor(e))
            }
            if (id != run) return@launch
            try {
                // Not cancellable: a session the engine opens is either kept for this run or
                // disposed, never lost to a stop that lands while it opens.
                withContext(NonCancellable) {
                    val opened = open(tilawa, hint)
                    if (id == run) session = opened else opened.dispose()
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Throwable) {
                Log.w(TAG, "session failed to start", e)
                if (id == run) fail(codeFor(e))
                return@launch
            }
            val session = session?.takeIf { id == run } ?: return@launch
            // Collecting starts before the first push, as the SDK asks.
            launch(start = CoroutineStart.UNDISPATCHED) { collect(id, session) }
            launch { push(id, session, audio) }
        }
    }

    override fun stop() {
        run++
        main.removeCallbacks(settle)
        mic?.stop()
        mic = null
        audio?.close()
        audio = null
        job?.cancel()
        job = null
        session?.dispose()
        session = null
        // The window closes with the run; nothing more reaches its sink.
        window = TilawaWindow()
        sink = null
    }

    override fun release() {
        stop()
        scope.cancel()
    }

    private suspend fun open(tilawa: Tilawa, hint: Hint?): TilawaSession {
        val policy = SessionPolicy(confirm = SessionPolicy.Confirm.AfterNextWord)
        val last = hint?.let { RafeeqAudioUrls.SURAH_VERSE_COUNTS[it.surah] }
        return if (hint == null || last == null || hint.ayah > last) {
            tilawa.startFreeRecitation(policy)
        } else {
            tilawa.startMemorization(Passage(hint.surah, hint.ayah, last), policy)
        }
    }

    private suspend fun collect(id: Int, session: TilawaSession) {
        try {
            session.events.collect { if (id == run) onEvent(it) }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Throwable) {
            Log.w(TAG, "session failed", e)
            if (id == run) fail(codeFor(e))
        }
    }

    private suspend fun push(id: Int, session: TilawaSession, audio: Channel<FloatArray>) {
        try {
            for (frame in audio) session.pushAudio(frame, RATE)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Throwable) {
            // An ended session is reported by the events flow, which also gets an inference failure.
            if (e is TilawaException && e.name == "SessionEndedError") return
            Log.w(TAG, "push failed", e)
            if (id == run) fail(codeFor(e))
        }
    }

    private fun onEvent(event: TilawaEvent) {
        var released = false
        val update = when (event) {
            is TilawaEvent.Position ->
                window.position(event.observed.firstOrNull()?.word?.toT(), event.withdrawn.map { it.toT() })
            is TilawaEvent.Checker -> {
                val at = event.location.toT()
                released = window.checker(event.id, event.state, at)
                if (event.state == "confirmed" && event.errorClass == "wrong_word") window.mistake(at) else null
            }
            else -> null
        }
        if (update != null) {
            sink?.words(update, false)
            changedAt = SystemClock.uptimeMillis()
        }
        // A change, or the verdict a held close was waiting for, starts the pause again.
        if (update != null || released) {
            main.removeCallbacks(settle)
            main.postDelayed(settle, FINAL_AFTER_MS)
        }
    }

    /** The pause is over: send the window as a final, unless a suspected mistake holds it. */
    private fun closeIfDue() {
        val wait = window.closeWait(SystemClock.uptimeMillis() - changedAt)
        if (wait > 0) {
            main.postDelayed(settle, wait)
            return
        }
        window.closeWindow()?.let { sink?.words(it, true) }
    }

    /** Report [code] and end the run. */
    private fun fail(code: String) {
        val to = sink
        stop()
        to?.error(code, reciteErrorMessage(code))
    }

    private fun codeFor(e: Throwable): String = tilawaErrorCode((e as? TilawaException)?.name)

    private fun WordRef.toT() = TRef(surah, ayah, word)

    companion object {
        private const val TAG = "TilawaBackend"
        private const val RATE = 16_000

        /** Audio kept while the engine loads: 15 s of [ReciteMic]'s 100 ms frames. */
        private const val BUFFER_FRAMES = 150

        /** The pause with no new word after which the window is sent as a final (as with Soniox). */
        private const val FINAL_AFTER_MS = 1_500L

        /** The engine is made and ready; until then a start may first download it. */
        val isLoaded: Boolean get() = TilawaEngine.instance != null
    }
}

/**
 * The one [Tilawa] of the process: made once, on first use, and kept. A failed `create` is
 * tried again by the next caller.
 */
private object TilawaEngine {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    @Volatile
    var instance: Tilawa? = null
        private set

    private var loading: Deferred<Tilawa>? = null

    /** Where download progress goes: the last [prepare][ReciteBackend.prepare] that asked. */
    @Volatile
    private var progress: ((Long, Long) -> Unit)? = null
    private val downloads = HashMap<String, DownloadProgress>()

    suspend fun get(context: Context, onProgress: ((Long, Long) -> Unit)?): Tilawa {
        instance?.let { return it }
        if (onProgress != null) progress = onProgress
        val app = context.applicationContext
        val load = synchronized(this) {
            loading ?: scope.async { load(app) }.also { loading = it }
        }
        return load.await()
    }

    private suspend fun load(context: Context): Tilawa {
        synchronized(downloads) { downloads.clear() }
        return try {
            // Telemetry must never be on.
            val options = TilawaOptions(tier = "lite", telemetry = false, onProgress = ::relay)
            Tilawa.create(context, options).also { instance = it }
        } catch (e: Throwable) {
            synchronized(this) { loading = null }
            throw e
        } finally {
            // It holds on to the plugin that asked.
            progress = null
        }
    }

    /** The model and the reference download one after the other: report them as one total. */
    private fun relay(file: DownloadProgress) {
        val (loaded, total) = synchronized(downloads) {
            downloads[file.key] = file
            downloads.values.sumOf { it.loaded } to downloads.values.sumOf { it.total }
        }
        progress?.invoke(loaded, total)
    }
}
