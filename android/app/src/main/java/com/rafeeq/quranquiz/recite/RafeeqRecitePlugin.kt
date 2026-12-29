package com.rafeeq.quranquiz.recite

import android.Manifest
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.rafeeq.quranquiz.BuildConfig
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import java.io.File
import java.io.IOException
import org.json.JSONObject

/**
 * RafeeqRecitePlugin — on-device recitation engines for recite mode (Android).
 *
 * JS → Native (src/app/core/services/audio/stt/ondevice.plugin.ts):
 *   isAvailable({ engine }) — { available, reason? }; reason needs-download for Tilawa and
 *                             TajweedFormer until the engine is made in this process; no-key
 *                             (and not available) for TajweedFormer in a build with no Quran
 *                             Lab key, which every release build is; Tilawa is not available
 *                             in a release build either, with no reason
 *   prepare({ engine })     — load the engine ahead of start; rejects with an error code
 *   start({ engine, hint?, record? }) — asks for the microphone if needed (denied → mic-denied),
 *                             then listens; hint { surah, ayah, word } uses the engine's word
 *                             index. A backend that throws while starting rejects with
 *                             engine-crashed. record "new" records the session (Tasmee only),
 *                             "continue" goes on in the same recording; without it nothing is
 *                             recorded. A recording that cannot be made never fails the start
 *   stop()                  — also cancels a start still waiting for the microphone permission,
 *                             which then rejects with cancelled
 *   finish()                — closes the mic and resolves once the run has ended; until then its
 *                             last finals still arrive. A stop or a new start ends it at once
 *   finishRecording()       — closes the recording and makes its sound file; { recording:
 *                             { id, durationMs } }, or null when nothing was recorded
 *   saveRecording({ id, details }) — keeps it, with its details (JSON as text)
 *   listRecordings()        — { details: [text] } of the saved ones
 *   deleteRecording({ id }) — deletes a saved one
 *   discardRecording()      — deletes the one not saved
 *   recordingPath({ id })   — { path } of the sound file, saved or not; rejects when it is gone
 *
 * Native → JS events:
 *   reciteEvent    { isFinal, words?: [{ surah, ayah, word, ok, heard? }], text?,
 *                    tajweed?: [{ surah, ayah, word, reason }], at? }; at is the time in the
 *                    recording in ms, while recording; tajweed holds the words whose
 *                    verdict changed, on finals only; reason is vowel, madd, ghunnah, qalqalah,
 *                    or null to clear an earlier note
 *   reciteHeard    {}; something is being recited, placed or not, about once a second. Tasmee only
 *   reciteError    { code, message }
 *   reciteProgress { loaded, total }
 *
 * Only one backend runs at a time; a new start stops the last. Every backend call happens on
 * the main thread, and each run's sink carries its run id, so a late event from a stopped
 * run never reaches JS.
 */
@CapacitorPlugin(
    name = "RafeeqRecite",
    permissions = [
        Permission(alias = "microphone", strings = [Manifest.permission.RECORD_AUDIO]),
    ],
)
class RafeeqRecitePlugin : Plugin() {

    private val main = Handler(Looper.getMainLooper())

    /**
     * The start waiting for the microphone permission, by callback id. A stop or a newer start
     * clears it, so the answer to the prompt no longer opens the mic.
     */
    @Volatile
    private var awaitingMic: String? = null

    private val recordings by lazy {
        // Not filesDir: Android backs that up to Google Drive, and a recording never leaves the phone.
        RecitationStore(unsavedFolder, File(context.noBackupFilesDir, "recitations"))
    }
    private val unsavedFolder by lazy { File(context.cacheDir, "recitations") }

    // Main thread only from here down.
    private val recorder by lazy { SessionRecorder(unsavedFolder, recordings) }
    private val backends = HashMap<String, ReciteBackend>()
    private var active: ReciteBackend? = null
    /** The current run; sinks of older runs are ignored. */
    private var run = 0

    /** What a closed or crashed app left unsaved is gone when it opens again. */
    override fun load() {
        runCatching { recordings.clearUnsaved() }.onFailure { Log.w(TAG, "unsaved recordings stay", it) }
    }

    @PluginMethod
    fun isAvailable(call: PluginCall) {
        val engine = call.getString("engine")
        val hasKey = engine != "tajweedformer" || HAS_TAJWEED_KEY
        val available = engine in ENGINES && hasKey && (engine != "tilawa" || HAS_TILAWA)
        val result = JSObject().put("available", available)
        when {
            !hasKey -> result.put("reason", "no-key")
            !available -> Unit
            // Tilawa runs once made; until then its first prepare or start may download the model.
            engine == "tilawa" && !TilawaBackend.isLoaded -> result.put("reason", "needs-download")
            engine == "tajweedformer" && !TajweedBackend.isLoaded -> result.put("reason", "needs-download")
        }
        call.resolve(result)
    }

