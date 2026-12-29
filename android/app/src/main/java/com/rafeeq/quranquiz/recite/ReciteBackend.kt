package com.rafeeq.quranquiz.recite

import org.goldenquran.tasmee.TasmeeRecording

/**
 * One on-device recitation engine behind [RafeeqRecitePlugin]. Only one runs at a time.
 *
 * Every method is called on the main thread, and every [ReciteSink] call is made on it.
 */
interface ReciteBackend {
    /**
     * Load the engine ahead of [start]. [onProgress] reports a download (bytes loaded, total);
     * [done] gets null when the engine is ready, or an error code (see [ReciteSink.error]).
     */
    fun prepare(onProgress: (Long, Long) -> Unit, done: (String?) -> Unit)

    /**
     * Open the mic and listen. [hint] is where the reciter is expected to start, if known.
     * [recording] is written with what the mic hears, by an engine that can record: Tasmee.
     */
    fun start(hint: Hint?, sink: ReciteSink, recording: TasmeeRecording? = null)

    /** Close the mic. Nothing more reaches the sink of the run that was stopped. */
    fun stop()

    /**
     * Close the mic and end the run once what was still being heard has been graded; [done]
     * is called once, when it has ended, whatever ended it. An engine that grades nothing
     * after the mic closes just stops.
     */
    fun finish(done: () -> Unit) {
        stop()
        done()
    }

    /** Free the engine. The backend is not used again. */
    fun release()
}

/** Where the reciter is expected to start. [word] is the engine's own word index. */
data class Hint(val surah: Int, val ayah: Int, val word: Int)

/** Where a backend sends what it heard, as `reciteEvent` / `reciteError` payloads. */
interface ReciteSink {
    /**
     * The words of the current window, in order. A final settles the window, and brings the
     * words whose harakat or tajweed verdict changed, from an engine that judges those.
     */
    fun words(words: List<OutWord>, isFinal: Boolean, tajweed: List<OutNote> = emptyList())

    /**
     * Recitation is being heard, whether or not its words can be placed. Only from an engine that
     * can hear without placing.
     */
    fun heard()

    /** A transcript, for an engine that reports text rather than placed words. */
    fun text(text: String, isFinal: Boolean)

    /**
     * The run failed. [code] is one of mic-denied, mic-unavailable, model-missing,
     * model-load-failed, engine-crashed, no-key.
     */
    fun error(code: String, message: String)
}

/** A readable message for an error code of [ReciteSink.error]. */
fun reciteErrorMessage(code: String): String = when (code) {
    "mic-denied" -> "Microphone permission was denied."
    "mic-unavailable" -> "The microphone could not be opened."
    "model-missing" -> "The recitation engine is not available."
    "model-load-failed" -> "The recitation engine could not be loaded."
    "cancelled" -> "Recitation was stopped before it began."
    "no-key" -> "The recitation engine has no key."
    else -> "The recitation engine stopped unexpectedly."
}

/**
 * A word whose harakat or tajweed verdict changed. [word] is the engine's own index; [reason]
 * is vowel, madd, ghunnah or qalqalah, or null to clear an earlier note.
 */
data class OutNote(val surah: Int, val ayah: Int, val word: Int, val reason: String?)

/** A word the engine placed in the Qur'an. [word] is the engine's own index. */
data class OutWord(
    val surah: Int,
    val ayah: Int,
    val word: Int,
    val ok: Boolean,
    val heard: String?,
)
