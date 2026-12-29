package com.rafeeq.quranquiz.recite

import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class RecitationSoundTest {
    @get:Rule
    val temp = TemporaryFolder()

    /** The unit tests have no media encoder, so this is what a phone without one gets. */
    @Test
    fun becomesAWavWhereItCannotBeEncoded() {
        val samples = ByteArray(32_000) { (it % 7).toByte() }
        val pcm = temp.newFile("a.pcm").apply { writeBytes(samples) }
        val sound = RecitationSound.make(pcm, temp.root, "a")
        assertEquals(File(temp.root, "a.wav"), sound)
        assertFalse(pcm.exists())
        assertFalse(File(temp.root, "a.m4a").exists())

        val bytes = sound.readBytes()
        val head = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
        assertEquals("RIFF", String(bytes, 0, 4))
        assertEquals(36 + samples.size, head.getInt(4))
        assertEquals("WAVEfmt ", String(bytes, 8, 8))
        assertEquals(1, head.getShort(22).toInt())
        assertEquals(16_000, head.getInt(24))
        assertEquals(16, head.getShort(34).toInt())
        assertEquals(samples.size, head.getInt(40))
        assertArrayEquals(samples, bytes.copyOfRange(44, bytes.size))
    }

    @Test
    fun knowsHowLongARecordingIs() {
        val pcm = temp.newFile("b.pcm").apply { writeBytes(ByteArray(16_000 * 2 * 3)) }
        assertEquals(3_000L, RecitationSound.durationMs(pcm))
    }
}
