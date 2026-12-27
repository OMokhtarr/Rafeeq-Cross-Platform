package com.rafeeq.quranquiz.recite

/** A Tasmee word verdict, mirrored from the SDK's WordMatchStatus so this file stays pure. */
enum class TStatus { PENDING, CURRENT, CORRECT, HARAKAT, WRONG }

/**
 * One word of a graded Tasmee session: [index] is Tasmee's 0-based word in [ayah], [reason] why
 * it is HARAKAT.
 */
data class TWord(
    val ayah: Int,
    val index: Int,
    val status: TStatus,
    val spoken: String,
    val reason: TReason = TReason.NONE,
) {
    fun isJudged(): Boolean =
        status == TStatus.CORRECT || status == TStatus.HARAKAT || status == TStatus.WRONG
}

/**
 * Turns graded Tasmee sessions into the windows JS expects: an interim is a cumulative
 * revision of the current window, and a final settles it.
 *
 * A window holds the words judged after the last word of the previous final, in session
 * order. Words not yet judged (PENDING, CURRENT) are not sent.
 *
 * Tasmee grades forward and cannot follow a reciter who repeats an ayah or jumps: it marks
 * what it hears WRONG against the ayah it expected. [RELOCATE_AFTER] WRONG words in a row
 * (counted across finals) end the window as a final and ask the backend to find the place
 * again. That final leaves out the WRONG run and every word after it: a repeated ayah is the
 * usual cause, and those words would be false mistakes. On a genuine jump the aligner judges
 * the skipped words from the place found next.
 */
class TasmeeWindow(val surah: Int) {

    /** [cutAt] is the first word (ayah, index) a relocation leaves out; null without one. */
    data class Update(
        val window: List<OutWord>,
        val isFinal: Boolean,
        val relocate: Boolean,
        val cutAt: Pair<Int, Int>?,
    )

    /** The last word of the previous final, as (ayah, index); null before the first. */
    private var settled: Pair<Int, Int>? = null

    /** WRONG words in a row at the end of the previous final. */
    private var wrongRun = 0

    /** [words] is the whole session as graded now, in session order. */
    fun update(words: List<TWord>, isFinal: Boolean): Update {
        val judged = words.filter { it.isJudged() && isAfterSettled(it) }
        var run = wrongRun
        // Where the WRONG run that asks to relocate starts in judged; -1 when none does.
        var cut = -1
        for ((i, word) in judged.withIndex()) {
            run = if (word.status == TStatus.WRONG) run + 1 else 0
            if (run >= RELOCATE_AFTER && cut < 0) cut = maxOf(0, i - run + 1)
        }
        val relocate = cut >= 0
        val final = isFinal || relocate
        if (final) {
            judged.lastOrNull()?.let { settled = it.ayah to it.index }
            wrongRun = if (relocate) 0 else run
        }
        val sent = if (relocate) judged.subList(0, cut) else judged
        val window = sent.map {
            OutWord(
                surah = surah,
                ayah = it.ayah,
                word = it.index,
                ok = it.status != TStatus.WRONG,
                heard = it.spoken.trim().ifEmpty { null },
            )
        }
        val cutAt = if (relocate) judged[cut].let { it.ayah to it.index } else null
        return Update(window, final, relocate, cutAt)
    }

    /** Forget the settled words and the WRONG run: a new session begins. */
    fun reset() {
        settled = null
        wrongRun = 0
    }

    private fun isAfterSettled(word: TWord): Boolean {
        val (ayah, index) = settled ?: return true
        return word.ayah > ayah || (word.ayah == ayah && word.index > index)
    }

    companion object {
        /** WRONG words in a row that mean the reciter is no longer where Tasmee thinks. */
        const val RELOCATE_AFTER = 3
    }
}
