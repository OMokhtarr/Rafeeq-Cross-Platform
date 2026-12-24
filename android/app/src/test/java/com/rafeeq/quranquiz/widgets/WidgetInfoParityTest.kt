package com.rafeeq.quranquiz.widgets

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * The Android 12+ widget declarations are copies of the base ones plus the
 * settings screen. A size or label changed in one alone would only show on
 * half the phones.
 */
class WidgetInfoParityTest {

    private val extra = setOf("android:configure", "android:widgetFeatures")

    private fun attributes(file: File): Map<String, String> =
        Regex("""(android:\w+)="([^"]*)"""")
            .findAll(file.readText().replace(Regex("<!--.*?-->", RegexOption.DOT_MATCHES_ALL), ""))
            .associate { it.groupValues[1] to it.groupValues[2] }

    @Test
    fun `each Android 12 declaration is the base one plus the settings screen`() {
        val copies = File("src/main/res/xml-v31").listFiles().orEmpty()
        assertEquals(6, copies.size)
        copies.forEach { copy ->
            val base = attributes(File("src/main/res/xml/${copy.name}"))
            val v31 = attributes(copy)
            assertEquals(copy.name, base, v31 - extra)
            assertTrue(copy.name, v31.getValue("android:widgetFeatures").contains("configuration_optional"))
            assertEquals("com.rafeeq.quranquiz.prayer.PrayerWidgetConfigActivity", v31["android:configure"])
        }
    }

    /** Below Android 12 it would open the screen on every placement. */
    @Test
    fun `no base declaration names a settings screen`() {
        File("src/main/res/xml").listFiles().orEmpty()
            .filter { it.name.startsWith("widget_") }
            .forEach { assertFalse(it.name, "android:configure" in attributes(it)) }
    }
}
