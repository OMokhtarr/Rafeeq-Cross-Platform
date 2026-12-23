package com.rafeeq.quranquiz.recite

/**
 * When the microphone last let go by any engine can be taken to be closed. Shared by all
 * engines, so switching from one to another waits just as two runs of the same one do.
 * Times are elapsedRealtime milliseconds.
 */
internal object MicHandover {
    /** How long a released AudioRecord is given to close before the next opens. */
    const val WAIT_MS = 200L

    @Volatile
    private var freeAt = 0L

    /** A microphone was released at [now], but may still be closing. */
    fun released(now: Long) {
        freeAt = now + WAIT_MS
    }

    /** How long to wait from [now] before opening the microphone. */
    fun waitFrom(now: Long): Long = (freeAt - now).coerceAtLeast(0)
}
