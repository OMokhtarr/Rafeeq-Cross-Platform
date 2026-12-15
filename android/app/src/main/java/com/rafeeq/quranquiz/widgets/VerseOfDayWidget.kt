package com.rafeeq.quranquiz.widgets

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.util.Log
import android.widget.RemoteViews
import com.rafeeq.quranquiz.R
import com.rafeeq.quranquiz.auto.RafeeqContentDefaults
import com.rafeeq.quranquiz.prayer.PrayerConfig
import org.json.JSONObject
import java.time.LocalDate

/**
 * "Verse of the day": one verse from a hand-picked list, changing at Fajr.
 *
 * The verses come from assets/daily_verses.json, generated from
 * src/data/dailyVerses.ts by scripts/generate-daily-verses.mjs (Tanzil's
 * text, the same as the Feelings page). Read natively, never from the app,
 * so the widget works on a phone where Rafeeq was never opened.
 *
 * The day is the "Fajr day" ([DailyWidgets.fajrDay]), and the verse is
 * `verses[epochDay % size]`: the same verse all day on every widget, and no
 * stored state to go stale.
 *
 * Tapping opens the verse in the Mushaf (`rafeeq://verse/<surah>:<ayah>`,
 * routed by App.tsx), which works out the page for the reader's mushaf.
 */
class VerseOfDayWidget : AppWidgetProvider() {

    override fun onUpdate(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
        ids.forEach { render(ctx, mgr, it) }
        DailyWidgets.scheduleRoll(ctx)
    }

    override fun onEnabled(ctx: Context) = DailyWidgets.scheduleRoll(ctx)

    override fun onDisabled(ctx: Context) = DailyWidgets.scheduleRoll(ctx)

    /** One entry of the asset. [text] already carries each ayah's number. */
    data class Verse(val surah: Int, val from: Int, val to: Int, val text: String)

    companion object {
        private const val TAG = "RafeeqVerseWidget"
        private const val ASSET = "daily_verses.json"

        @Volatile
        private var cache: List<Verse>? = null

        fun refresh(ctx: Context) {
            val mgr = AppWidgetManager.getInstance(ctx) ?: return
            val ids = mgr.getAppWidgetIds(ComponentName(ctx, VerseOfDayWidget::class.java))
            ids.forEach { render(ctx, mgr, it) }
        }

        private fun render(ctx: Context, mgr: AppWidgetManager, widgetId: Int) {
            val views = RemoteViews(ctx.packageName, R.layout.widget_verse_of_day)
            val look = WidgetLook.of(ctx)
            look.paintSurface(views, R.id.vd_root)
            views.setInt(R.id.vd_icon, "setColorFilter", look.gold)
            views.setTextColor(R.id.vd_title, look.gold)
            views.setTextColor(R.id.vd_ref, look.subtext)
            views.setTextColor(R.id.vd_text, look.text)

            val verse = pick(verses(ctx), DailyWidgets.fajrDay(ctx))
            if (verse == null) {
                // Only if the asset is missing or broken: keep the sample text
                // rather than a blank card, and open the Mushaf on a tap.
                views.setOnClickPendingIntent(
                    R.id.vd_root,
                    WidgetLook.openLink(ctx, "rafeeq://page", widgetId),
                )
                mgr.updateAppWidget(widgetId, views)
                return
            }

            val arabic = PrayerConfig.widgetLocale().language == "ar"
            views.setTextViewText(R.id.vd_text, verse.text)
            views.setTextViewText(R.id.vd_ref, referenceLabel(verse, arabic))
            views.setOnClickPendingIntent(
                R.id.vd_root,
                WidgetLook.openLink(ctx, "rafeeq://verse/${verse.surah}:${verse.from}", widgetId),
            )
            mgr.updateAppWidget(widgetId, views)
        }

        /** The verse shown on [day]. Null only for an empty list. Pure, for tests. */
        internal fun pick(verses: List<Verse>, day: LocalDate): Verse? {
            if (verses.isEmpty()) return null
            return verses[Math.floorMod(day.toEpochDay(), verses.size.toLong()).toInt()]
        }

        /**
         * "البقرة · ١٥٥–١٥٧" in Arabic, "Al-Baqarah 2:155–157" otherwise: the
         * Arabic line names the surah alone, as a printed reference does, and
         * the English one adds its number for readers who know it by that.
         */
        internal fun referenceLabel(verse: Verse, arabic: Boolean): String {
            val surah = RafeeqContentDefaults.SURAHS.getOrNull(verse.surah - 1)
            val ayat = if (verse.to > verse.from) "${verse.from}–${verse.to}" else "${verse.from}"
            return if (arabic) {
                "${surah?.arabicName ?: verse.surah} · ${arabicIndic(ayat)}"
            } else {
                "${surah?.name ?: "Surah"} ${verse.surah}:$ayat"
            }
        }

        internal fun arabicIndic(s: String): String =
            s.map { c -> if (c in '0'..'9') '٠' + (c - '0') else c }.joinToString("")

        /** The parsed asset, read once per process. Empty if it cannot be read. */
        private fun verses(ctx: Context): List<Verse> {
            cache?.let { return it }
            val parsed = runCatching {
                val json = ctx.assets.open(ASSET).bufferedReader(Charsets.UTF_8).use { it.readText() }
                parse(json)
            }.onFailure { Log.e(TAG, "cannot read $ASSET", it) }.getOrDefault(emptyList())
            if (parsed.isNotEmpty()) cache = parsed
            return parsed
        }

        internal fun parse(json: String): List<Verse> {
            val array = JSONObject(json).getJSONArray("verses")
            return (0 until array.length()).map { i ->
                val v = array.getJSONObject(i)
                Verse(v.getInt("surah"), v.getInt("from"), v.getInt("to"), v.getString("text"))
            }
        }
    }
}
