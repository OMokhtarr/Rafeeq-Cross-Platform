package com.rafeeq.quranquiz.widgets

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import com.rafeeq.quranquiz.prayer.PrayerAlarmScheduler
import com.rafeeq.quranquiz.prayer.PrayerConfig
import com.rafeeq.quranquiz.prayer.PrayerName
import com.rafeeq.quranquiz.prayer.PrayerTimesEngine
import java.time.LocalDate
import java.time.ZoneId
import java.util.Calendar
import java.util.Date
import java.util.TimeZone

/**
 * The widgets whose content changes with the day rather than with each
 * prayer: verse of the day, Hifz streak, morning/evening azkar and the
 * worship tracker.
 *
 * They share one refresh alarm. It fires at the next moment any of them can
 * change: local midnight (the Hifz streak's calendar day), Fajr (a new verse,
 * morning azkar, the tracker's new day), Asr (evening azkar) and each of the
 * other prayers (a tracker cell unlocks). Without a stored location only
 * midnight is left, and Fajr-based days fall back to the calendar day, the
 * same fallback the app's tracker and azkar use.
 *
 * Kept apart from the prayer widgets' own chain
 * ([PrayerAlarmScheduler.scheduleMidnightRoll]): that one is cancelled when
 * the last prayer widget is removed and does nothing without a location,
 * while these widgets work without either.
 *
 * Each provider also has a 30-minute `updatePeriodMillis` backstop, so a
 * force-stop that wipes the alarm costs half an hour at most.
 */
object DailyWidgets {

    private const val REQUEST_CODE = 4700

    /** Just after midnight, so the new date is certain on every clock. */
    private const val MIDNIGHT_SLACK_MS = 30_000L

    /** Every provider class refreshed here. */
    private val providers: List<Class<*>> = listOf(
        VerseOfDayWidget::class.java,
        HifzStreakWidget::class.java,
        AzkarWidget::class.java,
        TrackerWidget::class.java,
    )

    /**
     * Re-renders every placed daily widget and re-arms the shared alarm.
     *
     * Called from [com.rafeeq.quranquiz.prayer.PrayerWidgetProvider.refresh],
     * the single entry point every refresh trigger in the app already calls
     * (boot, time zone and language changes, location and settings changes,
     * the theme mirror), so these widgets follow all of them.
     */
    fun refreshAll(ctx: Context) {
        VerseOfDayWidget.refresh(ctx)
        HifzStreakWidget.refresh(ctx)
        AzkarWidget.refresh(ctx)
        TrackerWidget.refresh(ctx)
        scheduleRoll(ctx)
    }

    fun anyPlaced(ctx: Context): Boolean {
        val mgr = AppWidgetManager.getInstance(ctx) ?: return false
        return providers.any { mgr.getAppWidgetIds(ComponentName(ctx, it)).isNotEmpty() }
    }

    /** Arms the shared alarm for the next boundary, or cancels it when no daily widget is placed. */
    fun scheduleRoll(ctx: Context) {
        if (!anyPlaced(ctx)) {
            cancelRoll(ctx)
            return
        }
        val now = Date()
        val tz = TimeZone.getDefault()
        val at = nextBoundary(now, tz, prayerBoundaries(ctx, now, tz))
        PrayerAlarmScheduler.setAlarm(ctx, at, rollIntent(ctx))
    }

    fun cancelRoll(ctx: Context) {
        val alarmManager = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        alarmManager.cancel(rollIntent(ctx))
    }

    private fun rollIntent(ctx: Context): PendingIntent =
        PendingIntent.getBroadcast(
            ctx,
            REQUEST_CODE,
            Intent(ctx, DailyWidgetRollReceiver::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )

    /** The five prayers, whose times unlock the tracker widget's cells. */
    private val PRAYERS = listOf(
        PrayerName.FAJR, PrayerName.DHUHR, PrayerName.ASR, PrayerName.MAGHRIB, PrayerName.ISHA,
    )

    /**
     * The five prayer times today and tomorrow, or empty without a stored
     * location. Fajr and Asr move the verse, azkar and tracker day; every
     * prayer unlocks its tracker cell.
     */
    private fun prayerBoundaries(ctx: Context, now: Date, tz: TimeZone): List<Date> {
        val (lat, lng) = PrayerConfig.coords(ctx) ?: return emptyList()
        val method = PrayerConfig.method(ctx)
        val madhab = PrayerConfig.madhab(ctx)
        val tomorrow = Date(now.time + 24 * 60 * 60 * 1000L)
        return listOf(now, tomorrow).flatMap { day ->
            val times = PrayerTimesEngine.timesFor(lat, lng, day, method, madhab, tz).times
            PRAYERS.mapNotNull { times[it] }
        }
    }

    /**
     * The earliest of next midnight (plus a little slack) and any of
     * [candidates] strictly after [now], in epoch millis. Pure, for tests.
     */
    internal fun nextBoundary(now: Date, tz: TimeZone, candidates: List<Date>): Long {
        val midnight = Calendar.getInstance(tz).apply {
            time = now
            add(Calendar.DAY_OF_YEAR, 1)
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis + MIDNIGHT_SLACK_MS
        val nextPrayer = candidates.map { it.time }.filter { it > now.time }.minOrNull()
        return if (nextPrayer != null && nextPrayer < midnight) nextPrayer else midnight
    }

    /**
     * The "Fajr day" [now] belongs to: the calendar date, except between
     * midnight and Fajr, which still belong to the day before. The rule the
     * worship tracker and the azkar counters use (trackingDayKey in
     * trackerLogic.ts), so a widget never flips its day hours before the app.
     *
     * [fajrToday] is today's Fajr, or null without a location (or inside the
     * midnight-sun window), when the calendar date is used as it is.
     */
    internal fun fajrDay(now: Date, tz: TimeZone, fajrToday: Date?): LocalDate {
        val zone = runCatching { tz.toZoneId() }.getOrDefault(ZoneId.systemDefault())
        val date = now.toInstant().atZone(zone).toLocalDate()
        return if (fajrToday != null && now.before(fajrToday)) date.minusDays(1) else date
    }

    /** [fajrDay] for the device's stored location and settings. */
    fun fajrDay(ctx: Context, now: Date = Date(), tz: TimeZone = TimeZone.getDefault()): LocalDate =
        fajrDay(now, tz, todayTimes(ctx, now, tz)?.get(PrayerName.FAJR))

    /** Today's prayer times, or null without a stored location. */
    fun todayTimes(ctx: Context, now: Date, tz: TimeZone): Map<PrayerName, Date?>? {
        val (lat, lng) = PrayerConfig.coords(ctx) ?: return null
        return PrayerTimesEngine.timesFor(
            lat, lng, now, PrayerConfig.method(ctx), PrayerConfig.madhab(ctx), tz,
        ).times
    }
}

/** Fires at each daily-widget boundary: re-renders them and arms the next one. */
class DailyWidgetRollReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        DailyWidgets.refreshAll(context)
    }
}
