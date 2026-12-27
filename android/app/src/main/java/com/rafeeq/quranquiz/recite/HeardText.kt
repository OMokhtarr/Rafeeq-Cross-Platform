package com.rafeeq.quranquiz.recite

/** The start of a take: [runs] whole runs of one letter, then [rest] letters of the next run. */
internal data class HeardPrefix(val runs: Int, val rest: Int) {
    companion object {
        val NONE = HeardPrefix(0, 0)
    }
}

/**
 * Cuts from a take what came before the recitation. It is measured on a partial and cut from
 * later partials and from the take's final, and Tasmee does not write the two alike: a final
 * also carries signs, and a madd in it is as long as it was held. So a prefix is counted in
 * runs of the same letter, not in characters. The twin of iOS's HeardText.swift.
 */
internal object HeardText {
    /** How many letters [text] has. Vowel signs count; whitespace and Tasmee's own signs do not. */
    fun letterCount(text: String): Int = text.count { it.isLetterHeard() }

    /** The first [letters] letters of [text]; all of it when it has fewer. */
    fun prefix(text: String, letters: Int): HeardPrefix {
        val heard = text.filter { it.isLetterHeard() }
        val n = letters.coerceAtMost(heard.length)
        if (n <= 0) return HeardPrefix.NONE
        val runs = (0 until n).count { it == 0 || heard[it] != heard[it - 1] }
        if (n == heard.length || heard[n] != heard[n - 1]) return HeardPrefix(runs, 0)
        var start = n - 1
        while (start > 0 && heard[start - 1] == heard[n - 1]) start--
        return HeardPrefix(runs - 1, n - start)
    }

    /**
     * [text] without [prefix]. The last letter of a run the prefix ends inside is kept: the
     * run is shared (a basmala's م before a م), and what follows needs its letter.
     */
    fun drop(text: String, prefix: HeardPrefix): String {
        if (prefix == HeardPrefix.NONE) return text
        val heard = text.filterNot { it.isWhitespace() }
        var at = skipSigns(heard, 0)
        repeat(prefix.runs) { at = runEnd(heard, at) }
        val shared = letterCount(heard.substring(at, runEnd(heard, at)))
        repeat(prefix.rest.coerceAtMost(shared - 1)) { at = skipSigns(heard, at + 1) }
        return heard.substring(at)
    }

    /** The end of the run at [from], with the signs in and after it. */
    private fun runEnd(text: String, from: Int): Int {
        var at = from
        while (at < text.length && (text[at] == text[from] || text[at] in SIGNS)) at++
        return at
    }

    private fun skipSigns(text: String, from: Int): Int {
        var at = from
        while (at < text.length && text[at] in SIGNS) at++
        return at
    }

    private fun Char.isLetterHeard() = !isWhitespace() && this !in SIGNS

    /** Began in quiet, no qalqalah, no ghunnah: signs only a final has. */
    private const val SIGNS = "\u06DF\u06E0\u06E1"
}
