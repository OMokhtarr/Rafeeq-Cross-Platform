package com.rafeeq.quranquiz.recite

/**
 * Notices that the reciter is being heard while no new word is placed. Inside a take the engine
 * places nothing past a stretch it cannot match, and a take ends only at a pause: a reciter who
 * went back, skipped, or ran one long ayah into the next was not followed until they stopped.
 *
 * It counts letters heard, not time, so a held madd is no stall. One per run. The twin of iOS's
 * StallWatch.swift.
 */
internal class StallWatch {
    /** Letters the open take had when last heard. */
    private var inTake = 0
    private var sincePlaced = 0

    /** Letters the open take had when the last word was placed. */
    var placedAt = 0
        private set

    /** A word was placed since the session began. */
    var hasPlaced = false
        private set

    val isStalled get() = sincePlaced >= LIMIT

    /** The open take now has [letters] letters. */
    fun heard(letters: Int) {
        if (letters > inTake) sincePlaced += letters - inTake
        inTake = letters
    }

    /** A word further on than any before it was placed. */
    fun placed() {
        sincePlaced = 0
        placedAt = inTake
        hasPlaced = true
    }

    /** A session begins at a new place. */
    fun sessionBegan() {
        hasPlaced = false
    }

    /** The place was lost, and is being looked for. */
    fun lost() {
        sincePlaced = 0
    }

    fun takeEnded() {
        inTake = 0
        placedAt = 0
    }

    companion object {
        /**
         * Vowels count, so about six words. Chosen on recorded recitations with repeats, skips
         * and garbled stretches: at 15 and 25 the place was changed too eagerly, and one
         * recitation was lost for 47 s.
         */
        const val LIMIT = 40
    }
}
