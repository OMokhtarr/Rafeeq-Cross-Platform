package com.rafeeq.quranquiz.recite

import java.io.File
import java.io.IOException
import java.util.UUID
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class RecitationStoreTest {
    @get:Rule
    val temp = TemporaryFolder()

    private lateinit var unsaved: File
    private lateinit var saved: File
    private lateinit var store: RecitationStore
    private val id = UUID.randomUUID().toString()

    @Before
    fun setUp() {
        unsaved = File(temp.root, "cache/recitations")
        saved = File(temp.root, "files/recitations")
        store = RecitationStore(unsaved, saved)
    }

    private fun recorded(id: String, type: String = "m4a") =
        File(unsaved.apply { mkdirs() }, "$id.$type").apply { writeText("sound") }

    @Test
    fun savesTheSoundWithItsDetails() {
        val sound = recorded(id)
        store.save(id, """{"id":"$id"}""")
        assertEquals(listOf("""{"id":"$id"}"""), store.list())
        assertFalse(sound.exists())
        assertEquals(File(saved, "$id.m4a"), store.sound(id))
        assertEquals("sound", store.sound(id)!!.readText())
    }

    @Test
    fun findsASoundThatIsNotSavedYetAndAWav() {
        val sound = recorded(id, "wav")
        assertEquals(sound, store.sound(id))
        store.save(id, "{}")
        assertEquals(File(saved, "$id.wav"), store.sound(id))
        assertNull(store.sound(UUID.randomUUID().toString()))
    }

    @Test
    fun deletingLeavesNothingBehind() {
        recorded(id)
        store.save(id, "{}")
        store.delete(id)
        assertEquals(emptyList<String>(), store.list())
        assertEquals(0, saved.list()!!.size)
        assertEquals(0, unsaved.list()!!.size)
    }

    @Test
    fun aFailedSaveKeepsTheUnsavedSound() {
        val sound = recorded(id)
        // A file where the folder should be: nothing can be written in it.
        saved.parentFile!!.mkdirs()
        saved.writeText("in the way")
        assertThrows(IOException::class.java) { store.save(id, "{}") }
        assertTrue(sound.exists())
    }

    @Test
    fun savingWithoutASoundFailsAndLeavesNoDetails() {
        assertThrows(IOException::class.java) { store.save(id, "{}") }
        assertEquals(emptyList<String>(), saved.list().orEmpty().toList())
    }

    @Test
    fun halfARecitationIsNotListedAndIsRemoved() {
        saved.mkdirs()
        File(saved, "$id.json").writeText("{}")
        File(saved, "${UUID.randomUUID()}.m4a").writeText("sound")
        assertEquals(emptyList<String>(), store.list())
        assertEquals(0, saved.list()!!.size)
    }

    @Test
    fun clearingTheUnsavedLeavesTheSaved() {
        recorded(id)
        store.save(id, "{}")
        recorded(UUID.randomUUID().toString(), "pcm")
        store.clearUnsaved()
        assertEquals(0, unsaved.list()!!.size)
        assertEquals(1, store.list().size)
    }

    @Test
    fun discardingRemovesOneUnsavedRecording() {
        recorded(id)
        recorded(id, "pcm")
        val other = recorded(UUID.randomUUID().toString())
        store.discard(id)
        assertEquals(listOf(other.name), unsaved.list()!!.toList())
    }

    @Test
    fun refusesAnIdThatIsNoRecording() {
        for (bad in listOf("../x", "", "a/b", "$id/..")) {
            assertThrows(IllegalArgumentException::class.java) { store.delete(bad) }
            assertThrows(IllegalArgumentException::class.java) { store.save(bad, "{}") }
            assertThrows(IllegalArgumentException::class.java) { store.sound(bad) }
        }
    }
}
