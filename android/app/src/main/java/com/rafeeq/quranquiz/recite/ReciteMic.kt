package com.rafeeq.quranquiz.recite

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.SystemClock
import android.util.Log

/**
 * The microphone for an engine that is fed audio rather than opening the mic itself:
 * 16 kHz mono floats in 100 ms frames. Records ENCODING_PCM_16BIT, converted to floats in
 * -1..1, and ENCODING_PCM_FLOAT only where 16-bit does not open: on some devices (MediaTek
 * HONOR phones, per the Tasmee SDK's notes) a float recording opens and records silence.
 *
 * [onFrame] and [onError] are called on the recording thread. [onError] gets mic-denied or
 * mic-unavailable, and the mic is closed after it.
 *
 * The mic opens only once the last one released, by any engine, has had time to close
 * ([MicHandover]).
 *
 * RECORD_AUDIO must be granted before [start]; [RafeeqRecitePlugin] asks for it.
 */
class ReciteMic(
    private val onFrame: (FloatArray) -> Unit,
    private val onError: (String) -> Unit,
) {
    /** One recording: its thread stops when [active] goes false, and only it reports. */
    private class Take {
        @Volatile var active = true
    }

    private var take: Take? = null
    private var thread: Thread? = null

    fun start() {
        if (take?.active == true) return
        val next = Take()
        take = next
        thread = Thread({ record(next) }, "ReciteMic").also { it.start() }
    }

    /** Close the mic. Waits briefly for the recording thread, so a new [start] gets the mic. */
    fun stop() {
        take?.active = false
        take = null
        val last = thread ?: return
        thread = null
        if (last !== Thread.currentThread()) last.join(STOP_WAIT_MS)
        // Not closed yet: the next mic, whichever engine opens it, gives it longer.
        if (last.isAlive) MicHandover.released(SystemClock.elapsedRealtime())
    }

    private fun record(take: Take) {
        val wait = MicHandover.waitFrom(SystemClock.elapsedRealtime())
        if (wait > 0) Thread.sleep(wait)
        if (!take.active) return
        val opened = try {
            open()
        } catch (e: SecurityException) {
            Log.w(TAG, "microphone permission missing", e)
            return fail(take, "mic-denied")
        } ?: return fail(take, "mic-unavailable")
        val (audio, isFloat) = opened
        try {
            audio.startRecording()
            if (audio.recordingState != AudioRecord.RECORDSTATE_RECORDING) return fail(take, "mic-unavailable")
            val floats = FloatArray(FRAME)
            val shorts = if (isFloat) null else ShortArray(FRAME)
            while (take.active) {
                val n = if (shorts == null) {
                    audio.read(floats, 0, FRAME, AudioRecord.READ_BLOCKING)
                } else {
                    audio.read(shorts, 0, FRAME, AudioRecord.READ_BLOCKING).also { read ->
                        for (i in 0 until read) floats[i] = shorts[i] / PCM16_SCALE
                    }
                }
                if (n < 0) return fail(take, "mic-unavailable")
                if (n > 0 && take.active) onFrame(floats.copyOf(n))
            }
        } catch (e: SecurityException) {
            Log.w(TAG, "microphone permission missing", e)
            fail(take, "mic-denied")
        } catch (e: IllegalStateException) {
            Log.w(TAG, "microphone failed", e)
            fail(take, "mic-unavailable")
        } finally {
            runCatching { audio.stop() }
            audio.release()
        }
    }

    private fun fail(take: Take, code: String) {
        if (!take.active) return
        take.active = false
        onError(code)
    }

    /** A recording at [RATE] mono: 16-bit first, then floats. Null when neither opens. */
    @SuppressLint("MissingPermission")
    private fun open(): Pair<AudioRecord, Boolean>? {
        for (isFloat in booleanArrayOf(false, true)) {
            val encoding = if (isFloat) AudioFormat.ENCODING_PCM_FLOAT else AudioFormat.ENCODING_PCM_16BIT
            val min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, encoding)
            if (min <= 0) continue
            val bytes = maxOf(min, FRAME * (if (isFloat) 4 else 2) * 4)
            val audio = try {
                AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, encoding, bytes)
            } catch (e: IllegalArgumentException) {
                continue
            }
            if (audio.state == AudioRecord.STATE_INITIALIZED) return audio to isFloat
            audio.release()
        }
        return null
    }

    private companion object {
        const val TAG = "ReciteMic"
        const val RATE = 16_000
        /** 100 ms. */
        const val FRAME = RATE / 10
        const val PCM16_SCALE = 32768f
        const val STOP_WAIT_MS = 300L
    }
}
