package com.rafeeq.quranquiz.recite

/**
 * Turns the sounds TajweedFormer hears into the windows JS expects: an interim is a cumulative
 * revision of the current window, and a final settles it.
 *
 * The model writes sounds with no gaps between words and does not say where in the Qur'an they
 * are. So the place is found first ([TajweedQuran.locate], or the quiz's hint), and the heard
 * sounds are then read against the expected ones from there, which gives the words.
 *
 *  - A word is wrong when most of its consonants are: one wrong consonant in a longer word is as
 *    likely the model's slip as the reciter's, and vowels never make a word wrong.
 *  - A word with none of its sounds heard is not sent; the aligner sees it was skipped.
 *  - A wrong word at the end of what was heard waits for a right one after it. [LOST_AFTER] wrong
 *    words in a row are never sent: the reciter is somewhere else (a repeated ayah, a jump).
 *  - Recitation from elsewhere matches some sounds here by chance, so the reciter is also taken to
 *    be elsewhere when most of the last [TAIL] consonants heard are not the expected ones, or when
 *    the whole window fits badly.
 *  - After a final the reciter may go back some words before going on, so the next window may
 *    begin at any word from [BACK_WORDS] before the place reached.
 *
 * Pure. Positions in the heard sounds count from the start of the take.
 */
class TajweedTracker(private val quran: TajweedQuran, hint: Hint? = null) {

    class Update(val words: List<OutWord>, val isFinal: Boolean)

    /** Where the window may begin: a word from [from], [expected] being the likely one. */
    private class Near(val from: Int, val expected: Int)

    /** One word read in the window. [heardTo] is one past its last heard sound. */
    private class Read(val word: Int, val ok: Boolean, val heardTo: Int, val heard: String)

    /** Null while the place is not known. */
    private var near: Near? = hint?.let { h ->
        val first = quran.wordAt(h.surah, h.ayah, 0)
        val word = quran.wordAt(h.surah, h.ayah, h.word)
        if (first == null || word == null) null else Near(first, word)
    }
    /** The first heard sound of the window. */
    private var base = 0
    private var last: List<OutWord> = emptyList()
    /** The word last reached, to choose between places that sound alike. */
    private var reached: Int? = near?.expected
    /** Where the last consonants heard stopped fitting the place, or null while they fit. */
    private var strayFrom: Int? = null

    /**
     * [heard] is every sound of the take so far. [isFinal]: the reciter paused, or the take
     * ended. Null when there is nothing new to send.
     */
    fun update(heard: IntArray, isFinal: Boolean): Update? {
        if (heard.size < base) base = heard.size
        if (near == null && !place(heard, isFinal)) return if (isFinal) close(heard, emptyList()) else null
        var words = read(heard)
        if (isLost(words, heard)) {
            val kept = beforeLoss(words)
            val resumed = heardAfter(kept)
            val found = quran.locate(heard, resumed, reached)
            val stillHere = found != null && isNext(found, kept)
            if (found != null && !found.ambiguous && !stillHere) {
                // Settle what was read before the jump; the new place opens the next window.
                kept.lastOrNull()?.let { reached = it.word }
                base = maxOf(resumed, found.heardFrom)
                near = Near(found.word, found.word)
                last = emptyList()
                return Update(out(kept), isFinal = true)
            }
            if (!stillHere) {
                words = kept
                // Lost for long with no pause: let the place go, so the window stays short.
                if (isFinal || heard.size - base >= LONG_WINDOW) {
                    near = null
                    return close(heard, words, from = resumed)
                }
            }
        }
        if (isFinal || heard.size - base >= LONG_WINDOW) {
            // A long stretch with no pause: settle all but its last words, which may still change.
            val settled = if (isFinal) words else words.dropLast(KEEP_WORDS)
            if (settled.isEmpty() && !isFinal) return null
            return close(heard, settled, from = if (isFinal) heard.size else settled.last().heardTo)
        }
        val shown = out(words.dropLastWhile { !it.ok })
        if (shown == last || shown.isEmpty()) return null
        last = shown
        return Update(shown, isFinal = false)
    }

