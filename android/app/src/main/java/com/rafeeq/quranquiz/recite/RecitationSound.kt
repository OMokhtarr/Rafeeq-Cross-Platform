package com.rafeeq.quranquiz.recite

import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import java.io.File
import java.io.InputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Turns the raw samples of a recording (16 kHz, mono, 16-bit) into a sound file the app can
 * play: AAC, about a quarter of a megabyte a minute, or WAV when the phone cannot encode it.
 *
 * The samples are read in pieces, so a long session never sits in memory. Call it off the
 * main thread.
 */
object RecitationSound {
    private const val RATE = 16_000
    private const val BYTES_PER_SAMPLE = 2
    private const val BIT_RATE = 32_000
    private const val WAIT_US = 10_000L
    /** Rounds with nothing taken in or given out, each waiting up to twice [WAIT_US]. */
    private const val MAX_IDLE = 500

    fun durationMs(pcm: File): Long = pcm.length() / BYTES_PER_SAMPLE * 1_000 / RATE

    /** `<id>.m4a` or `<id>.wav` in [folder]. The samples are deleted once it is made. */
    fun make(pcm: File, folder: File, id: String): File {
        val aac = File(folder, "$id.m4a")
        val made = runCatching { encode(pcm, aac) }.fold(
            onSuccess = { aac },
            onFailure = {
                aac.delete()
                val wav = File(folder, "$id.wav")
                try {
                    wrap(pcm, wav)
                } catch (e: Exception) {
                    wav.delete()
                    throw e
                }
                wav
            },
        )
        pcm.delete()
        return made
    }

    private fun encode(pcm: File, to: File) {
        val format = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, RATE, 1).apply {
            setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
            setInteger(MediaFormat.KEY_BIT_RATE, BIT_RATE)
        }
        val codec = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC)
        try {
            codec.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            val muxer = MediaMuxer(to.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
            try {
                codec.start()
                pcm.inputStream().buffered().use { pump(it, codec, muxer) }
                // Writes the index: without it the file does not play.
                muxer.stop()
            } finally {
                muxer.release()
            }
        } finally {
            codec.release()
        }
    }

    private fun pump(samples: InputStream, codec: MediaCodec, muxer: MediaMuxer) {
        val info = MediaCodec.BufferInfo()
        var fed = 0L
        var allFed = false
        var track = -1
        var idle = 0
        while (true) {
            if (!allFed) {
                val slot = codec.dequeueInputBuffer(WAIT_US)
                if (slot >= 0) {
                    val buffer = codec.getInputBuffer(slot)!!
                    val chunk = samples.readWhole(buffer.remaining() / BYTES_PER_SAMPLE * BYTES_PER_SAMPLE)
                    val timeUs = fed / BYTES_PER_SAMPLE * 1_000_000 / RATE
                    allFed = chunk.isEmpty()
                    idle = 0
                    buffer.put(chunk)
                    fed += chunk.size
                    val flags = if (allFed) MediaCodec.BUFFER_FLAG_END_OF_STREAM else 0
                    codec.queueInputBuffer(slot, 0, chunk.size, timeUs, flags)
                }
            }
            val out = codec.dequeueOutputBuffer(info, WAIT_US)
            if (out == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                track = muxer.addTrack(codec.outputFormat)
                muxer.start()
            }
            if (out < 0) {
                // A codec that hangs is given up on, and the recording kept as WAV.
                check(++idle < MAX_IDLE) { "the encoder stopped" }
                continue
            }
            idle = 0
            // The codec's own settings went to the muxer with the format.
            val isSound = info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0
            if (isSound && info.size > 0) muxer.writeSampleData(track, codec.getOutputBuffer(out)!!, info)
            codec.releaseOutputBuffer(out, false)
            if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return
        }
    }

    /** Up to [max] bytes, fewer only at the end: half a sample is never handed on. */
    private fun InputStream.readWhole(max: Int): ByteArray {
        val bytes = ByteArray(max)
        var size = 0
        while (size < max) {
            val read = read(bytes, size, max - size)
            if (read < 0) break
            size += read
        }
        return bytes.copyOf(size / BYTES_PER_SAMPLE * BYTES_PER_SAMPLE)
    }

    private fun wrap(pcm: File, to: File) {
        val size = pcm.length().toInt()
        val head = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN)
            .put("RIFF".toByteArray()).putInt(36 + size)
            .put("WAVEfmt ".toByteArray()).putInt(16)
            .putShort(1).putShort(1)
            .putInt(RATE).putInt(RATE * BYTES_PER_SAMPLE)
            .putShort(BYTES_PER_SAMPLE.toShort()).putShort((BYTES_PER_SAMPLE * 8).toShort())
            .put("data".toByteArray()).putInt(size)
        to.outputStream().use { out ->
            out.write(head.array())
            pcm.inputStream().use { it.copyTo(out) }
        }
    }
}
