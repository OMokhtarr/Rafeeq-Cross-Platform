package com.rafeeq.quranquiz.auto

/**
 * Maps a position on the RANGE timeline (what the car / notification bar shows: all verses of the
 * queue back to back) to the verse that holds it and the offset inside that verse. The native
 * player only ever holds ONE verse, so a seek has to be resolved to (verse, offset) before it can
 * be applied.
 */
object RafeeqSeek {

    data class Target(val index: Int, val offsetMs: Long)

    /**
     * Where each verse starts on the range timeline, from per-verse durations keyed "sura:aya".
     * Null when any verse's duration is missing: a partial model would put every later verse in
     * the wrong place.
     */
    fun verseStarts(keys: List<String>, durationsMs: Map<String, Long>): LongArray? {
        if (keys.isEmpty()) return null
        val starts = LongArray(keys.size)
        var elapsed = 0L
        for ((i, key) in keys.withIndex()) {
            val dur = durationsMs[key] ?: return null
            if (dur <= 0L) return null
            starts[i] = elapsed
            elapsed += dur
        }
        return starts
    }

    /** The verse whose start is the last one at or before [positionMs], and the offset into it. */
    fun locate(starts: LongArray, positionMs: Long): Target {
        val pos = positionMs.coerceAtLeast(0L)
        var index = 0
        for (i in starts.indices) {
            if (starts[i] > pos) break
            index = i
        }
        return Target(index, (pos - starts[index]).coerceAtLeast(0L))
    }

    /** "sura:aya=ms" pairs, comma separated, for storing durations in preferences. */
    fun encodeDurations(durationsMs: Map<String, Long>): String =
        durationsMs.entries.joinToString(",") { "${it.key}=${it.value}" }

    fun decodeDurations(raw: String): Map<String, Long> =
        raw.split(",").mapNotNull { pair ->
            val (key, ms) = pair.split("=", limit = 2).takeIf { it.size == 2 } ?: return@mapNotNull null
            ms.toLongOrNull()?.takeIf { it > 0 }?.let { key to it }
        }.toMap()
}