    /** The next sounds come from a new take, counted from 0. The place is kept. Call after a final. */
    fun restartTake() {
        base = 0
        last = emptyList()
    }

    /** Finds the place of what was heard. On a pause a place that sounds like others will do. */
    private fun place(heard: IntArray, isFinal: Boolean): Boolean {
        val found = quran.locate(heard, base, reached) ?: return false
        if (found.ambiguous && !isFinal) return false
        base = found.heardFrom
        near = Near(found.word, found.word)
        return true
    }

    private fun close(heard: IntArray, words: List<Read>, from: Int = heard.size): Update? {
        val had = last.isNotEmpty()
        last = emptyList()
        // Nothing placed yet: keep listening to the same sounds, up to what a search can use.
        if (words.isEmpty() && near == null) {
            base = maxOf(base, minOf(from, heard.size - TajweedQuran.SEARCH_SOUNDS))
            return if (had) Update(emptyList(), isFinal = true) else null
        }
        base = from
        words.lastOrNull()?.let { read ->
            reached = read.word
            if (near != null) {
                val next = minOf(read.word + 1, quran.wordCount - 1)
                near = Near(maxOf(0, next - BACK_WORDS), next)
            }
        }
        return if (words.isEmpty() && !had) null else Update(out(words), isFinal = true)
    }

    /** The words of the window, read from the place on. */
    private fun read(heard: IntArray): List<Read> {
        strayFrom = null
        val near = near ?: return emptyList()
        val window = heard.copyOfRange(base, heard.size)
        if (window.isEmpty()) return emptyList()
        val sounds = quran.sounds
        val from = quran.wordStart[near.from]
        val to = minOf(sounds.size, quran.wordStart[near.expected] + window.size + AHEAD_SOUNDS)
        val path = TajweedPath.of(window, sounds, from, to, wordBefore = quran::wordBefore) { at ->
            when {
                at >= sounds.size || quran.wordStart[quran.wordOf[at]] != at -> FORBIDDEN
                quran.wordOf[at] == near.expected -> 0
                else -> ELSEWHERE
            }
        }
        // A window that fits badly as a whole is from elsewhere, though parts of it match.
        val poor = window.size >= TajweedQuran.MIN_SOUNDS && path.cost > window.size * POOR_FIT
        strayFrom = if (poor) base else stray(window, path)
        if (path.end <= path.start) return emptyList()

        val heardAs = HashMap<Int, Int>()
        for (i in window.indices) if (path.at[i] >= 0) heardAs[path.at[i]] = i
        val out = ArrayList<Read>()
        val lastWord = quran.wordOf[path.end - 1]
        var next = 0
        for (word in quran.wordOf[path.start]..lastWord) {
            val spoken = ArrayList<Int>()
            var consonants = 0
            var wrong = 0
            var to = -1
            for (at in quran.wordStart[word] until quran.wordStart[word + 1]) {
                val i = heardAs[at]
                if (TajweedSounds.isConsonant(sounds[at])) {
                    consonants++
                    if (i == null || TajweedSounds.swap(window[i], sounds[at]) >= WRONG_SOUND) wrong++
                }
                if (i != null) {
                    // Sounds that belong to no word are heard with the word they come before.
                    for (k in next..i) spoken += window[k]
                    next = i + 1
                    to = i + 1
                }
            }
            if (to < 0) continue
            val complete = word < lastWord || path.end >= lastConsonantEnd(word)
            if (!complete) continue
            val ok = !(wrong == consonants && consonants > 0 || wrong >= 2 && wrong > consonants * WRONG_SHARE)
            out += Read(word, ok, base + to, TajweedSounds.letters(spoken))
        }
        return out
    }

