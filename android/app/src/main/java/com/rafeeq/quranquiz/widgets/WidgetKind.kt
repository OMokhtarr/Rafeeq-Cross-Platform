package com.rafeeq.quranquiz.widgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.widget.RemoteViews
import com.rafeeq.quranquiz.prayer.PrayerTimetableVerticalWidget
import com.rafeeq.quranquiz.prayer.PrayerTimetableWideWidget
import com.rafeeq.quranquiz.prayer.PrayerTimetableWidgetProvider
import com.rafeeq.quranquiz.prayer.PrayerWidgetConfig
import com.rafeeq.quranquiz.prayer.PrayerWidgetConfig.FontRange
import com.rafeeq.quranquiz.prayer.PrayerWidgetProvider

/**
 * Every home-screen widget the app has, and what its settings screen
 * (PrayerWidgetConfigActivity) needs to know about it.
 *
 * [key] is the name the web layer uses (WidgetKind in prayer-times.service.ts).
 */
internal enum class WidgetKind(
    val key: String,
    val provider: Class<out AppWidgetProvider>,
    val fonts: FontRange,
    /** Shows a time of day, so its settings offer the 12/24-hour choice. */
    val showsClock: Boolean,
    /** The preview's size in dp, about the widget's default one. Width 0 fills the screen. */
    val previewWidth: Int,
    val previewHeight: Int,
) {
    PRAYER("prayer", PrayerWidgetProvider::class.java, PrayerWidgetConfig.PRAYER_FONTS, true, 0, 0),
    PRAYER_LIST("prayerList", PrayerTimetableVerticalWidget::class.java, PrayerWidgetConfig.PRAYER_FONTS, true, 240, 240),
    PRAYER_WIDE("prayerWide", PrayerTimetableWideWidget::class.java, PrayerWidgetConfig.PRAYER_FONTS, true, 0, 130),
    VERSE("verse", VerseOfDayWidget::class.java, FontRange(16, 32, 24, step = 4), false, 0, 150),
    HIFZ("hifz", HifzStreakWidget::class.java, FontRange(10, 16, 12), false, 180, 170),
    AZKAR("azkar", AzkarWidget::class.java, FontRange(10, 18, 14), true, 200, 70),
    TRACKER("tracker", TrackerWidget::class.java, FontRange(9, 15, 11), false, 0, 76);

    /** A daily widget's accent can follow the theme; the prayer widgets' is always a set colour. */
    val autoAccent: Boolean get() = this != PRAYER && this != PRAYER_LIST && this != PRAYER_WIDE

    /**
     * The widget itself, painted with [look] and with no taps attached. Null
     * for the prayer strip, whose card deck cannot run outside a launcher.
     */
    fun preview(ctx: Context, look: PrayerWidgetConfig.Appearance): RemoteViews? = when (this) {
        PRAYER -> null
        PRAYER_LIST -> PrayerTimetableVerticalWidget().build(ctx, look)
        PRAYER_WIDE -> PrayerTimetableWideWidget().build(ctx, look)
        VERSE -> VerseOfDayWidget.build(ctx, WidgetLook.of(ctx, look, this), null)
        HIFZ -> HifzStreakWidget.build(ctx, WidgetLook.of(ctx, look, this), null)
        AZKAR -> AzkarWidget.build(ctx, WidgetLook.of(ctx, look, this), null)
        TRACKER -> TrackerWidget.build(ctx, WidgetLook.of(ctx, look, this), null)
    }

    /** Redraws after [widgetId]'s look was saved. */
    fun redraw(ctx: Context, widgetId: Int) = when (this) {
        PRAYER -> PrayerWidgetProvider.refreshOne(ctx, widgetId)
        PRAYER_LIST, PRAYER_WIDE -> PrayerTimetableWidgetProvider.refresh(ctx)
        VERSE -> VerseOfDayWidget.refresh(ctx)
        HIFZ -> HifzStreakWidget.refresh(ctx)
        AZKAR -> AzkarWidget.refresh(ctx)
        TRACKER -> TrackerWidget.refresh(ctx)
    }

    companion object {
        /** The widget the web layer calls [key]; the prayer strip when it names none. */
        fun ofKey(key: String?): WidgetKind = values().firstOrNull { it.key == key } ?: PRAYER

        /** What the placed widget [widgetId] is, or null if it is not one of ours. */
        fun ofPlaced(ctx: Context, widgetId: Int): WidgetKind? {
            val name = AppWidgetManager.getInstance(ctx)?.getAppWidgetInfo(widgetId)?.provider?.className
            return values().firstOrNull { it.provider.name == name }
        }
    }
}