    @PluginMethod
    fun prepare(call: PluginCall) {
        val engine = call.getString("engine")
        onMain {
            // An engine that throws while loading rejects the call instead of crashing the app.
            try {
                val backend = backendFor(engine) ?: return@onMain rejectUnknown(call)
                backend.prepare(
                    onProgress = { loaded, total ->
                        onMain { notifyListeners("reciteProgress", JSObject().put("loaded", loaded).put("total", total)) }
                    },
                    done = { code ->
                        if (code == null) call.resolve() else call.reject(reciteErrorMessage(code), code)
                    },
                )
            } catch (e: Throwable) {
                Log.w(TAG, "prepare failed", e)
                call.reject(reciteErrorMessage(LOAD_FAILED), LOAD_FAILED)
            }
        }
    }

    @PluginMethod
    fun start(call: PluginCall) {
        if (getPermissionState(MIC) != PermissionState.GRANTED) {
            awaitingMic = call.callbackId
            requestPermissionForAlias(MIC, call, "micPermissionCallback")
            return
        }
        awaitingMic = null
        begin(call)
    }

    @PermissionCallback
    private fun micPermissionCallback(call: PluginCall) {
        if (awaitingMic != call.callbackId) {
            call.reject(reciteErrorMessage(CANCELLED), CANCELLED)
            return
        }
        awaitingMic = null
        if (getPermissionState(MIC) == PermissionState.GRANTED) {
            begin(call)
        } else {
            call.reject(reciteErrorMessage("mic-denied"), "mic-denied")
        }
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        awaitingMic = null
        onMain {
            stopActive()
            call.resolve()
        }
    }

    @PluginMethod
    fun finish(call: PluginCall) {
        awaitingMic = null
        onMain {
            val backend = active ?: return@onMain call.resolve()
            val id = run
            backend.finish {
                // Ended by itself: after a stop or a new start the run is no longer this one.
                if (id == run) {
                    run++
                    active = null
                }
                call.resolve()
            }
        }
    }

    @PluginMethod
    fun finishRecording(call: PluginCall) = onMain {
        recorder.finish { id, durationMs ->
            val recording = id?.let { JSObject().put("id", it).put("durationMs", durationMs) }
            call.resolve(JSObject().put("recording", recording ?: JSONObject.NULL))
        }
    }

    @PluginMethod
    fun discardRecording(call: PluginCall) = onMain {
        recorder.discard()
        call.resolve()
    }

    @PluginMethod
    fun saveRecording(call: PluginCall) = withRecordings(call) {
        recordings.save(call.getString("id").orEmpty(), call.getString("details").orEmpty())
        JSObject()
    }

    @PluginMethod
    fun listRecordings(call: PluginCall) = withRecordings(call) {
        JSObject().put("details", JSArray(recordings.list()))
    }

    @PluginMethod
    fun deleteRecording(call: PluginCall) = withRecordings(call) {
        recordings.delete(call.getString("id").orEmpty())
        JSObject()
    }

    @PluginMethod
    fun recordingPath(call: PluginCall) = withRecordings(call) {
        val sound = recordings.sound(call.getString("id").orEmpty()) ?: throw IOException("no such recording")
        JSObject().put("path", sound.path)
    }

    /** Answers [call] with what [work] gives; a file that cannot be read or written rejects it. */
    private fun withRecordings(call: PluginCall, work: () -> JSObject) {
        try {
            call.resolve(work())
        } catch (e: Exception) {
            Log.w(TAG, "${call.methodName} failed", e)
            call.reject("The recording could not be read or written.", RECORDING_FAILED)
        }
    }

    override fun handleOnDestroy() {
        awaitingMic = null
        onMain {
            stopActive()
            recorder.discard()
            backends.values.forEach { it.release() }
            backends.clear()
        }
        super.handleOnDestroy()
    }

