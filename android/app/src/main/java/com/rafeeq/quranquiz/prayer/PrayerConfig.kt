package com.rafeeq.quranquiz.prayer

import android.content.Context
import android.content.res.Configuration
import android.content.res.Resources
import java.util.Locale

/**
 * The prayer feature's stored state, in SharedPreferences.
 *
 * SharedPreferences rather than Capacitor Preferences because the widget and
 * the alarm receiver have no bridge to read the latter — they run with the app
 * closed. The web layer reaches this through RafeeqPrayerPlugin.
 */
object PrayerConfig {
    const val PREFS_NAME = "rafeeq_prayer"

    const val DEFAULT_METHOD = "egyptian"
    const val DEFAULT_MADHAB = "shafi"

    /**
     * 12-hour clock by default.
     *
     * Not `DateFormat.is24HourFormat(ctx)`: the widget shows prayer times,
     * which are spoken and written as "5:15 in the morning" across the app's
     * audience, and the device setting is as often an untouched ROM default
     * as a real preference. The user can still choose 24-hour explicitly.
     */
    const val DEFAULT_USE_24_HOUR = false

    private const val KEY_LAT = "lat"
    private const val KEY_LNG = "lng"
    private const val KEY_METHOD = "method"
    private const val KEY_MADHAB = "madhab"
    private const val KEY_PLACE_NAME = "place_name"
    private const val KEY_PLACE_NAME_AR = "place_name_ar"

    /** Sunrise is absent by design: it is displayed with the prayers but is
     *  not one, and never carries a reminder. */
    val DEFAULT_ENABLED_PRAYERS: Set<String> =
        setOf("fajr", "dhuhr", "asr", "maghrib", "isha")

    private const val KEY_REMINDERS = "reminders_enabled"
    private const val KEY_AZKAR_REMINDERS = "azkar_reminders_enabled"
    private const val KEY_FASTING_REMINDERS = "fasting_reminders_enabled"
    private const val KEY_STREAK_REMINDER = "streak_reminder_enabled"
    private const val KEY_STREAK_REMINDER_MINUTE = "streak_reminder_minute"
    private const val KEY_ENABLED_PRAYERS = "enabled_prayers"
    private const val KEY_USE_24_HOUR = "use_24_hour"
    private const val KEY_APP_NIGHT = "app_night"
    private const val KEY_APP_LANG = "app_lang"

    private fun prefs(ctx: Context) =
        ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    /** Null until a location has been granted and stored at least once. */
    fun coords(ctx: Context): Pair<Double, Double>? {
        val p = prefs(ctx)
        if (!p.contains(KEY_LAT) || !p.contains(KEY_LNG)) return null
        // Stored as bits because SharedPreferences has no Double accessor.
        val lat = Double.fromBits(p.getLong(KEY_LAT, 0L))
        val lng = Double.fromBits(p.getLong(KEY_LNG, 0L))
        return lat to lng
    }

    /**
     * How far a new fix may land from the stored one and still be the same
     * place. A coarse fix wanders by a few hundred metres between taps; a
     * different town is tens of kilometres away.
     */
    const val SAME_PLACE_KM = 5.0