    /** Where the last [TAIL] consonants of the window begin, when fewer than half of them fit. */
    private fun stray(window: IntArray, path: TajweedPath): Int? {
        var seen = 0
        var fit = 0
        for (i in window.indices.reversed()) {
            if (!TajweedSounds.isConsonant(window[i])) continue
            seen++
            val at = path.at[i]
            if (at >= 0 && TajweedSounds.swap(window[i], quran.sounds[at]) < WRONG_SOUND) fit++
            if (seen == TAIL) return if (fit * 2 < TAIL) base + i else null
        }
        return null
    }

    /** One past the last consonant of a word: a pause drops the vowel after it. */
    private fun lastConsonantEnd(word: Int): Int {
        var end = quran.wordStart[word + 1]
        while (end - 1 > quran.wordStart[word] && TajweedSounds.isVowel(quran.sounds[end - 1])) end--
        return end
    }

    private fun isLost(words: List<Read>, heard: IntArray): Boolean =
        strayFrom != null || wrongRun(words) >= LOST_AFTER ||
            // Much heard since the last right word, and none of it a word here.
            heard.size - heardAfter(words.dropLastWhile { !it.ok }) >= LOST_SOUNDS

    /** The most wrong words in a row. */
    private fun wrongRun(words: List<Read>): Int {
        var run = 0
        var most = 0
        for (w in words) {
            run = if (w.ok) 0 else run + 1
            most = maxOf(most, run)
        }
        return most
    }

    /** The words before the first run of [LOST_AFTER] wrong ones, or before the wrong ones at the end. */
    private fun beforeLoss(words: List<Read>): List<Read> {
        var kept = words
        for (i in 0..words.size - LOST_AFTER) {
            if ((i until i + LOST_AFTER).none { words[it].ok }) {
                kept = words.subList(0, i)
                break
            }
        }
        strayFrom?.let { from -> kept = kept.takeWhile { it.heardTo <= from } }
        return kept.dropLastWhile { !it.ok }
    }

    private fun heardAfter(words: List<Read>): Int = words.lastOrNull()?.heardTo ?: base

    /** The search found the reciter going on from [kept]: what came between was a mistake, not a jump. */
    private fun isNext(found: TajweedQuran.Place, kept: List<Read>): Boolean {
        val next = kept.lastOrNull()?.let { it.word + 1 } ?: near?.expected ?: return false
        return found.word in next..next + LOST_AFTER
    }

    private fun out(words: List<Read>): List<OutWord> = words.map {
        OutWord(
            surah = quran.surahOf(it.word),
            ayah = quran.ayahOf(it.word),
            word = quran.indexOf(it.word),
            ok = it.ok,
            heard = if (it.ok) null else it.heard.ifEmpty { null },
        )
    }

    private companion object {
        const val FORBIDDEN = 100_000
        /** What beginning somewhere other than the expected word costs: half a wrong consonant. */
        const val ELSEWHERE = 2
        /** A swap that costs this much is another consonant, not a nasal heard as another. */
        const val WRONG_SOUND = 4
        const val WRONG_SHARE = 0.4f
        const val LOST_AFTER = 3
        const val LOST_SOUNDS = 24
        const val TAIL = 8
        /** The cost per sound above which a window does not belong here. */
        const val POOR_FIT = 1f
        const val BACK_WORDS = 40
        /** How far past the sounds heard the window looks: the words a reciter may skip. */
        const val AHEAD_SOUNDS = 40
        /** Sounds in a window with no pause before its words are settled (about 25 s). */
        const val LONG_WINDOW = 240
        const val KEEP_WORDS = 4
    }
}

/** The error code (see [ReciteSink.error]) for a TajweedError's code; null for any other failure. */
fun tajweedErrorCode(code: String?): String = when (code) {
    "invalid_key", "server_rejected" -> "no-key"
    null, "engine_failed", "session_open", "session_closed", "cancelled", "interrupted" -> "engine-crashed"
    // Downloads, storage, the signature checks and the licence lease: the model is not usable.
    else -> "model-load-failed"
}
