package com.rafeeq.quranquiz.auto

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class RafeeqSeekTest {

    private val keys = listOf("2:1", "2:2", "2:3")
    private val durations = mapOf("2:1" to 4_000L, "2:2" to 10_000L, "2:3" to 6_000L)

    @Test
    fun `verses start where the previous ones end`() {
        assertArrayEquals(longArrayOf(0L, 4_000L, 14_000L), RafeeqSeek.verseStarts(keys, durations))
    }

    @Test
    fun `a verse with no known duration leaves no model`() {
        assertNull(RafeeqSeek.verseStarts(keys, durations - "2:2"))
        assertNull(RafeeqSeek.verseStarts(emptyList(), durations))
    }

    @Test
    fun `a position past the current verse lands in the verse that holds it`() {
        val starts = RafeeqSeek.verseStarts(keys, durations)!!
        assertEquals(RafeeqSeek.Target(1, 6_000L), RafeeqSeek.locate(starts, 10_000L))
        assertEquals(RafeeqSeek.Target(2, 1_000L), RafeeqSeek.locate(starts, 15_000L))
    }

    @Test
    fun `a verse boundary lands at the start of the later verse`() {
        val starts = RafeeqSeek.verseStarts(keys, durations)!!
        assertEquals(RafeeqSeek.Target(1, 0L), RafeeqSeek.locate(starts, 4_000L))
    }

    @Test
    fun `positions outside the range clamp to its ends`() {
        val starts = RafeeqSeek.verseStarts(keys, durations)!!
        assertEquals(RafeeqSeek.Target(0, 0L), RafeeqSeek.locate(starts, -500L))
        assertEquals(RafeeqSeek.Target(2, 86_000L), RafeeqSeek.locate(starts, 100_000L))
    }

    @Test
    fun `durations survive being stored`() {
        assertEquals(durations, RafeeqSeek.decodeDurations(RafeeqSeek.encodeDurations(durations)))
        assertEquals(emptyMap<String, Long>(), RafeeqSeek.decodeDurations(""))
    }
}
