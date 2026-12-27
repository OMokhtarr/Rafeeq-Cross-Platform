package com.rafeeq.quranquiz.recite

/**
 * Tells Tasmee's engine which ayah is being recited, once per change. One per run, so the
 * first value is always told. The twin of iOS's ExpectedAyah.swift.
 */
internal class ExpectedAyah(private val tell: (surah: Int, ayah: Int) -> Unit) {
    private var told: Pair<Int, Int>? = null

    fun at(surah: Int, ayah: Int) {
        val now = surah to ayah
        if (now == told) return
        told = now
        tell(surah, ayah)
    }

    /** The place is not known: surah 0 is the engine's "expect nothing". */
    fun unknown() = at(0, 0)
}
