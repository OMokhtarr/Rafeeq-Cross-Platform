package com.rafeeq.quranquiz.auto

/**
 * What the native player plays after a verse while the JS brain is frozen or gone. The same order as
 * advance() in usePlaybackQueue.ts: the verse's own repeats, then a looping page or range, then the
 * next verse. The iPhone's counterpart is RecitationRules.swift.
 */
object RafeeqVerseRepeat {

    /** Plays of each verse when it repeats until the listener moves on. */
    const val ENDLESS = -1

    /** Verse [index] of the list, for the [play]th time in a row (from 1). */
    data class Step(val index: Int, val play: Int)

    /** The app's repeat setting: negative is endless, and a verse always plays at least once. */
    fun fromApp(repeatVerse: Int?): Int = when {
        repeatVerse == null -> 1
        repeatVerse < 0 -> ENDLESS
        else -> maxOf(1, repeatVerse)
    }

    fun playsAgain(play: Int, versePlays: Int): Boolean = versePlays == ENDLESS || play < versePlays

    /**
     * The step after verse [index] ended for the [play]th time in a row, in a list of [size] verses.
     * [loop] is the inclusive index range being looped, (-1, -1) for none. Null when the list is over.
     */
    fun after(index: Int, play: Int, versePlays: Int, loop: Pair<Int, Int>, size: Int): Step? {
        if (playsAgain(play, versePlays)) return Step(index, play + 1)
        val (loopFirst, loopLast) = loop
        if (loopFirst in 0..loopLast && index >= loopLast) return Step(loopFirst, 1)
        return if (index + 1 < size) Step(index + 1, 1) else null
    }
}
