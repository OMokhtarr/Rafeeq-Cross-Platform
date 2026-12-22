package com.rafeeq.quranquiz.recite

/** A Tilawa word place, mirrored from the SDK's WordRef so this file stays pure. [word] is 1-based. */
data class TRef(val surah: Int, val ayah: Int, val word: Int) : Comparable<TRef> {
    override fun compareTo(other: TRef): Int =
        compareValuesBy(this, other, TRef::surah, TRef::ayah, TRef::word)
}

/**
 * Turns Tilawa's events into the windows JS expects: an interim is a cumulative revision of
 * the current window, and a final settles it.
 *
 * Tilawa reports where the reader is (a `position`), not a transcript. Each new place is one
 * word heard, in the order heard: a jump forward adds only the word landed on, and the
 * aligner judges the words skipped. A place Tilawa withdraws leaves the window. A confirmed
 * wrong word is marked not ok, or put in its place when Tilawa never placed it.
 *
 * Words already sent in a final cannot change: withdrawing one, or a mistake on one, is
 * dropped.
 */
class TilawaWindow {

    private val words = ArrayList<OutWord>()

    /** Every word sent in a final. */
    private val settled = HashSet<TRef>()

    /** The place of the last position, so the same place reported again is not a new word. */
    private var last: TRef? = null

    /** The window after a position event, or null when it did not change. */
    fun position(observed: TRef?, withdrawn: List<TRef>): List<OutWord>? {
        var changed = false
        for (ref in withdrawn) {
            if (words.removeAll { it.ref() == ref }) changed = true
            if (ref == last) last = null
        }
        if (observed != null && observed != last) {
            last = observed
            if (words.none { it.ref() == observed }) {
                words += OutWord(observed.surah, observed.ayah, observed.word, ok = true, heard = null)
                changed = true
            }
        }
        return if (changed) words.toList() else null
    }

    /** The window with [at] marked wrong, or null when that changes nothing. */
    fun mistake(at: TRef): List<OutWord>? {
        val wrong = OutWord(at.surah, at.ayah, at.word, ok = false, heard = null)
        val i = words.indexOfFirst { it.ref() == at }
        when {
            i >= 0 && !words[i].ok -> return null
            i >= 0 -> words[i] = wrong
            at in settled -> return null
            else -> {
                val after = words.indexOfFirst { it.ref() > at }
                if (after < 0) words += wrong else words.add(after, wrong)
            }
        }
        return words.toList()
    }

    /** The window as a final, or null when it is empty. The next word starts a new window. */
    fun closeWindow(): List<OutWord>? {
        if (words.isEmpty()) return null
        val sent = words.toList()
        sent.mapTo(settled) { it.ref() }
        words.clear()
        return sent
    }

    private fun OutWord.ref() = TRef(surah, ayah, word)
}

/** The error code (see [ReciteSink.error]) for a TilawaException's name. */
fun tilawaErrorCode(name: String?): String = when (name) {
    "MicrophoneError" -> "mic-unavailable"
    "TilawaLoadError", "ModelIntegrityError" -> "model-load-failed"
    else -> "engine-crashed"
}
