package com.rafeeq.quranquiz.recite

import org.junit.Assert.assertEquals
import org.junit.Test

class HeardTextTest {

    /** What is left of [final] once the first [letters] letters of [partial] are cut from it. */
    private fun cut(partial: String, letters: Int, final: String) =
        HeardText.drop(final, HeardText.prefix(partial, letters))

    @Test
    fun nothingToDropLeavesTheTextAlone() {
        assertEquals("\u06DFقُل هُوَ", HeardText.drop("\u06DFقُل هُوَ", HeardPrefix.NONE))
    }

    @Test
    fun ignoresTheSignsOfAFinal() {
        assertEquals("قُل", cut("ءِننقُل", 4, "\u06DFءِنن\u06E1قُل"))
    }

    @Test
    fun ignoresHowLongAMaddWasMeasured() {
        assertEquals("قُل", cut("هَااقُل", 4, "هَااااقُل"))
        assertEquals("قُل", cut("هَااااقُل", 6, "هَااقُل"))
    }

    @Test
    fun keepsTheAyahsLetterInASharedRun() {
        assertEquals("مَا", cut("رِممَا", 3, "رِممَا"))
        assertEquals("مَا", cut("رِممَا", 3, "رِمَا"))
    }

    @Test
    fun keepsTheSignsOfWhatIsLeft() {
        assertEquals("نن\u06E1ب\u06E0", cut("قُلننب", 3, "قُلنن\u06E1ب\u06E0"))
    }

    @Test
    fun ignoresWhitespace() {
        assertEquals("قُل", cut("ءِن نقُل", 4, "ءِ ننقُ ل"))
    }

    @Test
    fun countsLettersOnly() {
        assertEquals(3, HeardText.letterCount("\u06DFقُ ل\u06E0"))
        assertEquals("", cut("قُل", 9, "قُل"))
    }
}
