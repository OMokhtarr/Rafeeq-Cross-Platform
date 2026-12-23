package com.rafeeq.quranquiz.recite

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Sounds are written as in the model's token names: letters, a i u aa ii uu, and | between words. */
class TajweedTrackerTest {

    private val letters = "ءبتثجحخدذرزسشصضطظعغفقكلمنهوين"
    private val vowels = listOf("a", "i", "u", "aa", "ii", "uu")

    private fun ids(text: String): IntArray = text.split(" ").filter { it.isNotEmpty() }.map {
        when {
            it == "|" -> TajweedSounds.WORD_BAR
            it == "ں" -> 30
            it in vowels -> 31 + vowels.indexOf(it)
            else -> 2 + letters.indexOf(it).also { at -> require(at in 0..27) { "unknown sound" } }
        }
    }.toIntArray()

    private fun heard(text: String) = ids(text).filter { it != TajweedSounds.WORD_BAR }.toIntArray()

    private val fatiha = listOf(
        "ب i س م i | ل aa ه i | ر a ح م aa ن i | ر a ح ii م",
        "ء a ل ح a م د u | ل i ل aa ه i | ر a ب i | ل ع aa ل a م ii ن",
        "ء a ر a ح م aa ن i | ر a ح ii م",
        "م aa ل i ك i | ي a و م i | د ii ن",
        "ء i ي aa ك a | ن a ع ب u د u | و a ء i ي aa ك a | ن a س ت a ع ii ن",
        "ء i ه د i ن a | ص i ر aa ط a | ل م u س ت a ق ii م",
    )
    private val ikhlas = listOf(
        "ق u ل | ه u و a | ل aa ه u | ء a ح a د",
        "ء a ل aa ه u | ص a م a د",
        "ل a م | ي a ل i د | و a ل a م | ي uu ل a د",
        "و a ل a م | ي a ك u | ل a ه uu | ك u ف u و a ن | ء a ح a د",
    )
    private val quran = TajweedQuran(
        fatiha.mapIndexed { i, a -> TajweedAyah(1, i + 1, ids(a)) } +
            ikhlas.mapIndexed { i, a -> TajweedAyah(112, i + 1, ids(a)) },
    )

    private fun places(update: TajweedTracker.Update?) = update!!.words.map { Triple(it.surah, it.ayah, it.word) }

    @Test
    fun numbersWordsFromZeroInEachAyah() {
        assertEquals(4 + 4 + 2 + 3 + 4 + 3 + 4 + 2 + 4 + 5, quran.wordCount)
        val word = quran.wordAt(112, 3, 2)!!
        assertEquals(Triple(112, 3, 2), Triple(quran.surahOf(word), quran.ayahOf(word), quran.indexOf(word)))
        assertNull(quran.wordAt(2, 1, 0))
    }

    @Test
    fun findsThePlaceAndSplitsTheWords() {
        val update = TajweedTracker(quran).update(heard(fatiha[1]), isFinal = true)
        assertTrue(update!!.isFinal)
        assertEquals((0..3).map { Triple(1, 2, it) }, places(update))
        assertTrue(update.words.all { it.ok && it.heard == null })
    }

    @Test
    fun saysNothingUntilThePlaceIsKnown() {
        assertNull(TajweedTracker(quran).update(heard("ء a ل ح a"), isFinal = false))
    }

    @Test
    fun aHintNeedsNoSearch() {
        val update = TajweedTracker(quran, Hint(112, 3, 2)).update(heard("و a ل a م | ي uu ل a د"), isFinal = true)
        assertEquals(listOf(Triple(112, 3, 2), Triple(112, 3, 3)), places(update))
    }

    @Test
    fun marksAWrongWordWithWhatWasHeard() {
        val update = TajweedTracker(quran, Hint(1, 4, 0)).update(heard("م aa ل i ك i | ق a ر ش i | د ii ن"), isFinal = true)
        assertEquals(listOf(true, false, true), update!!.words.map { it.ok })
        assertEquals("قرش", update.words[1].heard)
    }

    @Test
    fun aVowelSlipIsNotAMistake() {
        val update = TajweedTracker(quran, Hint(1, 4, 0)).update(heard("م a ل a ك u | ي a و م a | د ii ن"), isFinal = true)
        assertEquals(listOf(true, true, true), update!!.words.map { it.ok })
    }

    @Test
    fun aSkippedWordIsLeftOut() {
        val update = TajweedTracker(quran, Hint(1, 5, 0))
            .update(heard("ء i ي aa ك a | ن a ع ب u د u | ن a س ت a ع ii ن"), isFinal = true)
        assertEquals(listOf(Triple(1, 5, 0), Triple(1, 5, 1), Triple(1, 5, 3)), places(update))
    }

