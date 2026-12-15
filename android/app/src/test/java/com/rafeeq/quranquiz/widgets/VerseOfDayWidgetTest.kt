package com.rafeeq.quranquiz.widgets

import com.rafeeq.quranquiz.widgets.VerseOfDayWidget.Verse
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.time.LocalDate

class VerseOfDayWidgetTest {

    private val asset = File("src/main/assets/daily_verses.json")

    @Test
    fun `the bundled asset parses`() {
        assertTrue("missing ${asset.path}", asset.isFile)
        val verses = VerseOfDayWidget.parse(asset.readText())
        assertTrue(verses.size > 100)
        verses.forEach { v ->
            assertTrue(v.surah in 1..114)
            assertTrue(v.from in 1..v.to)
            assertTrue(v.text.isNotBlank())
        }
    }

    @Test
    fun `one verse a day, cycling through the list`() {
        val list = listOf(Verse(1, 2, 2, "a"), Verse(2, 3, 3, "b"), Verse(3, 4, 4, "c"))
        val day = LocalDate.of(2026, 12, 14)
        val first = VerseOfDayWidget.pick(list, day)
        assertEquals(first, VerseOfDayWidget.pick(list, day))
        assertEquals(first, VerseOfDayWidget.pick(list, day.plusDays(3)))
        assertTrue(first != VerseOfDayWidget.pick(list, day.plusDays(1)))
        // Days before 1970 must not index negatively.
        VerseOfDayWidget.pick(list, LocalDate.of(1960, 1, 1))
        assertNull(VerseOfDayWidget.pick(emptyList(), day))
    }

    @Test
    fun `the reference reads naturally in both languages`() {
        val range = Verse(2, 155, 157, "")
        assertEquals("البقرة · ١٥٥–١٥٧", VerseOfDayWidget.referenceLabel(range, arabic = true))
        assertEquals("Al-Baqarah 2:155–157", VerseOfDayWidget.referenceLabel(range, arabic = false))
        assertEquals("الرعد · ٢٨", VerseOfDayWidget.referenceLabel(Verse(13, 28, 28, ""), arabic = true))
    }
}
