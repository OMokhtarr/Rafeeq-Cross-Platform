package com.rafeeq.quranquiz.widgets

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import com.rafeeq.quranquiz.R
import com.rafeeq.quranquiz.prayer.PrayerName
import com.rafeeq.quranquiz.prayer.PrayerWidgetConfig
import com.rafeeq.quranquiz.prayer.PrayerWidgetProvider
import java.util.Date
import java.util.TimeZone

/**
 * Worship tracker: today's five prayers, ticked from the home screen.
 *
 * Each prayer is a cell that sends a broadcast to [TrackerTickReceiver]; the
 * tick is queued in [TrackerWidgetState] and shown at once, and the app writes it into the
 * tracker the next time it opens. A broadcast per cell rather than Android
 * 12's checkbox views, so it works on every version the app supports.
 *
 * Follows the tracker page's rules (trackerLogic.ts):
 * - the day is the Fajr day ([DailyWidgets.fajrDay]);
 * - a prayer cannot be ticked before its time, except between midnight and
 *   Fajr, when every prayer of the day being tracked has passed;
 * - a missing time (no location, the midnight-sun window) never locks.
 *
 * A locked cell opens the tracker instead of doing nothing, so a tap is
 * never wasted.
 */
class TrackerWidget : AppWidgetProvider() {

    override fun onUpdate(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
        ids.forEach { render(ctx, mgr, it) }
        DailyWidgets.scheduleRoll(ctx)
    }

    /** The launcher reuses widget ids, so a removed widget's look must go with it. */
    override fun onDeleted(ctx: Context, ids: IntArray) = ids.forEach { PrayerWidgetConfig.clear(ctx, it) }

    override fun onEnabled(ctx: Context) = DailyWidgets.scheduleRoll(ctx)

    override fun onDisabled(ctx: Context) = DailyWidgets.scheduleRoll(ctx)

    /** The views making up one prayer's cell. */
    private data class Cell(val root: Int, val mark: Int, val label: Int)