    @Test
    fun aTrailingWrongWordWaitsForAFinal() {
        val sounds = heard("م aa ل i ك i | ق a ر ش i")
        val tracker = TajweedTracker(quran, Hint(1, 4, 0))
        assertEquals(listOf(Triple(1, 4, 0)), places(tracker.update(sounds, isFinal = false)))
        assertEquals(listOf(true, false), tracker.update(sounds, isFinal = true)!!.words.map { it.ok })
    }

    @Test
    fun theNextWindowGoesOnFromTheLast() {
        val tracker = TajweedTracker(quran)
        val first = heard(fatiha[1])
        tracker.update(first, isFinal = true)
        val next = tracker.update(first + heard(fatiha[2]), isFinal = true)
        assertEquals(listOf(Triple(1, 3, 0), Triple(1, 3, 1)), places(next))
        assertNull(tracker.update(first + heard(fatiha[2]), isFinal = true))
    }

    @Test
    fun aRepeatedAyahIsReadAgain() {
        val tracker = TajweedTracker(quran)
        val ayah = heard(fatiha[4])
        tracker.update(ayah, isFinal = true)
        assertEquals((0..3).map { Triple(1, 5, it) }, places(tracker.update(ayah + ayah, isFinal = true)))
    }

    @Test
    fun aJumpIsFollowed() {
        val tracker = TajweedTracker(quran)
        val first = heard(fatiha[4])
        tracker.update(first, isFinal = true)
        val later = first + heard(ikhlas[3])
        val words = ArrayList<OutWord>()
        // The jump itself closes a window; what follows opens the next.
        repeat(2) { tracker.update(later, isFinal = true)?.words?.let(words::addAll) }
        assertEquals((0..4).map { Triple(112, 4, it) }, words.map { Triple(it.surah, it.ayah, it.word) })
        assertTrue(words.all { it.ok })
    }

    @Test
    fun soundsThatFitNothingSendNothing() {
        val tracker = TajweedTracker(quran)
        assertNull(tracker.update(heard("ش u ث ii ظ ش ث uu غ ش u ض ز ii ث خ ش"), isFinal = true))
    }

    @Test
    fun findsThePlaceAgainAfterALongStretchFromElsewhereWithNoPause() {
        val tracker = TajweedTracker(quran, Hint(1, 1, 0))
        var sounds = IntArray(0)
        repeat(60) {
            sounds += heard("ش u ث ii ظ ش ث uu غ ش u ض")
            tracker.update(sounds, isFinal = false)
        }
        sounds += heard(ikhlas[3])
        val words = ArrayList<OutWord>()
        repeat(2) { tracker.update(sounds, isFinal = true)?.words?.let(words::addAll) }
        assertEquals((0..4).map { Triple(112, 4, it) }, words.map { Triple(it.surah, it.ayah, it.word) })
    }

    @Test
    fun aNewTakeKeepsThePlace() {
        val tracker = TajweedTracker(quran)
        tracker.update(heard(fatiha[1]), isFinal = true)
        tracker.restartTake()
        assertEquals(listOf(Triple(1, 3, 0), Triple(1, 3, 1)), places(tracker.update(heard(fatiha[2]), isFinal = true)))
    }

    @Test
    fun aPlaceThatSoundsLikeAnotherIsAmbiguous() {
        val twice = TajweedQuran((1..2).map { TajweedAyah(55, it, ids(fatiha[4])) })
        val sounds = heard(fatiha[4])
        assertTrue(twice.locate(sounds, 0)!!.ambiguous)
        val near = twice.locate(sounds, 0, near = 4)
        assertNotNull(near)
        assertFalse(near!!.ambiguous)
    }

    @Test
    fun mapsTheSdkErrorCodes() {
        assertEquals("no-key", tajweedErrorCode("invalid_key"))
        assertEquals("no-key", tajweedErrorCode("server_rejected"))
        assertEquals("model-load-failed", tajweedErrorCode("needs_connection"))
        assertEquals("engine-crashed", tajweedErrorCode("engine_failed"))
        assertEquals("engine-crashed", tajweedErrorCode(null))
    }

    @Test
    fun lostAfterAHintItLooksNearTheHintFirst() {
        val twice = TajweedQuran((1..40).map { TajweedAyah(55, it, ids(if (it % 20 == 3) fatiha[4] else fatiha[it % 3])) })
        val tracker = TajweedTracker(twice, Hint(55, 21, 0))
        val noise = heard("ش u ث ii ظ ش ث uu غ ش u ض ز ii ث خ ش")
        tracker.update(noise, isFinal = true)
        val words = tracker.update(noise + heard(fatiha[4]), isFinal = true)!!.words
        assertEquals(listOf(23), words.map { it.ayah }.distinct())
    }
}
