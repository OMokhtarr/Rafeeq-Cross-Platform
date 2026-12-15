package com.rafeeq.quranquiz.prayer

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.os.Build
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import com.rafeeq.quranquiz.R
import java.text.SimpleDateFormat
import java.time.LocalDate
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * Backs the widget's prayer cards.
 *
 * The widget shows one card at a time in an `AdapterViewFlipper`, stepped by
 * the arrows either side of it. A flipper is still a collection view, so its
 * children come from a bound `RemoteViewsFactory` rather than from views the
 * provider sets directly — which is why this service exists.
 *
 * The widget id rides in on the binding intent so each widget's cards can be
 * styled from its own stored appearance; two widgets on the same home screen
 * are independent.
 *
 * Like [PrayerWidgetProvider] this reads [PrayerTimesEngine] and
 * [PrayerConfig] directly and never a cache written by the app: the launcher
 * has no WebView, and the cards must be right after a reboot and on a day the
 * app was never opened.
 */
class PrayerDeckService : RemoteViewsService() {

    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory =
        PrayerDeckFactory(
            applicationContext,
            intent.getIntExtra(
                AppWidgetManager.EXTRA_APPWIDGET_ID,
                AppWidgetManager.INVALID_APPWIDGET_ID,
            ),
        )
}

/**
 * One card per visible time, in [PrayerWidgetProvider.SLOT_PRIORITY] order.
 *
 * The cards are built once per `onDataSetChanged` — which the provider
 * triggers on every refresh — and held in memory, because `getViewAt` is
 * called by the launcher on a binder thread and must not recompute prayer
 * times per card.
 */
