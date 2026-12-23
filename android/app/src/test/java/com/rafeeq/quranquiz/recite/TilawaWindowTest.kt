package com.rafeeq.quranquiz.recite

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TilawaWindowTest {

    private fun r(ayah: Int, word: Int, surah: Int = 1) = TRef(surah, ayah, word)

    private fun List<OutWord>?.refs() = this?.map { TRef(it.surah, it.ayah, it.word) }

    @Test
    fun growsWithEachNewWord() {
        val window = TilawaWindow()

        assertEquals(listOf(r(2, 1)), window.position(r(2, 1), emptyList()).refs())
        assertEquals(listOf(r(2, 1), r(2, 2)), window.position(r(2, 2), emptyList()).refs())
    }

    @Test
    fun newWordsAreCorrectWithNoHeardText() {
        val words = TilawaWindow().position(r(2, 1), emptyList())!!

        assertEquals(listOf(OutWord(1, 2, 1, ok = true, heard = null)), words)
    }

    @Test
    fun sameWordTwiceIsUnchanged() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())

        assertNull(window.position(r(2, 1), emptyList()))
    }

    @Test
    fun noPlaceIsUnchanged() {
        val window = TilawaWindow()

        assertNull(window.position(null, emptyList()))
    }

    @Test
    fun jumpForwardAddsOnlyTheNewWord() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())

        // The aligner judges the skipped words 2 and 3.
        assertEquals(listOf(r(2, 1), r(2, 4)), window.position(r(2, 4), emptyList()).refs())
    }

    @Test
    fun withdrawnWordsAreRemoved() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.position(r(2, 2), emptyList())
        window.position(r(2, 3), emptyList())

        // Tilawa relocated: 2 and 3 were not what it first thought, and 2:1 is still the place.
        assertEquals(listOf(r(2, 1)), window.position(r(2, 1), listOf(r(2, 2), r(2, 3))).refs())
    }

    @Test
    fun aWithdrawnWordHeardAgainIsAddedAgain() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.position(r(2, 2), listOf(r(2, 1)))

        assertEquals(listOf(r(2, 2), r(2, 1)), window.position(r(2, 1), emptyList()).refs())
    }

    @Test
    fun mistakeMarksWord() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.position(r(2, 2), emptyList())

        val words = window.mistake(r(2, 1))!!

        assertEquals(listOf(r(2, 1), r(2, 2)), words.refs())
        assertEquals(OutWord(1, 2, 1, ok = false, heard = null), words[0])
        assertEquals(true, words[1].ok)
    }

    @Test
    fun sameMistakeTwiceIsUnchanged() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.mistake(r(2, 1))

        assertNull(window.mistake(r(2, 1)))
    }

    @Test
    fun mistakeOnAWordNotPlacedIsInsertedInOrder() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.position(r(2, 3), emptyList())

        // Tilawa never placed the wrong word 2:2; it goes where it was said.
        val words = window.mistake(r(2, 2))!!

        assertEquals(listOf(r(2, 1), r(2, 2), r(2, 3)), words.refs())
        assertEquals(listOf(true, false, true), words.map { it.ok })
    }

    @Test
    fun mistakeAfterEveryWordGoesLast() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())

        assertEquals(listOf(r(2, 1), r(2, 2)), window.mistake(r(2, 2)).refs())
    }

    @Test
    fun mistakeOnAWordAlreadyFinalIsDropped() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.closeWindow()
        window.position(r(2, 2), emptyList())

        assertNull(window.mistake(r(2, 1)))
    }

    @Test
    fun closeWindowEmptiesIt() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.position(r(2, 2), emptyList())

        assertEquals(listOf(r(2, 1), r(2, 2)), window.closeWindow().refs())
        assertEquals(listOf(r(2, 3)), window.position(r(2, 3), emptyList()).refs())
    }

    @Test
    fun closingAnEmptyWindowSendsNothing() {
        val window = TilawaWindow()

        assertNull(window.closeWindow())
        window.position(r(2, 1), emptyList())
        assertNotNull(window.closeWindow())
        assertNull(window.closeWindow())
    }

    @Test
    fun theLastPlaceRepeatedAfterAFinalIsNotSentAgain() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.closeWindow()

        // Tilawa reports the same place again (its state changed, the reader did not move on).
        assertNull(window.position(r(2, 1), emptyList()))
    }

    @Test
    fun aRepeatedAyahAfterAFinalIsSentAgain() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.position(r(2, 2), emptyList())
        window.closeWindow()

        assertEquals(listOf(r(2, 1)), window.position(r(2, 1), emptyList()).refs())
    }

    @Test
    fun withdrawingAFinalWordChangesNothing() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.closeWindow()

        assertNull(window.position(null, listOf(r(2, 1))))
    }

    // ---- holding the close while a mistake is suspected --------------------------------------

    @Test
    fun noSuspectedMistakeMeansTheCloseNeedNotWait() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())

        assertEquals(0L, window.closeWait(quietMs = 1_500))
    }

    @Test
    fun suspectedOnAWindowWordHoldsTheClose() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())

        assertFalse(window.checker("a", "suspected", r(2, 1)))

        // The close waits for the verdict, up to HOLD_MAX_MS after the last change.
        assertEquals(TilawaWindow.HOLD_MAX_MS - 1_500, window.closeWait(quietMs = 1_500))
    }

    @Test
    fun suspectedOnAWordNotInTheWindowDoesNotHold() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())

        window.checker("a", "suspected", r(2, 3))

        assertEquals(0L, window.closeWait(quietMs = 1_500))
    }

    @Test
    fun confirmedWrongWordMarksTheWordAndTheCloseProceeds() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.checker("a", "suspected", r(2, 1))

        assertTrue(window.checker("a", "confirmed", r(2, 1)))
        window.mistake(r(2, 1))

        assertEquals(0L, window.closeWait(quietMs = 1_500))
        assertEquals(listOf(false), window.closeWindow()!!.map { it.ok })
    }

    @Test
    fun resolvedReleasesTheHoldWithoutAMistake() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.checker("a", "suspected", r(2, 1))

        assertTrue(window.checker("a", "resolved", r(2, 1)))

        assertEquals(0L, window.closeWait(quietMs = 1_500))
        assertEquals(listOf(true), window.closeWindow()!!.map { it.ok })
    }

    @Test
    fun uncertainReleasesTheHoldWithoutAMistake() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.checker("a", "suspected", r(2, 1))

        assertTrue(window.checker("a", "uncertain", r(2, 1)))

        assertEquals(0L, window.closeWait(quietMs = 1_500))
        assertEquals(listOf(true), window.closeWindow()!!.map { it.ok })
    }

    @Test
    fun theHoldLastsUntilEverySuspectedMistakeIsDecided() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.position(r(2, 2), emptyList())
        window.checker("a", "suspected", r(2, 1))
        window.checker("b", "suspected", r(2, 2))

        assertFalse(window.checker("a", "resolved", r(2, 1)))
        assertTrue(window.closeWait(quietMs = 1_500) > 0)
        assertTrue(window.checker("b", "resolved", r(2, 2)))
        assertEquals(0L, window.closeWait(quietMs = 1_500))
    }

    @Test
    fun theCapReleasesAStuckHold() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.checker("a", "suspected", r(2, 1))

        assertEquals(0L, window.closeWait(quietMs = TilawaWindow.HOLD_MAX_MS))
        assertEquals(0L, window.closeWait(quietMs = TilawaWindow.HOLD_MAX_MS + 1_000))
    }

    @Test
    fun aWithdrawnWordNoLongerHolds() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.position(r(2, 2), emptyList())
        window.checker("a", "suspected", r(2, 2))

        window.position(r(2, 1), listOf(r(2, 2)))

        assertEquals(0L, window.closeWait(quietMs = 1_500))
    }

    @Test
    fun closingTheWindowDropsItsHolds() {
        val window = TilawaWindow()
        window.position(r(2, 1), emptyList())
        window.checker("a", "suspected", r(2, 1))
        window.closeWindow()
        window.position(r(2, 2), emptyList())

        assertEquals(0L, window.closeWait(quietMs = 1_500))
        // A verdict on a hold already dropped changes nothing.
        assertFalse(window.checker("a", "resolved", r(2, 1)))
    }

    @Test
    fun errorCodes() {
        assertEquals("mic-unavailable", tilawaErrorCode("MicrophoneError"))
        assertEquals("model-load-failed", tilawaErrorCode("TilawaLoadError"))
        assertEquals("model-load-failed", tilawaErrorCode("ModelIntegrityError"))
        assertEquals("engine-crashed", tilawaErrorCode("SessionEndedError"))
        assertEquals("engine-crashed", tilawaErrorCode(null))
    }

    @Test
    fun aSuspicionBeforeItsWordIsPlacedHoldsTheClose() {
        val window = TilawaWindow()
        val at = TRef(2, 5, 3)
        assertFalse(window.checker("a", "suspected", at))
        assertEquals(0L, window.closeWait(0))
        window.position(at, emptyList())
        assertEquals(TilawaWindow.HOLD_MAX_MS, window.closeWait(0))
        assertTrue(window.checker("a", "confirmed", at))
        assertEquals(0L, window.closeWait(0))
    }

    @Test
    fun aSuspicionOnAWordNotPlacedOutlivesTheClose() {
        val window = TilawaWindow()
        window.position(TRef(2, 5, 2), emptyList())
        window.checker("a", "suspected", TRef(2, 5, 3))
        window.closeWindow()
        window.position(TRef(2, 5, 3), emptyList())
        assertEquals(TilawaWindow.HOLD_MAX_MS, window.closeWait(0))
    }
}
