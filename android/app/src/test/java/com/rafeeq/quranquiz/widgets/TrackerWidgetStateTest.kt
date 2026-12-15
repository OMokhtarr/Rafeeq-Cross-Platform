package com.rafeeq.quranquiz.widgets

import com.rafeeq.quranquiz.widgets.TrackerWidgetState.Change
import com.rafeeq.quranquiz.widgets.TrackerWidgetState.Snapshot
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Date

class TrackerWidgetStateTest {

    private val day = "2026-12-14"

    @Test
    fun `starts from the snapshot of the same day`() {
        assertEquals(
            setOf("fajr", "dhuhr"),
            TrackerWidgetState.doneOn(day, Snapshot(day, setOf("fajr", "dhuhr")), emptyList()),
        )
    }

    @Test
    fun `ignores a snapshot of another day`() {
        assertEquals(
            emptySet<String>(),
            TrackerWidgetState.doneOn(day, Snapshot("2026-12-13", setOf("fajr")), emptyList()),
        )
    }

    @Test
    fun `applies the day's changes in order, ignoring other days`() {
        val changes = listOf(
            Change(day, "asr", true),
            Change("2026-12-13", "isha", true),
            Change(day, "fajr", false),
            Change(day, "asr", false),
            Change(day, "asr", true),
        )
        assertEquals(
            setOf("asr"),
            TrackerWidgetState.doneOn(day, Snapshot(day, setOf("fajr")), changes),
        )
    }

    @Test
    fun `a change already in the snapshot changes nothing`() {
        assertEquals(
            setOf("fajr"),
            TrackerWidgetState.doneOn(day, Snapshot(day, setOf("fajr")), listOf(Change(day, "fajr", true))),
        )
    }

    @Test
    fun `changes round-trip through JSON`() {
        val changes = listOf(Change(day, "fajr", true), Change(day, "isha", false))
        assertEquals(changes, TrackerWidgetState.parseChanges(TrackerWidgetState.changesToJson(changes)))
        assertEquals(emptyList<Change>(), TrackerWidgetState.parseChanges(null))
        assertEquals(emptyList<Change>(), TrackerWidgetState.parseChanges("garbage"))
    }

    @Test
    fun `parses the snapshot widget-bridge sends and rejects a bad day`() {
        assertEquals(
            Snapshot(day, setOf("fajr")),
            TrackerWidgetState.parseSnapshot("""{"day":"$day","done":["fajr"]}"""),
        )
        assertNull(TrackerWidgetState.parseSnapshot("""{"day":"today","done":[]}"""))
    }

    @Test
    fun `a prayer opens at its time, and every prayer is open before Fajr`() {
        val asr = Date(1_000_000L)
        assertFalse(TrackerWidget.isOpen(asr, Date(999_999L), previousDay = false))
        assertTrue(TrackerWidget.isOpen(asr, Date(1_000_000L), previousDay = false))
        assertTrue(TrackerWidget.isOpen(asr, Date(0L), previousDay = true))
        // A missing time (no location) never locks.
        assertTrue(TrackerWidget.isOpen(null, Date(0L), previousDay = false))
    }
}