internal class PrayerDeckFactory(
    private val ctx: Context,
    private val widgetId: Int,
) : RemoteViewsService.RemoteViewsFactory {

    private var cards: List<PrayerDeck.Card> = emptyList()

    override fun onCreate() = Unit

    override fun onDataSetChanged() {
        cards = PrayerDeck.build(ctx, Date())
        // The launcher reads the new cards after this returns, so the
        // position is re-sent a moment later rather than now.
        android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(
            { PrayerWidgetProvider.reassertPosition(ctx, widgetId) },
            POSITION_REASSERT_DELAY_MS,
        )
    }

    override fun onDestroy() {
        cards = emptyList()
    }

    override fun getCount(): Int = cards.size

    override fun getViewAt(position: Int): RemoteViews? {
        // The launcher can ask for a position from a dataset it has not yet
        // been told changed. Returning null is the documented way to decline,
        // and is far better than an index crash that makes it drop the widget.
        val card = cards.getOrNull(position) ?: return null

        val views = RemoteViews(ctx.packageName, R.layout.widget_prayer_card)
        views.setTextViewText(R.id.card_name, card.label)
        views.setTextViewText(R.id.card_time, card.clock)

        // The timer is not on the card: it lives on the strip, set by
        // PrayerWidgetProvider from whichever card is showing. A card is just
        // the prayer's name and its time.
        //
        // Per widget, so two widgets can be styled differently. The card sits
        // on the accent block, so its text takes the accent's own contrast
        // colour rather than the strip's.
        val look = PrayerWidgetConfig.appearance(ctx, widgetId)

        // Tint the card's shape drawable rather than replacing it.
        // `setBackgroundColor` was called here unconditionally, which swapped
        // the 18dp-rounded drawable for a flat fill — so every card rendered
        // with square corners, not only a configured one.
        //
        // Below API 31 there is no per-widget drawable tint, so the card
        // keeps the layout's rounded drawable and forgoes the accent. The
        // rounded block is what the card *is*, and the accent is a
        // preference; losing the shape to honour it is the wrong trade.
        //
        // The text colour follows the same branch. The day and night card
        // drawables are near-opposite (#F2E7D5 against #33302A) and this
        // factory cannot tell which variant the launcher inflated, so where
        // the tint did not land it leaves the layouts' own declared colours
        // alone rather than guessing a contrast.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            views.setColorStateList(
                R.id.card_root,
                "setBackgroundTintList",
                ColorStateList.valueOf(look.accentColor),
            )
            val onAccent = PrayerWidgetConfig.contrastOn(look.accentColor)
            views.setTextColor(R.id.card_name, onAccent)
            views.setTextColor(R.id.card_time, onAccent)
        }

        // The card's text is the same size as the strip's around it: the two
        // sit side by side on one row, and a card set smaller reads as a
        // different, lesser element rather than as part of the same widget.
        // The card is made compact by its padding, not by its type.
        //
        // A step above the strip's own text. Each line is then measured
        // against the card's fixed inner width with the real font and brought
        // down only as far as it must — so a long name at a large font setting
        // shrinks instead of being cut, without dragging the time with it.
        val cardSp = look.fontSp + CARD_SP_BOOST
        val res = ctx.resources
        val innerPx = res.getDimension(R.dimen.widget_card_width) -
            2 * res.getDimension(R.dimen.widget_card_padding_h)
        // Each line may take half the inner height, less half the 2dp gap,
        // so a large font setting cannot push the time out of the box.
        val lineHeightPx = (
            res.getDimension(R.dimen.widget_card_height) -
                2 * res.getDimension(R.dimen.widget_card_padding_v) -
                2 * res.displayMetrics.density
            ) / 2
        views.setTextViewTextSize(
            R.id.card_name,
            android.util.TypedValue.COMPLEX_UNIT_SP,
            fitSp(cardSp, card.label, innerPx, lineHeightPx).toFloat(),
        )
        views.setTextViewTextSize(
            R.id.card_time,
            android.util.TypedValue.COMPLEX_UNIT_SP,
            fitSp(cardSp, card.clock, innerPx, lineHeightPx).toFloat(),
        )

        // No runtime resizing: every card is the same fixed width (fitting
        // the longest label at the default size) and its text's natural
        // height. The flipper sizes its slot from the item's own layout, so a
        // size set here was ignored by the slot and the card was cropped, its
        // rounded corners cut flat. One size for every card leaves nothing
        // for the slot to disagree with.

        return views
    }

    /**
     * The largest size, from [maxSp] down, at which [text] fits [widthPx]
     * and one line of it fits [heightPx], in the card's bold face. Measured with the device's own font and font
     * scale, so it holds for Arabic and English alike.
     */
    private fun fitSp(maxSp: Int, text: String, widthPx: Float, heightPx: Float): Int {
        val paint = android.text.TextPaint(android.graphics.Paint.ANTI_ALIAS_FLAG).apply {
            typeface = android.graphics.Typeface.DEFAULT_BOLD
        }
        val metrics = ctx.resources.displayMetrics
        // A small margin for the launcher's font differing from the app's.
        val limit = widthPx * FIT_SAFETY
        for (sp in maxSp downTo PrayerWidgetConfig.MIN_FONT_SP) {
            paint.textSize = android.util.TypedValue.applyDimension(
                android.util.TypedValue.COMPLEX_UNIT_SP,
                sp.toFloat(),
                metrics,
            )
            // The lines have includeFontPadding off, so one is exactly
            // descent − ascent tall.
            val lineHeight = paint.descent() - paint.ascent()
            if (paint.measureText(text) <= limit && lineHeight <= heightPx) return sp
        }
        return PrayerWidgetConfig.MIN_FONT_SP
    }

    override fun getLoadingView(): RemoteViews? = null

    override fun getViewTypeCount(): Int = 1

    override fun getItemId(position: Int): Long = position.toLong()

    override fun hasStableIds(): Boolean = true

    private companion object {
        /** How far above the strip's text size the card's text is set. */
        const val CARD_SP_BOOST = 3

        /** Share of the card's inner width text may fill, for font drift. */
        const val FIT_SAFETY = 0.94f

        /** Long enough for the launcher to have taken the new cards. */
        const val POSITION_REASSERT_DELAY_MS = 750L
    }
}