    /** Great-circle (haversine) distance between two points, in kilometres. */
    fun distanceKm(lat1: Double, lng1: Double, lat2: Double, lng2: Double): Double {
        val dLat = Math.toRadians(lat2 - lat1)
        val dLng = Math.toRadians(lng2 - lng1)
        val a = Math.sin(dLat / 2).let { it * it } +
            Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) *
            Math.sin(dLng / 2).let { it * it }
        return 2 * 6371.0 * Math.asin(Math.sqrt(a.coerceIn(0.0, 1.0)))
    }

    /** Whether a name resolved for [old] still describes ([lat], [lng]). */
    fun isSamePlace(old: Pair<Double, Double>?, lat: Double, lng: Double): Boolean =
        old != null && distanceKm(old.first, old.second, lat, lng) <= SAME_PLACE_KM

    fun setCoords(ctx: Context, lat: Double, lng: Double) {
        val edit = prefs(ctx).edit()
            .putLong(KEY_LAT, lat.toRawBits())
            .putLong(KEY_LNG, lng.toRawBits())
        // A name belongs to the coordinates it was resolved for. Dropping it
        // after a real move means a user who travels and re-fixes is never
        // shown the city they left, even if the new lookup fails. A re-fix in
        // the same place keeps it, so the header does not blank to the page
        // title while the fresh lookup is still on the network.
        if (!isSamePlace(coords(ctx), lat, lng)) {
            edit.remove(KEY_PLACE_NAME).remove(KEY_PLACE_NAME_AR)
        }
        edit.apply()
    }

    /**
     * The language the widgets speak: Arabic on an Arabic device, English on
     * every other. Matches the values/ and values-ar/ string split, so the
     * dates and place formatted here agree with the resource labels.
     */
    fun widgetLocale(): Locale =
        if (Locale.getDefault().language == "ar") Locale("ar") else Locale.US

    /**
     * The cached human name for the stored coordinates in the widget's
     * language, if one resolved — falling back to the other language rather
     * than showing nothing.
     */
    fun placeName(ctx: Context): String? {
        val p = prefs(ctx)
        val en = p.getString(KEY_PLACE_NAME, null)
        val ar = p.getString(KEY_PLACE_NAME_AR, null)
        return if (widgetLocale().language == "ar") ar ?: en else en ?: ar
    }

    /** Whether a name is cached in both languages. */
    fun hasBothPlaceNames(ctx: Context): Boolean {
        val p = prefs(ctx)
        return p.getString(KEY_PLACE_NAME, null) != null &&
            p.getString(KEY_PLACE_NAME_AR, null) != null
    }

    /** Stores the names resolved for the stored coordinates; a null keeps the old one. */
    fun setPlaceNames(ctx: Context, english: String?, arabic: String?) {
        val e = prefs(ctx).edit()
        if (!english.isNullOrBlank()) e.putString(KEY_PLACE_NAME, english)
        if (!arabic.isNullOrBlank()) e.putString(KEY_PLACE_NAME_AR, arabic)
        e.apply()
    }

    fun method(ctx: Context): String =
        prefs(ctx).getString(KEY_METHOD, DEFAULT_METHOD) ?: DEFAULT_METHOD

    fun madhab(ctx: Context): String =
        prefs(ctx).getString(KEY_MADHAB, DEFAULT_MADHAB) ?: DEFAULT_MADHAB

    fun setMethod(ctx: Context, method: String) {
        prefs(ctx).edit().putString(KEY_METHOD, method).apply()
    }

    fun setMadhab(ctx: Context, madhab: String) {
        prefs(ctx).edit().putString(KEY_MADHAB, madhab).apply()
    }

    /** Clock the widget renders its times in. Global, not per-widget: two
     *  widgets showing the same timetable in different clocks would read as
     *  a bug rather than a choice. */
    fun use24Hour(ctx: Context): Boolean =
        prefs(ctx).getBoolean(KEY_USE_24_HOUR, DEFAULT_USE_24_HOUR)

    fun setUse24Hour(ctx: Context, use24: Boolean) {
        prefs(ctx).edit().putBoolean(KEY_USE_24_HOUR, use24).apply()
    }

    /**
     * Whether the app itself is in night mode.
     *
     * Rafeeq's theme is a stored preference of its own, not the device's, and
     * it lives in localStorage where no Activity can reach it. The web layer
     * mirrors it here on every change so native screens opened from the app —
     * the widget's appearance settings — can match it instead of following
     * the device and rendering white inside a dark app.
     *
     * Defaults to true because the app's own default theme is night
     * (ThemeContext DEFAULT_THEME).
     */
    fun appNight(ctx: Context): Boolean =
        prefs(ctx).getBoolean(KEY_APP_NIGHT, true)

    fun setAppNight(ctx: Context, night: Boolean) {
        prefs(ctx).edit().putBoolean(KEY_APP_NIGHT, night).apply()
    }

    /**
     * The app's own language ("ar" or "en"), mirrored from localStorage by
     * the web layer like [appNight]. Used by the widget's appearance screen,
     * which is part of the app; the widget itself follows the device
     * ([widgetLocale]). Defaults to Arabic, the app's own default.
     */
    fun appLocale(ctx: Context): Locale =
        if (prefs(ctx).getString(KEY_APP_LANG, "ar") == "en") Locale.US else Locale("ar")

    /**
     * The phone's own language-and-region (e.g. en-GB, ar-EG), whatever the
     * app's language: clock times in notifications and on the alarm screen
     * take their digits and am/pm from it, as on iOS. Read from the system's
     * configuration, so a context localised to [appLocale] can't mask it.
     */
    fun deviceLocale(): Locale = Resources.getSystem().configuration.locales[0]

    /**
     * The app's own strings, in [appLocale] whatever the device's language:
     * for what the app says outside its WebView — notifications, their
     * channels and the alarm screens.
     */
    fun appResources(ctx: Context): Resources {
        val config = Configuration(ctx.resources.configuration)
        config.setLocale(appLocale(ctx))
        return ctx.createConfigurationContext(config).resources
    }

    fun setAppLang(ctx: Context, lang: String) {
        prefs(ctx).edit().putString(KEY_APP_LANG, lang).apply()
    }

    fun remindersEnabled(ctx: Context): Boolean =
        prefs(ctx).getBoolean(KEY_REMINDERS, false)

    fun setRemindersEnabled(ctx: Context, enabled: Boolean) {
        prefs(ctx).edit().putBoolean(KEY_REMINDERS, enabled).apply()
    }

    /** Morning/evening azkar reminders; independent of the prayer toggle. */
    fun azkarRemindersEnabled(ctx: Context): Boolean =
        prefs(ctx).getBoolean(KEY_AZKAR_REMINDERS, false)

    fun setAzkarRemindersEnabled(ctx: Context, enabled: Boolean) {
        prefs(ctx).edit().putBoolean(KEY_AZKAR_REMINDERS, enabled).apply()
    }

    /** Evening-before Sunnah fasting reminders; independent of the other toggles. */
    fun fastingRemindersEnabled(ctx: Context): Boolean =
        prefs(ctx).getBoolean(KEY_FASTING_REMINDERS, false)

    fun setFastingRemindersEnabled(ctx: Context, enabled: Boolean) {
        prefs(ctx).edit().putBoolean(KEY_FASTING_REMINDERS, enabled).apply()
    }

    /** Daily hifz-streak reminder; independent of the other toggles. */
    fun streakReminderEnabled(ctx: Context): Boolean =
        prefs(ctx).getBoolean(KEY_STREAK_REMINDER, false)

    fun setStreakReminderEnabled(ctx: Context, enabled: Boolean) {
        prefs(ctx).edit().putBoolean(KEY_STREAK_REMINDER, enabled).apply()
    }

    /** 21:00 — the streak reminder's time until the user picks one. */
    const val DEFAULT_STREAK_REMINDER_MINUTE = 21 * 60

    /** Minutes since local midnight of the streak reminder. */
    fun streakReminderMinute(ctx: Context): Int =
        prefs(ctx).getInt(KEY_STREAK_REMINDER_MINUTE, DEFAULT_STREAK_REMINDER_MINUTE)

    fun setStreakReminderMinute(ctx: Context, minuteOfDay: Int) {
        prefs(ctx).edit().putInt(KEY_STREAK_REMINDER_MINUTE, minuteOfDay).apply()
    }

    fun enabledPrayers(ctx: Context): Set<String> =
        prefs(ctx).getStringSet(KEY_ENABLED_PRAYERS, DEFAULT_ENABLED_PRAYERS)
            ?: DEFAULT_ENABLED_PRAYERS

    fun setEnabledPrayers(ctx: Context, prayers: Set<String>) {
        prefs(ctx).edit().putStringSet(KEY_ENABLED_PRAYERS, prayers).apply()
    }

    /**
     * Times the user may never hide. A prayer-times app that can be configured
     * to omit Fajr is not one, so this is enforced here rather than only in the
     * UI — every read passes through sanitiseVisibleTimes.
     */
    val OBLIGATORY_TIMES: Set<String> =
        setOf("fajr", "dhuhr", "asr", "maghrib", "isha")

    /**
     * Sunrise joins the obligatory five; the supplementary times start hidden,
     * so the page looks exactly as it did before this preference existed.
     */
    val DEFAULT_VISIBLE_TIMES: Set<String> = OBLIGATORY_TIMES + "sunrise"

    private const val KEY_VISIBLE_TIMES = "visible_times"

    /** Forces the obligatory times in and drops anything that is not a real time. */
    fun sanitiseVisibleTimes(times: Set<String>): Set<String> {
        val known = PrayerName.values().map { it.name.lowercase() }.toSet()
        return (times + OBLIGATORY_TIMES).filter { it in known }.toSet()
    }

    fun visibleTimes(ctx: Context): Set<String> {
        val stored = prefs(ctx).getStringSet(KEY_VISIBLE_TIMES, null)
            ?: return DEFAULT_VISIBLE_TIMES
        return sanitiseVisibleTimes(stored)
    }

    fun setVisibleTimes(ctx: Context, times: Set<String>) {
        prefs(ctx).edit()
            .putStringSet(KEY_VISIBLE_TIMES, sanitiseVisibleTimes(times))
            .apply()
    }
}
