package com.rafeeq.quranquiz.widgets

import com.rafeeq.quranquiz.prayer.PrayerWidgetConfig.Appearance
import org.junit.Assert.assertEquals
import org.junit.Test

class WidgetLookTest {

    private val white = 0xFFFFFFFF.toInt()
    private val untouched = Appearance(null, 0, null, null, 14)

    /** The colours the widgets had before they could be customised. */
    @Test
    fun `an untouched widget keeps the theme's colours`() {
        listOf(WidgetLook(true), WidgetLook(true, untouched)).forEach {
            assertEquals(0xFF1A1A1A.toInt(), it.background)
            assertEquals(0xFFE8E8E8.toInt(), it.text)
            assertEquals(0xFFB0A898.toInt(), it.subtext)
            assertEquals(0xFFD4B48C.toInt(), it.accent)
            assertEquals(0x33D4B48C, it.accentFaint)
        }
        listOf(WidgetLook(false), WidgetLook(false, untouched)).forEach {
            assertEquals(white, it.background)
            assertEquals(0xFF111111.toInt(), it.text)
            assertEquals(0xFF3A3A3A.toInt(), it.subtext)
            assertEquals(0xFFB8860B.toInt(), it.accent)
            assertEquals(0x22B8860B, it.accentFaint)
        }
    }

    @Test
    fun `auto text stays readable on a chosen background`() {
        val look = WidgetLook(night = true, custom = untouched.copy(background = white))
        assertEquals(0xFF111111.toInt(), look.text)
        assertEquals(0xFFB8860B.toInt(), look.accent)
    }

    @Test
    fun `chosen colours win and transparency touches only the background`() {
        val look = WidgetLook(false, Appearance(0xFF000000.toInt(), 100, white, 0xFFDCE4FA.toInt(), 14))
        assertEquals(0x00000000, look.background)
        assertEquals(white, look.text)
        assertEquals(0xB8FFFFFF.toInt(), look.subtext)
        assertEquals(white, look.mutedIcon)
        assertEquals(0xFFDCE4FA.toInt(), look.accent)
    }

    /** The screen's slider only stops on multiples of the step, so the default must be one. */
    @Test
    fun `every kind's default size is on its slider`() {
        WidgetKind.values().forEach { kind ->
            val f = kind.fonts
            assertEquals(kind.key, 0, (f.default - f.min) % f.step)
            assertEquals(kind.key, 0, (f.max - f.min) % f.step)
        }
    }
}