    private fun begin(call: PluginCall) {
        val engine = call.getString("engine")
        val hint = call.getObject("hint")?.let(::parseHint)
        val record = if (engine == "tasmee") call.getString("record") else null
        onMain {
            val backend = try {
                backendFor(engine)
            } catch (e: Throwable) {
                return@onMain rejectCrashed(call, e)
            } ?: return@onMain rejectUnknown(call)
            stopActive()
            val id = ++run
            active = backend
            // An unsaved recording outlives a quiz or a voice search: they leave it alone.
            val recording = when (record) {
                "new" -> recorder.begin()
                "continue" -> recorder.current()
                else -> null
            }
            try {
                backend.start(hint, sinkFor(id, timed = recording != null), recording)
            } catch (e: Throwable) {
                // No half-started run is left behind: stop what the backend began.
                stopActive()
                return@onMain rejectCrashed(call, e)
            }
            call.resolve()
        }
    }

    /** Stop the current run, if any. A backend that throws while stopping is only logged. */
    private fun stopActive() {
        run++
        val backend = active ?: return
        active = null
        runCatching { backend.stop() }.onFailure { Log.w(TAG, "stop failed", it) }
    }

    private fun backendFor(engine: String?): ReciteBackend? = when (engine) {
        "tasmee" -> backends.getOrPut(engine) { TasmeeBackend(context) }
        // Never in a release build, which does not carry the SDK this backend uses.
        "tilawa" -> if (HAS_TILAWA) backends.getOrPut(engine) { TilawaBackend(context) } else null
        // Never without a key: release builds do not carry the SDK this backend uses.
        "tajweedformer" -> if (HAS_TAJWEED_KEY) backends.getOrPut(engine) { TajweedBackend(context) } else null
        else -> null
    }

    private fun rejectUnknown(call: PluginCall) {
        call.reject(reciteErrorMessage("model-missing"), "model-missing")
    }

    private fun rejectCrashed(call: PluginCall, e: Throwable) {
        Log.w(TAG, "start failed", e)
        call.reject(reciteErrorMessage(CRASHED), CRASHED)
    }

    private fun parseHint(hint: JSObject): Hint? {
        val surah = hint.optInt("surah", 0)
        val ayah = hint.optInt("ayah", 0)
        val word = hint.optInt("word", -1)
        return if (surah in 1..114 && ayah >= 1 && word >= 0) Hint(surah, ayah, word) else null
    }

    /**
     * Where run [id] reports. Calls from a run that is no longer current are dropped. [timed]:
     * the run is recorded, so its words carry their time in the recording.
     */
    private fun sinkFor(id: Int, timed: Boolean) = object : ReciteSink {
        override fun words(words: List<OutWord>, isFinal: Boolean, tajweed: List<OutNote>) {
            val list = JSArray()
            for (w in words) {
                val item = JSObject()
                    .put("surah", w.surah)
                    .put("ayah", w.ayah)
                    .put("word", w.word)
                    .put("ok", w.ok)
                if (w.heard != null) item.put("heard", w.heard)
                list.put(item)
            }
            val event = JSObject().put("isFinal", isFinal).put("words", list)
            if (tajweed.isNotEmpty()) event.put("tajweed", notes(tajweed))
            if (timed) recorder.eventMs()?.let { event.put("at", it) }
            emit(id, "reciteEvent", event)
        }

        override fun heard() = emit(id, "reciteHeard", JSObject())

        override fun text(text: String, isFinal: Boolean) {
            emit(id, "reciteEvent", JSObject().put("isFinal", isFinal).put("text", text))
        }

        override fun error(code: String, message: String) {
            emit(id, "reciteError", JSObject().put("code", code).put("message", message))
        }
    }

    private fun notes(tajweed: List<OutNote>): JSArray {
        val list = JSArray()
        for (note in tajweed) {
            val item = JSObject().put("surah", note.surah).put("ayah", note.ayah).put("word", note.word)
            // A plain null would drop the key.
            item.put("reason", note.reason ?: JSONObject.NULL)
            list.put(item)
        }
        return list
    }

    private fun emit(id: Int, event: String, data: JSObject) {
        onMain { if (id == run) notifyListeners(event, data) }
    }

    private fun onMain(block: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) block() else main.post(block)
    }

    private companion object {
        const val TAG = "RafeeqRecite"
        const val MIC = "microphone"
        const val CANCELLED = "cancelled"
        const val CRASHED = "engine-crashed"
        const val LOAD_FAILED = "model-load-failed"
        const val RECORDING_FAILED = "recording-failed"

        /** Engines this app has a backend for. */
        val ENGINES = setOf("tasmee", "tilawa", "tajweedformer")

        /** The Tilawa SDK is in debug builds only (build.gradle). */
        val HAS_TILAWA = BuildConfig.DEBUG

        val HAS_TAJWEED_KEY = BuildConfig.DEBUG && BuildConfig.QURANLAB_KEY.isNotBlank()
    }
}
