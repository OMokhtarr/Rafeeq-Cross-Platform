package com.rafeeq.quranquiz.recite

import org.junit.Assert.assertEquals
import org.junit.Test

class ExpectedAyahTest {
    private val told = mutableListOf<Pair<Int, Int>>()
    private val expected = ExpectedAyah { surah, ayah -> told += surah to ayah }

    @Test
    fun tellsTheEngineOnlyWhenTheAyahChanges() {
        expected.at(2, 5)
        expected.at(2, 5)
        expected.at(2, 6)
        assertEquals(listOf(2 to 5, 2 to 6), told)
    }

    @Test
    fun expectsNothingOnceThePlaceIsLost() {
        expected.at(2, 5)
        expected.unknown()
        expected.unknown()
        expected.at(2, 5)
        assertEquals(listOf(2 to 5, 0 to 0, 2 to 5), told)
    }

    @Test
    fun keepsStillAfterLosingThePlaceUntilTheTakeEnds() {
        expected.at(67, 4)
        expected.lost()
        expected.at(67, 3)
        expected.at(67, 4)
        assertEquals(listOf(67 to 4, 0 to 0), told)
        expected.takeEnded()
        expected.at(67, 5)
        assertEquals(listOf(67 to 4, 0 to 0, 67 to 4, 67 to 5), told)
    }

    @Test
    fun aTakeThatEndsWithThePlaceStillLostTellsNothing() {
        expected.at(67, 4)
        expected.lost()
        expected.takeEnded()
        assertEquals(listOf(67 to 4, 0 to 0), told)
        expected.at(67, 3)
        assertEquals(67 to 3, told.last())
    }

    @Test
    fun tellsANewRunThatNothingIsKnown() {
        expected.unknown()
        assertEquals(listOf(0 to 0), told)
    }
}