/**
 * The deck's contents, as plain data computed from plain arguments.
 *
 * Split out of the factory so the part worth testing — which times become
 * cards, in what order, and how long each counts down for — is reachable
 * without a bound service or a launcher.
 */
internal object PrayerDeck {

    /** One card: everything [PrayerDeckFactory] needs to fill a layout, and
     *  nothing Android-specific. */
    data class Card(
        /** The prayer, or null for the Sunnah-fast card ([fastingCard]), which has no time to count down to. */
        val name: PrayerName?,
        val label: String,
        val clock: String,
        val millisUntil: Long,
        /** True between the adhan and the iqama, when the timer counts down
         *  to the iqama and is shown with a minus sign so it cannot be read
         *  as the countdown to a prayer's time. */
        val toIqama: Boolean,
    )

    /**
     * The gap between a prayer's adhan and its iqama: 25 minutes for Fajr,
     * 10 for Maghrib, 20 for the rest (Jumu'ah included).
     *
     * Zero for the supplementary times — sunrise, Duha and the night times
     * have no iqama, so their card rolls on as soon as the time arrives.
     */
    fun elapsedWindowMillis(name: PrayerName): Long = when (name) {
        PrayerName.MAGHRIB -> 10L * 60_000L
        PrayerName.FAJR -> 25L * 60_000L
        PrayerName.DHUHR, PrayerName.ASR, PrayerName.ISHA -> 20L * 60_000L
        else -> 0L
    }

    /**
     * The next moment any card changes state, strictly after [now].
     *
     * A card changes at two instants per time: when the time itself arrives
     * (the countdown ends and the card starts counting up) and when its
     * elapsed window closes (the card rolls on to tomorrow's entry, and the
     * deck's default card moves to the next prayer). Between those instants
     * the system ticks the Chronometer on its own, so these are the only
     * moments the widget needs re-rendering.
     *
     * Without a refresh at these instants the Chronometer counts straight
     * through zero into negative numbers, which is what a widget did at
     * Maghrib with reminders switched off: the only per-prayer alarm was the
     * reminder, and that one is skipped entirely when reminders are off.
     *
     * Pure over its arguments, like [timerFor], so it is testable on the JVM.
     */
    fun nextBoundary(now: Date, today: DayTimes, tomorrow: DayTimes): Date? =
        listOf(today, tomorrow)
            .flatMap { day ->
                day.times.flatMap { (name, at) ->
                    if (at == null) emptyList()
                    else listOf(at.time, at.time + elapsedWindowMillis(name))
                }
            }
            .filter { it > now.time }
            .minOrNull()
            ?.let { Date(it) }

    /**
     * What a card's timer should show: time remaining until the prayer, or,
     * between the adhan and the iqama, time remaining until the iqama.
     *
     * [millis] is always positive and [toIqama] says which target it counts
     * to, because `Chronometer` cannot render a negative and would otherwise
     * climb from a meaningless number.
     */
    data class Timer(val millis: Long, val toIqama: Boolean)

    /**
     * The timer for [name] given today's and tomorrow's times.
     *
     * Three cases, in order: between the adhan and the iqama, count down to
     * the iqama; still ahead today, count down to it; otherwise count down
     * to tomorrow's occurrence. The elapsed case is checked first because a
     * prayer that has just passed is still the one the user cares about.
     *
     * Returns null when neither day has a time for the name (the midnight-sun
     * window), so the caller can drop the card rather than invent a target.
     */
    fun timerFor(name: PrayerName, now: Date, today: DayTimes, tomorrow: DayTimes): Timer? {
        val todayAt = today.times[name]
        if (todayAt != null) {
            val since = now.time - todayAt.time
            val window = elapsedWindowMillis(name)
            if (since in 0 until window) {
                return Timer(window - since, toIqama = true)
            }
            if (todayAt.after(now)) return Timer(todayAt.time - now.time, toIqama = false)
        }
        val tomorrowAt = tomorrow.times[name] ?: return null
        return Timer(tomorrowAt.time - now.time, toIqama = false)
    }

