package com.rafeeq.quranquiz.widgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.view.View
import android.widget.RemoteViews
import com.rafeeq.quranquiz.R
import com.rafeeq.quranquiz.prayer.PrayerConfig
import com.rafeeq.quranquiz.prayer.PrayerWidgetConfig
import java.time.LocalDate
import java.time.ZoneId

/**
 * Hifz streak: the streak count, whether today's session is done, the next
 * session's pages, and a button back to the page last open in the Mushaf.
 *
 * The data is pushed by the app ([HifzWidgetState]); the day is worked out
 * here, so the widget moves from "done today" to "keep it going" at midnight
 * with the app closed. The streak's day is the calendar day, as in the app
 * (localDateStr), not the Fajr day the tracker uses.
 */
class HifzStreakWidget : AppWidgetProvider() {

    override fun onUpdate(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
        ids.forEach { render(ctx, mgr, it) }
        DailyWidgets.scheduleRoll(ctx)
    }

    /** The launcher reuses widget ids, so a removed widget's look must go with it. */
    override fun onDeleted(ctx: Context, ids: IntArray) = ids.forEach { PrayerWidgetConfig.clear(ctx, it) }

    override fun onEnabled(ctx: Context) = DailyWidgets.scheduleRoll(ctx)

    override fun onDisabled(ctx: Context) = DailyWidgets.scheduleRoll(ctx)

    companion object {
        /** Second request code per widget, for the "continue" pill. */
        private const val CONTINUE_CODE_OFFSET = 1_000_000

        fun refresh(ctx: Context) {
            val mgr = AppWidgetManager.getInstance(ctx) ?: return
            val ids = mgr.getAppWidgetIds(ComponentName(ctx, HifzStreakWidget::class.java))
            ids.forEach { render(ctx, mgr, it) }
        }

        private fun render(ctx: Context, mgr: AppWidgetManager, widgetId: Int) {
            mgr.updateAppWidget(widgetId, build(ctx, WidgetLook.of(ctx, widgetId, WidgetKind.HIFZ), widgetId))
        }

        /** The widget painted with [look]. A null [widgetId] is a preview, which no tap acts on. */
        internal fun build(ctx: Context, look: WidgetLook, widgetId: Int?): RemoteViews {
            val views = RemoteViews(ctx.packageName, R.layout.widget_hifz_streak)
            // Strings in the device's language, as the prayer widgets use.
            val res = ctx.resources
            val arabic = PrayerConfig.widgetLocale().language == "ar"

            look.paintSurface(views, R.id.hz_root)
            views.setTextColor(R.id.hz_title, look.accent)
            views.setTextColor(R.id.hz_count, look.accent)
            views.setTextColor(R.id.hz_days, look.subtext)
            views.setTextColor(R.id.hz_status, look.text)
            views.setTextColor(R.id.hz_next, look.subtext)
            views.setTextColor(R.id.hz_continue, look.accent)
            views.setInt(R.id.hz_icon, "setColorFilter", look.accent)
            look.tintPill(views, R.id.hz_continue, look.accentFaint)
            // The layout's own sizes.
            look.textSize(views, R.id.hz_title, 12)
            look.textSize(views, R.id.hz_count, 28)
            look.textSize(views, R.id.hz_days, 12)
            look.textSize(views, R.id.hz_status, 12)
            look.textSize(views, R.id.hz_next, 11)
            look.textSize(views, R.id.hz_continue, 12)

            val snapshot = HifzWidgetState.load(ctx)
            val today = LocalDate.now(ZoneId.systemDefault())
            val shown = HifzWidgetState.evaluate(snapshot, today)

            val count = if (arabic) VerseOfDayWidget.arabicIndic("${shown.streak}") else "${shown.streak}"
            views.setTextViewText(R.id.hz_count, count)

            val (statusText, statusIcon) = when (shown.status) {
                HifzWidgetState.Status.NO_DATA -> res.getString(R.string.hifz_widget_no_data) to null
                HifzWidgetState.Status.NO_PLAN -> res.getString(R.string.hifz_widget_no_plan) to null
                HifzWidgetState.Status.DONE_TODAY ->
                    res.getString(R.string.hifz_widget_done_today) to R.drawable.widget_ic_check
                HifzWidgetState.Status.KEEP_GOING -> res.getString(R.string.hifz_widget_keep_going) to null
                HifzWidgetState.Status.START -> res.getString(R.string.hifz_widget_start) to null
            }
            views.setTextViewText(R.id.hz_status, statusText)
            if (statusIcon != null) {
                views.setImageViewResource(R.id.hz_status_icon, statusIcon)
                views.setInt(R.id.hz_status_icon, "setColorFilter", look.accent)
                views.setViewVisibility(R.id.hz_status_icon, View.VISIBLE)
            } else {
                views.setViewVisibility(R.id.hz_status_icon, View.GONE)
            }

            // The next session, unless today's is already done: then it is
            // tomorrow's business and the line would only add noise.
            val from = snapshot?.nextFrom
            val to = snapshot?.nextTo
            if (from != null && shown.status != HifzWidgetState.Status.DONE_TODAY) {
                views.setTextViewText(R.id.hz_next, nextLabel(res, from, to ?: from, arabic))
                views.setViewVisibility(R.id.hz_next, View.VISIBLE)
            } else {
                views.setViewVisibility(R.id.hz_next, View.GONE)
            }

            val lastPage = snapshot?.lastPage
            if (lastPage != null) {
                val page = if (arabic) VerseOfDayWidget.arabicIndic("$lastPage") else "$lastPage"
                views.setTextViewText(R.id.hz_continue, res.getString(R.string.hifz_widget_continue, page))
            } else {
                views.setTextViewText(R.id.hz_continue, res.getString(R.string.hifz_widget_open_mushaf))
            }

            if (widgetId == null) return views
            views.setOnClickPendingIntent(
                R.id.hz_root,
                WidgetLook.openLink(ctx, "rafeeq://hifz", widgetId),
            )
            views.setOnClickPendingIntent(
                R.id.hz_continue,
                WidgetLook.openLink(
                    ctx,
                    if (lastPage != null) "rafeeq://page/$lastPage" else "rafeeq://page",
                    widgetId + CONTINUE_CODE_OFFSET,
                ),
            )
            return views
        }

        private fun nextLabel(res: android.content.res.Resources, from: Int, to: Int, arabic: Boolean): String {
            val digits = { n: Int -> if (arabic) VerseOfDayWidget.arabicIndic("$n") else "$n" }
            return if (to > from) {
                res.getString(R.string.hifz_widget_next_pages, digits(from), digits(to))
            } else {
                res.getString(R.string.hifz_widget_next_page, digits(from))
            }
        }
    }
}
