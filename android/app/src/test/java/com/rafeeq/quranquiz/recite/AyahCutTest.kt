package com.rafeeq.quranquiz.recite

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AyahCutTest {
    private val cut = AyahCut()

    @Test
    fun theAyahTheSessionStartsOnIsNotCut() = assertFalse(cut.isDue(ayah = 0, begun = false))

    @Test
    fun cutsOnceWhenTheReciterReachesANewAyah() {
        assertTrue(cut.isDue(ayah = 1, begun = false))
        // The next partial is graded from the same baseline, and says so again.
        assertFalse(cut.isDue(ayah = 1, begun = false))
        assertTrue(cut.isDue(ayah = 2, begun = false))
    }

    @Test
    fun neverCutsInsideAnAyahAlreadyBegun() {
        assertFalse(cut.isDue(ayah = 1, begun = true))
        assertTrue(cut.isDue(ayah = 2, begun = false))
    }

    @Test
    fun aPartialThatTakesAnAyahBackDoesNotCutItAgain() {
        assertTrue(cut.isDue(ayah = 1, begun = false))
        assertFalse(cut.isDue(ayah = 0, begun = true))
        assertFalse(cut.isDue(ayah = 1, begun = false))
    }
}
