package com.rafeeq.quranquiz.recite

import android.os.Handler
import android.os.Looper
import android.util.Log
import java.io.File
import java.util.UUID
import java.util.concurrent.Executors
import org.goldenquran.tasmee.TasmeeRecording

/**
 * The recording of the recite session under way, or of the last one until it is saved or
 * dropped. The engine writes it: a session paused to hear an ayah goes on in the same file.
 *
 * Trouble with a file never reaches the recitation: [begin] gives null and the session runs
 * without a recording. Called on the main thread. The sound file is made on a thread of its
 * own, and so is every deletion, so a recording dropped while its sound is being made is
 * deleted once that is done.
 */
class SessionRecorder(private val folder: File, private val store: RecitationStore) {

    private val main = Handler(Looper.getMainLooper())
    private val files = Executors.newSingleThreadExecutor()

    /** Being recorded; null once finished. */
    private var recording: TasmeeRecording? = null
    /** The recording not saved yet, finished or not. */
    private var id: String? = null

    /** A new recording for a new session; the last one, if it was not saved, is deleted. */
    fun begin(): TasmeeRecording? {
        discard()
        val id = UUID.randomUUID().toString()
        return try {
            folder.mkdirs()
            TasmeeRecording(File(folder, "$id.pcm")).also {
                recording = it
                this.id = id
            }
        } catch (e: Exception) {
            Log.w(TAG, "nothing will be recorded", e)
            null
        }
    }

    /** The recording to go on with after a pause. */
    fun current(): TasmeeRecording? = recording

    /** How far into the recording the engine was at the event it is now reporting. */
    fun eventMs(): Long? = recording?.let { it.eventSample * 1_000 / TasmeeRecording.RATE }

    /** Close the recording and make its sound file. [done] gets no id when there is none. */
    fun finish(done: (id: String?, durationMs: Long) -> Unit) {
        val made = recording
        val id = id
        recording = null
        if (made == null || id == null) return done(null, 0)
        files.execute {
            var durationMs = 0L
            val sound = try {
                made.close()
                durationMs = RecitationSound.durationMs(made.file)
                if (durationMs > 0) RecitationSound.make(made.file, folder, id) else null
            } catch (e: Exception) {
                Log.w(TAG, "no sound file was made", e)
                null
            }
            if (sound == null) store.discard(id)
            // Dropped while its sound was being made: there is nothing left to offer.
            main.post { done(id.takeIf { sound != null && it == this.id }, durationMs) }
        }
    }

    /** Delete what was not saved. A saved recording has already left the folder. */
    fun discard() {
        val open = recording
        val id = id
        recording = null
        this.id = null
        if (id == null) return
        files.execute {
            open?.close()
            store.discard(id)
        }
    }

    private companion object {
        const val TAG = "SessionRecorder"
    }
}
