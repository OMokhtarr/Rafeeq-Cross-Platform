package com.rafeeq.quranquiz.auto

import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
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
    fun `verse lengths are read from both endpoints`() {
        val files = JSONObject("""{"audio_files":[{"verse_key":"89:1","duration":0},{"verse_key":"89:2","duration":3},
            {"verse_key":"89:3","duration":null}]}""")
        assertEquals(mapOf("89:1" to 500L, "89:2" to 3_500L), RafeeqSeek.parseFileDurations(files))
        val recording = JSONObject("""{"audio_file":{"timestamps":[
            {"verse_key":"3:1","timestamp_from":0,"timestamp_to":7810},
            {"verse_key":"3:2","timestamp_from":7810,"timestamp_to":15860},
            {"verse_key":"3:3","timestamp_from":15860,"timestamp_to":15860}]}}""")
        assertEquals(mapOf("3:1" to 7_810L, "3:2" to 8_050L), RafeeqSeek.parseRecordingDurations(recording))
        assertEquals(emptyMap<String, Long>(), RafeeqSeek.parseFileDurations(JSONObject()))
        assertEquals(emptyMap<String, Long>(), RafeeqSeek.parseRecordingDurations(JSONObject()))
    }

    @Test
    fun `a file listed at many times its length is given away by the recording`() {
        val files = mapOf("4:108" to 26_500L, "4:109" to 197_500L, "4:110" to 9_500L)
        val recording = mapOf("4:108" to 21_200L, "4:109" to 32_900L, "4:111" to 7_000L)
        assertEquals(
            mapOf("4:108" to 26_500L, "4:109" to 32_900L, "4:110" to 9_500L, "4:111" to 7_000L),
            RafeeqSeek.bestDurations(files, recording),
        )
    }

    @Test
    fun `a partial lookup keeps what is known of the same surah only`() {
        val stored = mapOf("2:1" to 1L, "2:2" to 2L, "3:1" to 3L)
        assertEquals(mapOf("2:1" to 1L, "2:2" to 20L), RafeeqSeek.mergeDurations(stored, mapOf("2:2" to 20L)))
    }

    @Test
    fun `the car's and the app's names for a reciter match`() {
        assertTrue(RafeeqAudioUrls.sameReciter("minshawi-murattal", "9"))
        assertTrue(RafeeqAudioUrls.sameReciter("12", "12"))
        assertFalse(RafeeqAudioUrls.sameReciter("minshawi-murattal", "8"))
        assertFalse(RafeeqAudioUrls.sameReciter("11", "12"))
        assertFalse(RafeeqAudioUrls.sameReciter("", ""))
    }

    @Test
    fun `durations survive being stored`() {
        assertEquals(durations, RafeeqSeek.decodeDurations(RafeeqSeek.encodeDurations(durations)))
        assertEquals(emptyMap<String, Long>(), RafeeqSeek.decodeDurations(""))
    }
}
