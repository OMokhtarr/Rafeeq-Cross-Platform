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
 * dropped. So while a mistake on a word of the window is suspected, the close waits for the
 * verdict ([closeWait]), up to [HOLD_MAX_MS] after the window last changed: a reader who
 * hesitates after a wrong word would otherwise have it sent as correct.
 */
class TilawaWindow {

    private val words = ArrayList<OutWord>()

    /** Every word sent in a final. */
    private val settled = HashSet<TRef>()

    /** The place of the last position, so the same place reported again is not a new word. */
    private var last: TRef? = null

    /**
     * Suspected mistakes by checker id: the close waits for those on words of the window. One can
     * come before the position that places its word, and then holds once the word is placed.
     */
    private val suspected = HashMap<String, TRef>()

    /** The window after a position event, or null when it did not change. */
    fun position(observed: TRef?, withdrawn: List<TRef>): List<OutWord>? {
        var changed = false
        for (ref in withdrawn) {
            if (words.removeAll { it.ref() == ref }) changed = true
            if (ref == last) last = null
            suspected.values.removeAll { it == ref }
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

    /**
     * Note a checker event of any class. A `suspected` one on a word of the window holds the
     * close; any later state of the same [id] (confirmed, resolved, uncertain) releases it.
     * True when this released the last hold, so the close may go ahead.
     */
    fun checker(id: String, state: String, at: TRef): Boolean {
        if (state == "suspected") {
            if (at !in settled) suspected[id] = at
            return false
        }
        val held = suspected.remove(id) ?: return false
        return inWindow(held) && !isHeld()
    }

    /**
     * How much longer the close must wait, [quietMs] after the window last changed: 0 to close
     * now. A suspected mistake holds it, but never past [HOLD_MAX_MS].
     */
    fun closeWait(quietMs: Long): Long =
        if (!isHeld()) 0L else maxOf(0L, HOLD_MAX_MS - quietMs)

    /** The window as a final, or null when it is empty. The next word starts a new window. */
    fun closeWindow(): List<OutWord>? {
        // A verdict that comes after the close can no longer change the words.
        suspected.values.removeAll { inWindow(it) }
        if (words.isEmpty()) return null
        val sent = words.toList()
        sent.mapTo(settled) { it.ref() }
        words.clear()
        return sent
    }

    private fun inWindow(at: TRef) = words.any { it.ref() == at }

    private fun isHeld() = suspected.values.any { inWindow(it) }

    private fun OutWord.ref() = TRef(surah, ayah, word)

    companion object {
        /** The longest a suspected mistake holds the close, after the window last changed. */
        const val HOLD_MAX_MS = 8_000L
    }
}

/** The error code (see [ReciteSink.error]) for a TilawaException's name. */
fun tilawaErrorCode(name: String?): String = when (name) {
    "MicrophoneError" -> "mic-unavailable"
    "TilawaLoadError", "ModelIntegrityError", "ModelBudgetError" -> "model-load-failed"
    else -> "engine-crashed"
}
