package com.rafeeq.quranquiz.prayer

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * PrayerConfig's storage needs a Context, which a JVM unit test does not have,
 * so what is tested here is the part that has no Android dependency: the
 * defaults that every consumer falls back to.
 */
class PrayerConfigTest {

    @Test
    fun `defaults are the egyptian method and the shafi madhab`() {
        assertEquals("egyptian", PrayerConfig.DEFAULT_METHOD)
        assertEquals("shafi", PrayerConfig.DEFAULT_MADHAB)
    }

    @Test
    fun `an unknown method still yields usable parameters`() {
        // Falls back rather than throwing: a corrupt stored value must never
        // stop the widget or an alarm from computing a time.
        val params = PrayerTimesEngine.parametersFor("not-a-method", "shafi")
        assertEquals(
            PrayerTimesEngine.parametersFor(PrayerConfig.DEFAULT_METHOD, "shafi").fajrAngle,
            params.fajrAngle,
            0.001,
        )
    }

    @Test
    fun `distance from Tahrir Square to the Giza pyramids is about 12 km`() {
        assertEquals(12.17, PrayerConfig.distanceKm(30.0444, 31.2357, 29.9792, 31.1342), 0.05)
    }

    @Test
    fun `a coarse re-fix a few hundred metres away is the same place`() {
        assertTrue(PrayerConfig.isSamePlace(30.0444 to 31.2357, 30.0470, 31.2390))
    }

    @Test
    fun `a fix in another town is not the same place`() {
        // Cairo to Alexandria, ~180 km: the old city name must not stay.
        assertFalse(PrayerConfig.isSamePlace(30.0444 to 31.2357, 31.2001, 29.9187))
    }

    @Test
    fun `with no stored fix nothing counts as the same place`() {
        assertFalse(PrayerConfig.isSamePlace(null, 30.0444, 31.2357))
    }
}
