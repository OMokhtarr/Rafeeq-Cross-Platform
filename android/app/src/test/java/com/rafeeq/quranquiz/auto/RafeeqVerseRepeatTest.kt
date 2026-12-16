package com.rafeeq.quranquiz.auto

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** What the player plays by itself once the app is asleep behind a locked screen. */
class RafeeqVerseRepeatTest {

    private val noLoop = -1 to -1

    /** The verses heard, in order, when native walks a list starting at [index] on its [play]th play. */
    private fun heard(
        size: Int,
        versePlays: Int,
        index: Int = 0,
        play: Int = 1,
        loop: Pair<Int, Int> = noLoop,
        atMost: Int = 50,
    ): List<Int> {
        val verses = mutableListOf(index)
        var step: RafeeqVerseRepeat.Step? = RafeeqVerseRepeat.Step(index, play)
        while (verses.size < atMost) {
            step = RafeeqVerseRepeat.after(step!!.index, step.play, versePlays, loop, size) ?: break
            verses += step.index
        }
        return verses
    }

    @Test
    fun `once plays every verse a single time and ends`() {
        assertEquals(listOf(0, 1, 2), heard(size = 3, versePlays = 1))
    }

    @Test
    fun `three times plays every verse three times, the last one included`() {
        assertEquals(listOf(0, 0, 0, 1, 1, 1), heard(size = 2, versePlays = 3))
    }

    @Test
    fun `endless never leaves the verse`() {
        assertEquals(List(50) { 1 }, heard(size = 3, versePlays = RafeeqVerseRepeat.ENDLESS, index = 1))
    }

    @Test
    fun `plays the app already made count`() {
        assertEquals(listOf(0, 0, 1, 1, 1), heard(size = 2, versePlays = 3, play = 2))
        assertEquals(listOf(0, 1, 1, 1), heard(size = 2, versePlays = 3, play = 3))
    }

    @Test
    fun `a repeat lowered below the plays already made moves on`() {
        assertEquals(listOf(0, 1), heard(size = 2, versePlays = 1, play = 3))
    }

    @Test
    fun `a looping page repeats each verse before going back to its start`() {
        assertEquals(
            listOf(1, 1, 2, 2, 1, 1, 2, 2),
            heard(size = 4, versePlays = 2, index = 1, loop = 1 to 2, atMost = 8),
        )
    }

    @Test
    fun `only a verse with plays left is played again`() {
        assertTrue(RafeeqVerseRepeat.playsAgain(play = 2, versePlays = 3))
        assertFalse(RafeeqVerseRepeat.playsAgain(play = 3, versePlays = 3))
        assertTrue(RafeeqVerseRepeat.playsAgain(play = 99, versePlays = RafeeqVerseRepeat.ENDLESS))
    }

    @Test
    fun `the app's number is read as a count or endless`() {
        assertEquals(1, RafeeqVerseRepeat.fromApp(null))
        assertEquals(1, RafeeqVerseRepeat.fromApp(0))
        assertEquals(3, RafeeqVerseRepeat.fromApp(3))
        assertEquals(RafeeqVerseRepeat.ENDLESS, RafeeqVerseRepeat.fromApp(-1))
    }
}