    /**
     * Which card the deck should open on.
     *
     * A prayer awaiting its iqama wins: it has just been called, so it is the
     * one the user is thinking about. Otherwise the soonest of the user's
     * chosen times — not only the five prayers, so after Isha a visible Last
     * third comes before tomorrow's Fajr.
     */
    /**
     * The Sunnah fast worth knowing about at [now], for the card after the
     * prayers: today's until today's Maghrib (the fast is still on), then
     * tomorrow's (time to plan suhoor). Null when neither day is one.
     *
     * The same days the fasting reminders announce ([FastingCalendar.reminderFor]):
     * Ramadan is left out, since it needs no reminding.
     *
     * Returned with "today" true or false. Pure, for tests.
     */
    fun fastingOccasion(today: LocalDate, now: Date, maghribToday: Date?): Pair<FastingOccasion, Boolean>? {
        val beforeMaghrib = maghribToday == null || now.before(maghribToday)
        if (beforeMaghrib) FastingCalendar.reminderFor(today)?.let { return it to true }
        return FastingCalendar.reminderFor(today.plusDays(1))?.let { it to false }
    }

    /**
     * The Sunnah-fast card, last in the deck. Its millisUntil is the largest
     * there is, so [initialIndex] never opens the deck on it: the strip opens
     * on the next prayer, and the fast is one swipe away.
     */
    private fun fastingCard(ctx: Context, occasion: FastingOccasion, today: Boolean): Card {
        val label = when (occasion) {
            FastingOccasion.MONDAY -> R.string.fast_card_monday
            FastingOccasion.THURSDAY -> R.string.fast_card_thursday
            FastingOccasion.WHITE_DAYS -> R.string.fast_card_white_days
            FastingOccasion.ARAFAH -> R.string.fast_card_arafah
            FastingOccasion.ASHURA -> R.string.fast_card_ashura
            FastingOccasion.TASUA -> R.string.fast_card_tasua
            FastingOccasion.SHAWWAL, FastingOccasion.RAMADAN -> R.string.fast_card_shawwal
        }
        return Card(
            name = null,
            label = ctx.getString(label),
            clock = ctx.getString(if (today) R.string.fast_card_today else R.string.fast_card_tomorrow),
            millisUntil = Long.MAX_VALUE,
            toIqama = false,
        )
    }

    fun initialIndex(cards: List<Card>): Int {
        val iqama = cards.indexOfFirst { it.toIqama }
        if (iqama >= 0) return iqama
        return cards.indices.minByOrNull { cards[it].millisUntil } ?: 0
    }

    /**
     * Builds the deck for [now] from stored config. Returns an empty list when
     * no location is stored — the provider shows its prompt in that case and
     * the deck is hidden, so there is nothing to build.
     */
    /**
     * The clock format the widget renders times in, honouring the user's
     * 12/24-hour choice.
     *
     * The 12-hour form carries no am/pm marker. The card sits between the
     * arrows on a 4x1 strip, and the marker widened it enough to push the
     * date line beside it into an ellipsis. A prayer's name already says
     * which half of the day it falls in, so the marker told the reader
     * nothing the card did not.
     */
    fun clockFormat(ctx: Context, tz: TimeZone): SimpleDateFormat =
        SimpleDateFormat(clockPattern(PrayerConfig.use24Hour(ctx)), PrayerConfig.widgetLocale())
            .apply { timeZone = tz }

    /** Split from [clockFormat] so the pattern itself is reachable from a
     *  JVM test — the format object needs a Context, the choice does not. */
    fun clockPattern(use24Hour: Boolean): String =
        if (use24Hour) "HH:mm" else "h:mm"

