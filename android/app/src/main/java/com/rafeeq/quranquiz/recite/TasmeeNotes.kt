package com.rafeeq.quranquiz.recite

/** Why Tasmee calls a word HARAKAT, mirrored from the SDK's MistakeReason so this file stays pure. */
enum class TReason { NONE, VOWEL, MADD, GHUNNAH, QALQALAH }

/**
 * Which words' harakat and tajweed verdicts changed since the last final of one Tasmee
 * session. Unlike [TasmeeWindow] it looks at settled words too: the engine grades an ayah
 * again when it is read again from its start, and a word now said right must lose its note.
 * A word seen for the first time is always reported, since an earlier session may have left
 * a note on it. The twin of iOS's TasmeeNotes.swift.
 */
class TasmeeNotes(private val surah: Int) {
    private val known = HashMap<Pair<Int, Int>, TReason>()

    /**
     * [words] is the whole session as a final graded it. [cutAt] is the first word (ayah,
     * index) that a relocation leaves out, with every word after it.
     */
    fun update(words: List<TWord>, cutAt: Pair<Int, Int>?): List<OutNote> {
        val changed = ArrayList<OutNote>()
        for (word in words) {
            if (!word.isJudged()) continue
            if (cutAt != null && !word.isBefore(cutAt)) continue
            val reason = if (word.status == TStatus.HARAKAT) word.reason else TReason.NONE
            if (known.put(word.ayah to word.index, reason) == reason) continue
            changed += OutNote(surah, word.ayah, word.index, reason.code)
        }
        return changed
    }

    private fun TWord.isBefore(place: Pair<Int, Int>) =
        ayah < place.first || (ayah == place.first && index < place.second)

    private val TReason.code: String?
        get() = when (this) {
            TReason.NONE -> null
            TReason.VOWEL -> "vowel"
            TReason.MADD -> "madd"
            TReason.GHUNNAH -> "ghunnah"
            TReason.QALQALAH -> "qalqalah"
        }
}
