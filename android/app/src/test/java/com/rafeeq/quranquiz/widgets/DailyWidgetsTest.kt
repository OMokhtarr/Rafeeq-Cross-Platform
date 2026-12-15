package com.rafeeq.quranquiz.widgets

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate
import java.util.Calendar
import java.util.Date
import java.util.TimeZone

class DailyWidgetsTest {

    private val tz = TimeZone.getTimeZone("Asia/Riyadh")

    private fun at(day: Int, hour: Int, minute: Int = 0): Date =
        Calendar.getInstance(tz).apply {
            clear()
            set(2026, Calendar.DECEMBER, day, hour, minute, 0)
        }.time

    @Test
    fun `the next boundary is the earliest prayer still ahead`() {
        val now = at(14, 10)
        val fajr = at(14, 5)
        val asr = at(14, 15, 20)
        assertEquals(asr.time, DailyWidgets.nextBoundary(now, tz, listOf(fajr, asr)))
    }

    @Test
    fun `without a prayer ahead today it is just after midnight`() {
        val now = at(14, 22)
        val expected = at(15, 0).time + 30_000L
        assertEquals(expected, DailyWidgets.nextBoundary(now, tz, emptyList()))
        // Tomorrow's Fajr comes after midnight, so midnight still wins.
        assertEquals(expected, DailyWidgets.nextBoundary(now, tz, listOf(at(15, 5))))
    }

    @Test
    fun `the day starts at Fajr`() {
        val fajr = at(14, 5)
        assertEquals(LocalDate.of(2026, 12, 13), DailyWidgets.fajrDay(at(14, 3), tz, fajr))
        assertEquals(LocalDate.of(2026, 12, 14), DailyWidgets.fajrDay(at(14, 5), tz, fajr))
    }

    @Test
    fun `without Fajr the day is the calendar day`() {
        assertEquals(LocalDate.of(2026, 12, 14), DailyWidgets.fajrDay(at(14, 3), tz, null))
    }
}