    /** The times that happen after midnight but belong to the previous
     *  date's night. */
    private val NIGHT_TIMES = setOf(PrayerName.MIDNIGHT, PrayerName.LAST_THIRD)

    /**
     * Today's and tomorrow's times as the deck reads them: each entry is the
     * occurrence that falls on that calendar day.
     *
     * adhan's SunnahTimes for a date describes the night *after* it, so the
     * engine's MIDNIGHT and LAST_THIRD for today fall early tomorrow morning.
     * Left as they are, at 1am the last third still ahead tonight was skipped
     * and the timer counted down to the one a day later. Taking the night
     * times from the day before puts each on the date it actually lands on.
     */
    fun alignNight(yesterday: DayTimes, today: DayTimes, tomorrow: DayTimes): Pair<DayTimes, DayTimes> {
        fun shift(day: DayTimes, from: DayTimes) =
            DayTimes(day.times + NIGHT_TIMES.associateWith { from.times[it] })
        return shift(today, yesterday) to shift(tomorrow, today)
    }

    /** [alignNight] over the engine's times around [now]. */
    fun dayPair(
        lat: Double,
        lng: Double,
        now: Date,
        method: String,
        madhab: String,
        tz: TimeZone,
    ): Pair<DayTimes, DayTimes> {
        fun on(offset: Int): DayTimes {
            val cal = Calendar.getInstance(tz)
            cal.time = now
            cal.add(Calendar.DAY_OF_YEAR, offset)
            return PrayerTimesEngine.timesFor(lat, lng, cal.time, method, madhab, tz)
        }
        return alignNight(on(-1), on(0), on(1))
    }

    fun build(ctx: Context, now: Date): List<Card> {
        val coords = PrayerConfig.coords(ctx) ?: return emptyList()
        val (lat, lng) = coords
        val method = PrayerConfig.method(ctx)
        val madhab = PrayerConfig.madhab(ctx)
        val tz = TimeZone.getDefault()

        val (today, tomorrow) = dayPair(lat, lng, now, method, madhab, tz)

        val timeFmt = clockFormat(ctx, tz)
        val visible = PrayerConfig.visibleTimes(ctx)
        val withTime = PrayerName.values()
            .filter { today.times[it] != null || tomorrow.times[it] != null }
            .toSet()

        // Ordered, but not truncated: a deck has a card per visible time, so
        // unlike the old fixed-slot layout nothing has to be cut. The ordering
        // still matters — it is the order the user swipes through.
        val prayers = PrayerWidgetProvider.selectForDisplay(visible, withTime).mapNotNull { name ->
            val timer = timerFor(name, now, today, tomorrow) ?: return@mapNotNull null
            // Today's clock time while it is still ahead OR inside its elapsed
            // window — in both cases the card is about today's entry, not
            // tomorrow's. Only once the window has closed does it roll over.
            val at = today.times[name]?.takeIf {
                it.after(now) || now.time - it.time < elapsedWindowMillis(name)
            } ?: tomorrow.times[name] ?: return@mapNotNull null
            Card(
                name = name,
                label = PrayerWidgetProvider.nameLabel(ctx, name, at, tz),
                clock = timeFmt.format(at),
                millisUntil = timer.millis,
                toIqama = timer.toIqama,
            )
        }

        // A Sunnah fast today or tomorrow gets a card after the prayers. Only
        // alongside them: a deck with no prayer cards stays empty.
        if (prayers.isEmpty()) return prayers
        val zone = runCatching { tz.toZoneId() }.getOrDefault(java.time.ZoneId.systemDefault())
        val day = now.toInstant().atZone(zone).toLocalDate()
        val fast = fastingOccasion(day, now, today.times[PrayerName.MAGHRIB]) ?: return prayers
        return prayers + fastingCard(ctx, fast.first, fast.second)
    }
}
