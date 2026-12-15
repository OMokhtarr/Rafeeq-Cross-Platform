package com.rafeeq.quranquiz.widgets

import com.rafeeq.quranquiz.widgets.HifzWidgetState.Shown
import com.rafeeq.quranquiz.widgets.HifzWidgetState.Snapshot
import com.rafeeq.quranquiz.widgets.HifzWidgetState.Status
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDate

/**
 * The Hifz widget works out "today" itself from the last snapshot the app
 * sent. These pin it to the app's rules (hifz.service.ts,
 * streak-freeze.service.ts), so the widget and the Hifz page never disagree
 * about the streak.
 */
class HifzWidgetStateTest {

    private val today = LocalDate.of(2026, 12, 14)

    private fun snap(streak: Int, daysAgo: Long?, freezes: Int = 0, hasPlan: Boolean = true) =
        Snapshot(
            streak = streak,
            lastActive = daysAgo?.let { today.minusDays(it) },
            freezes = freezes,
            hasPlan = hasPlan,
            nextFrom = null,
            nextTo = null,
            lastPage = null,
        )

    @Test
    fun `nothing sent yet asks for the app to be opened`() {
        assertEquals(Shown(0, Status.NO_DATA), HifzWidgetState.evaluate(null, today))
    }

    @Test
    fun `active today is done`() {
        assertEquals(Shown(5, Status.DONE_TODAY), HifzWidgetState.evaluate(snap(5, 0), today))
    }

    @Test
    fun `active yesterday keeps the streak and waits for today`() {
        assertEquals(Shown(5, Status.KEEP_GOING), HifzWidgetState.evaluate(snap(5, 1), today))
    }

    @Test
    fun `missed days are bridged only when there are freezes for all of them`() {
        // Two days missed (3 days ago was the last), two freezes: bridged, and
        // the bridged days count toward the streak as they do in the app.
        assertEquals(Shown(7, Status.KEEP_GOING), HifzWidgetState.evaluate(snap(5, 3, freezes = 2), today))
        // One freeze for two missed days: all or nothing, so the streak is over.
        assertEquals(Shown(0, Status.START), HifzWidgetState.evaluate(snap(5, 3, freezes = 1), today))
    }

    @Test
    fun `a lost streak without a plan asks for one`() {
        assertEquals(Shown(0, Status.NO_PLAN), HifzWidgetState.evaluate(snap(5, 9, hasPlan = false), today))
        assertEquals(Shown(0, Status.NO_PLAN), HifzWidgetState.evaluate(snap(0, null, hasPlan = false), today))
    }

    @Test
    fun `no history with a plan asks to start`() {
        assertEquals(Shown(0, Status.START), HifzWidgetState.evaluate(snap(0, null), today))
    }

    @Test
    fun `a clock set back still reads as done rather than a negative gap`() {
        assertEquals(Shown(2, Status.DONE_TODAY), HifzWidgetState.evaluate(snap(2, -1), today))
    }

    @Test
    fun `parses what widget-bridge sends`() {
        val s = HifzWidgetState.parse(
            """{"streak":3,"lastActive":"2026-12-13","freezes":1,"hasPlan":true,""" +
                """"next":{"from":4,"to":6},"lastPage":77}""",
        )!!
        assertEquals(3, s.streak)
        assertEquals(LocalDate.of(2026, 12, 13), s.lastActive)
        assertEquals(1, s.freezes)
        assertEquals(4, s.nextFrom)
        assertEquals(6, s.nextTo)
        assertEquals(77, s.lastPage)
    }

    @Test
    fun `parses nulls and drops an out-of-range page`() {
        val s = HifzWidgetState.parse(
            """{"streak":0,"lastActive":null,"freezes":2,"hasPlan":false,"next":null,"lastPage":900}""",
        )!!
        assertNull(s.lastActive)
        assertNull(s.nextFrom)
        assertNull(s.lastPage)
    }

    @Test
    fun `rejects what is not JSON`() {
        assertNull(HifzWidgetState.parse("not json"))
    }
}