    companion object {
        internal const val EXTRA_DAY = "day"
        internal const val EXTRA_ITEM = "item"

        /** The tracker page's done fill (--wt-green-done, WorshipTracker.css). */
        private const val DONE_FILL = 0xFF103D21.toInt()

        /** The tracker page's gold on that fill (--wt-gold-on-green). */
        private const val GOLD_ON_GREEN = 0xFFD4B48C.toInt()

        /** Request codes: one per widget and prayer, clear of other widgets' codes. */
        private const val CODE_BASE = 2_000_000

        private val CELLS = listOf(
            Cell(R.id.tw_cell_0, R.id.tw_mark_0, R.id.tw_label_0),
            Cell(R.id.tw_cell_1, R.id.tw_mark_1, R.id.tw_label_1),
            Cell(R.id.tw_cell_2, R.id.tw_mark_2, R.id.tw_label_2),
            Cell(R.id.tw_cell_3, R.id.tw_mark_3, R.id.tw_label_3),
            Cell(R.id.tw_cell_4, R.id.tw_mark_4, R.id.tw_label_4),
        )

        private val PRAYER_NAMES = mapOf(
            "fajr" to PrayerName.FAJR,
            "dhuhr" to PrayerName.DHUHR,
            "asr" to PrayerName.ASR,
            "maghrib" to PrayerName.MAGHRIB,
            "isha" to PrayerName.ISHA,
        )

        fun refresh(ctx: Context) {
            val mgr = AppWidgetManager.getInstance(ctx) ?: return
            val ids = mgr.getAppWidgetIds(ComponentName(ctx, TrackerWidget::class.java))
            ids.forEach { render(ctx, mgr, it) }
        }

        /**
         * Flips [item] on [day] and redraws every tracker widget.
         *
         * [day] comes from the cell that was tapped, not from the clock now:
         * a widget left showing last night's Isha past Fajr must tick the day
         * it shows, and the refresh at Fajr moves it on.
         */
        internal fun tick(ctx: Context, day: String, item: String) {
            val done = TrackerWidgetState.doneOn(
                day,
                TrackerWidgetState.loadSnapshot(ctx),
                TrackerWidgetState.loadChanges(ctx),
            )
            TrackerWidgetState.addChange(ctx, TrackerWidgetState.Change(day, item, item !in done))
            refresh(ctx)
        }

        /**
         * Whether [item] can be ticked at [now]. Mirrors isUnlocked in
         * trackerLogic.ts. Pure, for tests.
         *
         * [previousDay] is true between midnight and Fajr, when the day being
         * tracked is yesterday and all of its prayers have passed.
         */
        internal fun isOpen(at: Date?, now: Date, previousDay: Boolean): Boolean =
            previousDay || at == null || !now.before(at)

        private fun render(ctx: Context, mgr: AppWidgetManager, widgetId: Int) {
            mgr.updateAppWidget(widgetId, build(ctx, WidgetLook.of(ctx, widgetId, WidgetKind.TRACKER), widgetId))
        }

        /** The widget painted with [look]. A null [widgetId] is a preview, which no tap acts on. */
        internal fun build(ctx: Context, look: WidgetLook, widgetId: Int?): RemoteViews {
            val views = RemoteViews(ctx.packageName, R.layout.widget_tracker)
            look.paintSurface(views, R.id.tw_root)

            val now = Date()
            val tz = TimeZone.getDefault()
            val times = DailyWidgets.todayTimes(ctx, now, tz)
            val fajrDay = DailyWidgets.fajrDay(now, tz, times?.get(PrayerName.FAJR))
            val day = fajrDay.toString()
            val previousDay = fajrDay != java.time.LocalDate.now(
                runCatching { tz.toZoneId() }.getOrDefault(java.time.ZoneId.systemDefault()),
            )
            val done = TrackerWidgetState.doneOn(
                day,
                TrackerWidgetState.loadSnapshot(ctx),
                TrackerWidgetState.loadChanges(ctx),
            )

            TrackerWidgetState.PRAYERS.forEachIndexed { index, item ->
                val cell = CELLS[index]
                val name = PRAYER_NAMES.getValue(item)
                val at = times?.get(name)
                // Jumu'ah on a Friday, as the prayer widgets name it.
                views.setTextViewText(cell.label, PrayerWidgetProvider.nameLabel(ctx, name, at ?: now, tz))
                look.textSize(views, cell.label, 11)

                val isDone = item in done
                val open = isOpen(at, now, previousDay)
                when {
                    isDone -> {
                        views.setImageViewResource(cell.mark, R.drawable.widget_ic_circle_done)
                        views.setInt(cell.mark, "setColorFilter", GOLD_ON_GREEN)
                        views.setInt(cell.mark, "setImageAlpha", 255)
                        views.setTextColor(cell.label, GOLD_ON_GREEN)
                        look.tintPill(views, cell.root, DONE_FILL)
                    }
                    else -> {
                        views.setImageViewResource(cell.mark, R.drawable.widget_ic_circle_open)
                        views.setInt(cell.mark, "setColorFilter", if (open) look.accent else look.mutedIcon)
                        // Faded while the prayer's time has not come.
                        views.setInt(cell.mark, "setImageAlpha", if (open) 255 else 90)
                        views.setTextColor(cell.label, if (open) look.text else look.subtext)
                        look.tintPill(views, cell.root, 0x00000000)
                    }
                }

                if (widgetId == null) return@forEachIndexed
                val requestCode = CODE_BASE + widgetId * 10 + index
                val click = if (open || isDone) {
                    PendingIntent.getBroadcast(
                        ctx,
                        requestCode,
                        Intent(ctx, TrackerTickReceiver::class.java).apply {
                            putExtra(EXTRA_DAY, day)
                            putExtra(EXTRA_ITEM, item)
                        },
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                    )
                } else {
                    WidgetLook.openLink(ctx, "rafeeq://tracker", requestCode)
                }
                views.setOnClickPendingIntent(cell.root, click)
            }

            return views
        }
    }
}

/**
 * Receives a tap on a prayer's cell.
 *
 * Separate from [TrackerWidget] because a widget provider has to be exported,
 * and an exported receiver would let any app on the phone write to the
 * user's tracker. This one is not exported: only the cells' PendingIntents,
 * which run as this app, can reach it, with the app open or closed.
 */
class TrackerTickReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val day = intent.getStringExtra(TrackerWidget.EXTRA_DAY) ?: return
        val item = intent.getStringExtra(TrackerWidget.EXTRA_ITEM) ?: return
        if (item in TrackerWidgetState.PRAYERS) TrackerWidget.tick(context, day, item)
    }
}
