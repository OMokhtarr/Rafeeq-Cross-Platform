package com.rafeeq.quranquiz.recite

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TasmeeWindowTest {

    private fun w(ayah: Int, index: Int, status: TStatus, spoken: String = "") =
        TWord(ayah, index, status, spoken)

    @Test
    fun sendsJudgedWordsInOrder() {
        val window = TasmeeWindow(surah = 1)
        val update = window.update(
            listOf(
                w(2, 0, TStatus.CORRECT),
                w(2, 1, TStatus.HARAKAT, "لِلَّهَ"),
                w(2, 2, TStatus.WRONG, "لله"),
                w(2, 3, TStatus.PENDING),
            ),
            isFinal = false,
        )

        assertEquals(listOf(0, 1, 2), update.window.map { it.word })
        assertEquals(listOf(true, true, false), update.window.map { it.ok })
        assertEquals(listOf(1, 1, 1), update.window.map { it.surah })
        assertEquals(listOf(2, 2, 2), update.window.map { it.ayah })
        assertEquals("لله", update.window[2].heard)
        assertFalse(update.isFinal)
        assertFalse(update.relocate)
    }

    @Test
    fun currentWordIsNotSent() {
        val update = TasmeeWindow(surah = 1).update(
            listOf(w(1, 0, TStatus.CORRECT), w(1, 1, TStatus.CURRENT), w(1, 2, TStatus.PENDING)),
            isFinal = false,
        )

        assertEquals(listOf(0), update.window.map { it.word })
    }

    @Test
    fun finalStartsANewWindow() {
        val window = TasmeeWindow(surah = 2)
        val first = window.update(
            listOf(w(5, 0, TStatus.CORRECT), w(5, 1, TStatus.CORRECT), w(5, 2, TStatus.PENDING)),
            isFinal = true,
        )
        assertTrue(first.isFinal)
        assertEquals(listOf(0, 1), first.window.map { it.word })

        // The session as the next take grades it: the settled words are still in it.
        val next = window.update(
            listOf(
                w(5, 0, TStatus.CORRECT),
                w(5, 1, TStatus.CORRECT),
                w(5, 2, TStatus.CORRECT),
                w(6, 0, TStatus.WRONG, "قال"),
                w(6, 1, TStatus.PENDING),
            ),
            isFinal = false,
        )
        assertEquals(listOf(5 to 2, 6 to 0), next.window.map { it.ayah to it.word })
        assertFalse(next.isFinal)
    }

    @Test
    fun anInterimDoesNotMoveTheWindow() {
        val window = TasmeeWindow(surah = 1)
        window.update(listOf(w(1, 0, TStatus.CORRECT), w(1, 1, TStatus.PENDING)), isFinal = false)

        val again = window.update(listOf(w(1, 0, TStatus.CORRECT), w(1, 1, TStatus.CORRECT)), isFinal = false)

        assertEquals(listOf(0, 1), again.window.map { it.word })
    }

    @Test
    fun threeWrongInARowAsksToRelocate() {
        val relocating = TasmeeWindow(surah = 1).update(
            listOf(
                w(3, 0, TStatus.CORRECT),
                w(3, 1, TStatus.WRONG, "a"),
                w(3, 2, TStatus.WRONG, "b"),
                w(3, 3, TStatus.WRONG, "c"),
            ),
            isFinal = false,
        )
        assertTrue(relocating.relocate)
        assertTrue(relocating.isFinal)
        // The WRONG run is most likely a repeated ayah graded against the next one: not sent.
        assertEquals(listOf(0), relocating.window.map { it.word })

        val staying = TasmeeWindow(surah = 1).update(
            listOf(
                w(3, 0, TStatus.WRONG, "a"),
                w(3, 1, TStatus.CORRECT),
                w(3, 2, TStatus.WRONG, "b"),
                w(3, 3, TStatus.WRONG, "c"),
            ),
            isFinal = false,
        )
        assertFalse(staying.relocate)
        assertFalse(staying.isFinal)
    }

    @Test
    fun aWrongRunCarriesAcrossAFinal() {
        val window = TasmeeWindow(surah = 1)
        window.update(
            listOf(w(4, 0, TStatus.CORRECT), w(4, 1, TStatus.WRONG, "a"), w(4, 2, TStatus.WRONG, "b")),
            isFinal = true,
        )

        val next = window.update(
            listOf(
                w(4, 0, TStatus.CORRECT),
                w(4, 1, TStatus.WRONG, "a"),
                w(4, 2, TStatus.WRONG, "b"),
                w(4, 3, TStatus.WRONG, "c"),
            ),
            isFinal = false,
        )

        assertTrue(next.relocate)
        assertEquals(emptyList<Int>(), next.window.map { it.word })
    }

    @Test
    fun relocationDropsTheWrongRunAndWhatFollowsIt() {
        val update = TasmeeWindow(surah = 1).update(
            listOf(
                w(7, 0, TStatus.CORRECT),
                w(7, 1, TStatus.HARAKAT, "x"),
                w(7, 2, TStatus.WRONG, "a"),
                w(7, 3, TStatus.WRONG, "b"),
                w(7, 4, TStatus.WRONG, "c"),
                w(7, 5, TStatus.WRONG, "d"),
                w(7, 6, TStatus.CORRECT),
            ),
            isFinal = false,
        )

        assertTrue(update.relocate)
        assertTrue(update.isFinal)
        assertEquals(listOf(0, 1), update.window.map { it.word })
    }

    @Test
    fun namesTheFirstWordARelocationLeavesOut() {
        val lost = TasmeeWindow(surah = 1).update(
            listOf(
                w(2, 3, TStatus.CORRECT),
                w(3, 1, TStatus.WRONG, "a"), w(3, 2, TStatus.WRONG, "b"), w(3, 3, TStatus.WRONG, "c"),
            ),
            isFinal = false,
        )
        assertEquals(3 to 1, lost.cutAt)

        val found = TasmeeWindow(surah = 1).update(listOf(w(2, 3, TStatus.CORRECT)), isFinal = true)
        assertNull(found.cutAt)
    }

    @Test
    fun resetForgetsTheSettledWordsAndTheRun() {
        val window = TasmeeWindow(surah = 1)
        window.update(
            listOf(w(4, 0, TStatus.WRONG, "a"), w(4, 1, TStatus.WRONG, "b")),
            isFinal = true,
        )
        window.reset()

        val next = window.update(listOf(w(4, 0, TStatus.WRONG, "a")), isFinal = false)

        assertEquals(listOf(0), next.window.map { it.word })
        assertFalse(next.relocate)
    }

    @Test
    fun wrongWithNoHeardTextHasNullHeard() {
        val update = TasmeeWindow(surah = 1).update(
            listOf(w(1, 0, TStatus.WRONG, ""), w(1, 1, TStatus.WRONG, "  ")),
            isFinal = false,
        )

        assertNull(update.window[0].heard)
        assertNull(update.window[1].heard)
        assertFalse(update.window[0].ok)
    }
}
