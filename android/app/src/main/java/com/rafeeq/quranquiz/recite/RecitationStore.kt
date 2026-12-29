package com.rafeeq.quranquiz.recite

import java.io.File
import java.io.IOException
import java.util.UUID

/**
 * The recordings of recite sessions on this phone. A saved one is two files that come and go
 * together: its sound, `<id>.m4a` (or `.wav`), and its details, `<id>.json`, which JS writes
 * and reads (recitations.service.ts).
 *
 * [unsaved] is a cache folder. [saved] must be one the phone does not back up: a recording
 * never leaves the phone.
 */
class RecitationStore(private val unsaved: File, private val saved: File) {

    /**
     * Keep the unsaved recording [id], with its [details]. When it cannot be kept, nothing of
     * it is left among the saved ones and the unsaved sound stays, to try again.
     */
    @Synchronized
    fun save(id: String, details: String) {
        check(id)
        val sound = soundIn(unsaved, id) ?: throw IOException("no sound to save")
        val target = File(saved, sound.name)
        try {
            if (!saved.isDirectory && !saved.mkdirs()) throw IOException("no folder for recordings")
            // The details first: a sound is listed only with them.
            File(saved, "$id.json").writeText(details)
            if (!sound.renameTo(target)) {
                sound.copyTo(target, overwrite = true)
                sound.delete()
            }
        } catch (e: IOException) {
            removeFrom(saved, id)
            throw e
        }
    }

    /** The details of every saved recording. What a crash left half saved is removed. */
    @Synchronized
    fun list(): List<String> {
        val files = saved.listFiles().orEmpty()
        val whole = files.groupBy { it.nameWithoutExtension }.filterValues { parts ->
            parts.any { it.extension == DETAILS } && parts.any { it.extension in SOUNDS }
        }
        files.filter { it.nameWithoutExtension !in whole }.forEach { it.delete() }
        return whole.values.mapNotNull { parts ->
            runCatching { parts.first { it.extension == DETAILS }.readText() }.getOrNull()
        }
    }

    @Synchronized
    fun delete(id: String) {
        check(id)
        removeFrom(saved, id)
    }

    /** The sound of the saved or unsaved recording [id]; null when it is gone. */
    @Synchronized
    fun sound(id: String): File? {
        check(id)
        return soundIn(saved, id) ?: soundIn(unsaved, id)
    }

    /** Delete the unsaved recording [id]. */
    @Synchronized
    fun discard(id: String) {
        check(id)
        removeFrom(unsaved, id)
    }

    /** Delete every recording that was not saved. */
    @Synchronized
    fun clearUnsaved() {
        unsaved.listFiles().orEmpty().forEach { it.delete() }
    }

    private fun soundIn(folder: File, id: String): File? =
        SOUNDS.map { File(folder, "$id.$it") }.firstOrNull { it.isFile }

    private fun removeFrom(folder: File, id: String) {
        folder.listFiles().orEmpty().filter { it.nameWithoutExtension == id }.forEach { it.delete() }
    }

    /** An id becomes a file name, so nothing but a recording's own is taken. */
    private fun check(id: String) {
        val known = runCatching { UUID.fromString(id).toString() == id }.getOrDefault(false)
        require(known) { "not a recording" }
    }

    private companion object {
        const val DETAILS = "json"
        val SOUNDS = listOf("m4a", "wav")
    }
}
