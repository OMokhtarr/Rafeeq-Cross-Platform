package com.rafeeq.quranquiz.auto

import org.json.JSONObject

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

    /** How long each verse takes on the surah's recording, from a chapter_recitations response. */
    fun parseRecordingDurations(response: JSONObject): Map<String, Long> {
        val timestamps = response.optJSONObject("audio_file")?.optJSONArray("timestamps") ?: return emptyMap()
        val durations = HashMap<String, Long>()
        for (i in 0 until timestamps.length()) {
            val t = timestamps.optJSONObject(i) ?: continue
            val ms = t.optLong("timestamp_to") - t.optLong("timestamp_from")
            if (ms > 0) durations[t.optString("verse_key")] = ms
        }
        return durations
    }

    /** How long each verse's own file is, from a recitations/by_chapter response. The endpoint gives
     *  whole seconds, rounded down, so half of one is added to keep a long surah's total right. */
    fun parseFileDurations(response: JSONObject): Map<String, Long> {
        val files = response.optJSONArray("audio_files") ?: return emptyMap()
        val durations = HashMap<String, Long>()
        for (i in 0 until files.length()) {
            val file = files.optJSONObject(i) ?: continue
            val seconds = file.optLong("duration", -1L)
            if (seconds >= 0) durations[file.optString("verse_key")] = seconds * 1000 + 500
        }
        return durations
    }

    /**
     * The best length of each verse. The verse files are what plays, so their lengths win, except
     * for the few the endpoint lists at 3 or 6 times the real length, which the recording gives
     * away. The same rule as bestDurationMs in audio-duration.service.ts.
     */
    fun bestDurations(files: Map<String, Long>, recording: Map<String, Long>): Map<String, Long> =
        recording + files.filter { (key, ms) -> recording[key].let { it == null || ms <= it * 2 } }

    /**
     * [new] durations added to the [stored] ones of the same surahs, for the same reciter. A lookup
     * that failed for some verses must not lose what is already known about them; other surahs are
     * dropped, so the store stays small.
     */
    fun mergeDurations(stored: Map<String, Long>, new: Map<String, Long>): Map<String, Long> {
        val suras = new.keys.map { it.substringBefore(':') }.toSet()
        return stored.filterKeys { it.substringBefore(':') in suras } + new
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
