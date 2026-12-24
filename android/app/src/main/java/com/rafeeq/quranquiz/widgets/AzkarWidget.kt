package com.rafeeq.quranquiz.widgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.widget.RemoteViews
import com.rafeeq.quranquiz.R
import com.rafeeq.quranquiz.prayer.PrayerDeck
import com.rafeeq.quranquiz.prayer.PrayerName
import com.rafeeq.quranquiz.prayer.PrayerWidgetConfig
import java.util.Calendar
import java.util.Date
import java.util.TimeZone

/**
 * Morning / evening azkar: which set is due now, and until when.
 *
 * Morning runs from Fajr to Asr and evening from Asr to the next Fajr, the
 * same anchors the azkar reminders use (AzkarReminderScheduler). Without a
 * location it falls back to clock hours, as the reminders do.
 *
 * Tapping opens that set (`rafeeq://azkar/morning|evening`, the link the
 * azkar reminders already use).
 */
class AzkarWidget : AppWidgetProvider() {

    override fun onUpdate(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
        ids.forEach { render(ctx, mgr, it) }
        DailyWidgets.scheduleRoll(ctx)
    }

    /** The launcher reuses widget ids, so a removed widget's look must go with it. */
    override fun onDeleted(ctx: Context, ids: IntArray) = ids.forEach { PrayerWidgetConfig.clear(ctx, it) }

    override fun onEnabled(ctx: Context) = DailyWidgets.scheduleRoll(ctx)

    override fun onDisabled(ctx: Context) = DailyWidgets.scheduleRoll(ctx)

    enum class Slot { MORNING, EVENING }

    companion object {
        /** Without a location: roughly Fajr and Asr on most of the inhabited earth. */
        internal const val FALLBACK_MORNING_FROM_HOUR = 4
        internal const val FALLBACK_EVENING_FROM_HOUR = 15

        fun refresh(ctx: Context) {
            val mgr = AppWidgetManager.getInstance(ctx) ?: return
            val ids = mgr.getAppWidgetIds(ComponentName(ctx, AzkarWidget::class.java))
            ids.forEach { render(ctx, mgr, it) }
        }

        /** The set due at [now]. Pure, for tests. */
        internal fun slotAt(now: Date, tz: TimeZone, fajrToday: Date?, asrToday: Date?): Slot {
            if (fajrToday != null && asrToday != null) {
                return if (!now.before(fajrToday) && now.before(asrToday)) Slot.MORNING else Slot.EVENING
            }
            val hour = Calendar.getInstance(tz).apply { time = now }.get(Calendar.HOUR_OF_DAY)
            return if (hour in FALLBACK_MORNING_FROM_HOUR until FALLBACK_EVENING_FROM_HOUR) {
                Slot.MORNING
            } else {
                Slot.EVENING
            }
        }

        private fun render(ctx: Context, mgr: AppWidgetManager, widgetId: Int) {
            mgr.updateAppWidget(widgetId, build(ctx, WidgetLook.of(ctx, widgetId, WidgetKind.AZKAR), widgetId))
        }

        /** The widget painted with [look]. A null [widgetId] is a preview, which no tap acts on. */
        internal fun build(ctx: Context, look: WidgetLook, widgetId: Int?): RemoteViews {
            val views = RemoteViews(ctx.packageName, R.layout.widget_azkar)
            look.paintSurface(views, R.id.az_root)
            views.setTextColor(R.id.az_title, look.text)
            views.setTextColor(R.id.az_until, look.subtext)
            look.textSize(views, R.id.az_title, 14)
            look.textSize(views, R.id.az_until, 12)

            val now = Date()
            val tz = TimeZone.getDefault()
            val today = DailyWidgets.todayTimes(ctx, now, tz)
            val fajr = today?.get(PrayerName.FAJR)
            val asr = today?.get(PrayerName.ASR)
            val slot = slotAt(now, tz, fajr, asr)
            val res = ctx.resources

            views.setImageViewResource(
                R.id.az_icon,
                if (slot == Slot.MORNING) R.drawable.widget_ic_sun else R.drawable.widget_ic_moon,
            )
            views.setInt(R.id.az_icon, "setColorFilter", look.accent)
            views.setTextViewText(
                R.id.az_title,
                res.getString(if (slot == Slot.MORNING) R.string.azkar_widget_morning else R.string.azkar_widget_evening),
            )

            // "Until Asr 3:24" / "Until Fajr 5:02". Without times, a plain
            // prompt rather than an invented clock time.
            val until: Date? = when {
                fajr == null || asr == null -> null
                slot == Slot.MORNING -> asr
                now.before(fajr) -> fajr
                else -> DailyWidgets.todayTimes(ctx, Date(now.time + 24 * 60 * 60 * 1000L), tz)
                    ?.get(PrayerName.FAJR)
            }
            val untilText = if (until != null) {
                val clock = PrayerDeck.clockFormat(ctx, tz).format(until)
                res.getString(
                    if (slot == Slot.MORNING) R.string.azkar_widget_until_asr else R.string.azkar_widget_until_fajr,
                    clock,
                )
            } else {
                res.getString(R.string.azkar_widget_tap)
            }
            views.setTextViewText(R.id.az_until, untilText)

            val link = if (slot == Slot.MORNING) "rafeeq://azkar/morning" else "rafeeq://azkar/evening"
            if (widgetId != null) {
                views.setOnClickPendingIntent(R.id.az_root, WidgetLook.openLink(ctx, link, widgetId))
            }
            return views
        }
    }
}
