package com.rafeeq.quranquiz.widgets

import com.rafeeq.quranquiz.widgets.AzkarWidget.Slot
import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.Calendar
import java.util.Date
import java.util.TimeZone

class AzkarWidgetTest {

    private val tz = TimeZone.getTimeZone("Africa/Cairo")

    private fun at(hour: Int, minute: Int = 0): Date =
        Calendar.getInstance(tz).apply {
            clear()
            set(2026, Calendar.DECEMBER, 14, hour, minute, 0)
        }.time

    @Test
    fun `morning runs from Fajr to Asr, evening from Asr to the next Fajr`() {
        val fajr = at(5, 10)
        val asr = at(14, 40)
        assertEquals(Slot.EVENING, AzkarWidget.slotAt(at(4), tz, fajr, asr))
        assertEquals(Slot.MORNING, AzkarWidget.slotAt(at(5, 10), tz, fajr, asr))
        assertEquals(Slot.MORNING, AzkarWidget.slotAt(at(14, 39), tz, fajr, asr))
        assertEquals(Slot.EVENING, AzkarWidget.slotAt(at(14, 40), tz, fajr, asr))
        assertEquals(Slot.EVENING, AzkarWidget.slotAt(at(23), tz, fajr, asr))
    }

    @Test
    fun `without prayer times it falls back to clock hours`() {
        assertEquals(Slot.EVENING, AzkarWidget.slotAt(at(3), tz, null, null))
        assertEquals(Slot.MORNING, AzkarWidget.slotAt(at(4), tz, null, null))
        assertEquals(Slot.MORNING, AzkarWidget.slotAt(at(14, 59), tz, null, null))
        assertEquals(Slot.EVENING, AzkarWidget.slotAt(at(15), tz, null, null))
    }
}
