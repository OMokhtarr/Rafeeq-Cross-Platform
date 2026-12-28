package com.rafeeq.quranquiz.recite

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StallWatchTest {
    private val watch = StallWatch()

    @Test
    fun stallsOnceEnoughIsHeardWithNoNewWord() {
        watch.heard(StallWatch.LIMIT - 1)
        assertFalse(watch.isStalled)
        watch.heard(StallWatch.LIMIT)
        assertTrue(watch.isStalled)
    }

    @Test
    fun aHeldMaddIsNoStall() {
        repeat(100) { watch.heard(10) }
        assertFalse(watch.isStalled)
    }

    @Test
    fun aPlacedWordStartsTheCountAgain() {
        watch.heard(30)
        watch.placed()
        assertEquals(30, watch.placedAt)
        watch.heard(60)
        assertFalse(watch.isStalled)
        watch.heard(70)
        assertTrue(watch.isStalled)
    }

    @Test
    fun countsAcrossTakes() {
        watch.heard(25)
        watch.takeEnded()
        assertEquals(0, watch.placedAt)
        watch.heard(15)
        assertTrue(watch.isStalled)
    }

    @Test
    fun aNewSessionHasPlacedNothingYet() {
        watch.placed()
        assertTrue(watch.hasPlaced)
        watch.sessionBegan()
        assertFalse(watch.hasPlaced)
    }
}
