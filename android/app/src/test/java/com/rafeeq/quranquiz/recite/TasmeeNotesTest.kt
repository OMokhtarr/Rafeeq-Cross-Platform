package com.rafeeq.quranquiz.recite

import org.junit.Assert.assertEquals
import org.junit.Test

class TasmeeNotesTest {

    private fun w(ayah: Int, index: Int, status: TStatus, reason: TReason = TReason.NONE) =
        TWord(ayah, index, status, "", reason)

    private fun List<OutNote>.short() = map { "${it.ayah}:${it.word}=${it.reason}" }

    @Test
    fun reportsJudgedWordsOnce() {
        val notes = TasmeeNotes(2)
        val words = listOf(
            w(5, 0, TStatus.CORRECT), w(5, 1, TStatus.HARAKAT, TReason.GHUNNAH), w(5, 2, TStatus.PENDING),
        )
        assertEquals(listOf("5:0=null", "5:1=ghunnah"), notes.update(words, null).short())
        assertEquals(emptyList<String>(), notes.update(words, null).short())
    }

    @Test
    fun aWordReadAgainProperlyClearsItsNote() {
        val notes = TasmeeNotes(2)
        notes.update(listOf(w(5, 0, TStatus.HARAKAT, TReason.MADD)), null)
        assertEquals(listOf("5:0=null"), notes.update(listOf(w(5, 0, TStatus.CORRECT)), null).short())
    }

    @Test
    fun aWrongWordHasNoNote() {
        assertEquals(
            listOf("5:0=null"),
            TasmeeNotes(2).update(listOf(w(5, 0, TStatus.WRONG)), null).short(),
        )
    }

    @Test
    fun leavesOutWhatARelocationLeavesOut() {
        val words = listOf(
            w(5, 0, TStatus.HARAKAT, TReason.VOWEL), w(5, 1, TStatus.WRONG), w(5, 2, TStatus.HARAKAT, TReason.MADD),
            w(6, 0, TStatus.HARAKAT, TReason.QALQALAH),
        )
        assertEquals(listOf("5:0=vowel"), TasmeeNotes(2).update(words, cutAt = 5 to 1).short())
    }

    @Test
    fun namesItsSurah() {
        assertEquals(2, TasmeeNotes(2).update(listOf(w(5, 0, TStatus.CORRECT)), null).single().surah)
    }
}
