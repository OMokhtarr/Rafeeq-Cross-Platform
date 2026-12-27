package com.rafeeq.quranquiz.recite

/**
 * Tells Tasmee's engine which ayah is being recited, once per change. One per run, so the
 * first value is always told. The twin of iOS's ExpectedAyah.swift.
 *
 * The engine reads the whole open take again against what it is told, and may correct letters
 * at its start. When the reciter was lost inside a take, that start has to be cut from it
 * later, so nothing is expected again until the take has ended.
 */
internal class ExpectedAyah(private val tell: (surah: Int, ayah: Int) -> Unit) {
    private var current = NOTHING
    private var told: Pair<Int, Int>? = null
    private var held = false

    fun at(surah: Int, ayah: Int) = expect(surah to ayah)

    /** The place is not known. */
    fun unknown() = expect(NOTHING)

    /** The reciter was lost inside a take. */
    fun lost() {
        unknown()
        held = true
    }

    /** The take's final has been graded. */
    fun takeEnded() {
        held = false
        expect(current)
    }

    private fun expect(place: Pair<Int, Int>) {
        current = place
        if (held || place == told) return
        told = place
        tell(place.first, place.second)
    }

    private companion object {
        /** Surah 0 is the engine's "expect nothing". */
        val NOTHING = 0 to 0
    }
}
