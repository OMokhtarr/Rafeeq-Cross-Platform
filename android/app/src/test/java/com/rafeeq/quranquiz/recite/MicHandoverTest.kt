package com.rafeeq.quranquiz.recite

import org.junit.Assert.assertEquals
import org.junit.Test

class MicHandoverTest {
    @Test
    fun `the next mic waits out the rest of the handover`() {
        MicHandover.released(1_000)
        assertEquals(MicHandover.WAIT_MS, MicHandover.waitFrom(1_000))
        assertEquals(50, MicHandover.waitFrom(1_000 + MicHandover.WAIT_MS - 50))
    }

    @Test
    fun `there is no wait once the handover is over`() {
        MicHandover.released(1_000)
        assertEquals(0, MicHandover.waitFrom(1_000 + MicHandover.WAIT_MS))
        assertEquals(0, MicHandover.waitFrom(60_000))
    }
}
