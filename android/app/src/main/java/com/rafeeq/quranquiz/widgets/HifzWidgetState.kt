package com.rafeeq.quranquiz.widgets

import android.content.Context
import org.json.JSONObject
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/**
 * What the Hifz streak widget knows, and what it makes of it on a given day.
 *
 * The streak lives in the WebView's storage, out of the launcher's reach, so
 * the app pushes a [Snapshot] whenever it starts or goes to the background
 * (widget-bridge.ts). The widget then works the *day* out for itself: a
 * snapshot taken yesterday evening says "done today", and by this morning
 * that has to read "keep it going" without the app being opened.
 *
 * [evaluate] follows the app's own rules (hifz.service.ts and
 * streak-freeze.service.ts):
 * - the streak is alive through yesterday, so one day without a session is
 *   "keep going", not "lost";
 * - a longer gap is bridged by freezes only if there are enough for all of
 *   it, and a bridged day counts toward the streak, as it does in the app;
 * - otherwise the streak is over and the app shows 0, so the widget does too.
 */
internal object HifzWidgetState {

    private const val PREFS = "rafeeq_widgets"
    private const val KEY_SNAPSHOT = "hifz_snapshot"

    data class Snapshot(
        /** The run of days ending at [lastActive]. */
        val streak: Int,
        /** The newest day that counts toward the streak, or null if none ever did. */
        val lastActive: LocalDate?,
        /** Freezes available to bridge missed days. */
        val freezes: Int,
        val hasPlan: Boolean,
        /** The next unfinished session's pages, if the plan has one. */
        val nextFrom: Int?,
        val nextTo: Int?,
        /** The page last open in the Mushaf. */
        val lastPage: Int?,
    )

    enum class Status {
        /** The app has not pushed anything yet (first run after an update). */
        NO_DATA,
        NO_PLAN,
        DONE_TODAY,
        /** The streak is alive and today still needs a session. */
        KEEP_GOING,
        /** No streak to keep: none yet, or it ran out. */
        START,
    }

    data class Shown(val streak: Int, val status: Status)

    fun evaluate(snapshot: Snapshot?, today: LocalDate): Shown {
        if (snapshot == null) return Shown(0, Status.NO_DATA)
        val idle = if (snapshot.hasPlan) Status.START else Status.NO_PLAN
        val last = snapshot.lastActive ?: return Shown(0, idle)
        if (snapshot.streak <= 0) return Shown(0, idle)

        val gap = ChronoUnit.DAYS.between(last, today)
        if (gap <= 0) return Shown(snapshot.streak, Status.DONE_TODAY)
        if (gap == 1L) return Shown(snapshot.streak, Status.KEEP_GOING)

        val missed = (gap - 1).toInt()
        return if (missed <= snapshot.freezes) {
            Shown(snapshot.streak + missed, Status.KEEP_GOING)
        } else {
            Shown(0, idle)
        }
    }

    fun parse(json: String): Snapshot? = runCatching {
        val o = JSONObject(json)
        fun optInt(key: String): Int? =
            if (o.has(key) && !o.isNull(key)) o.getInt(key) else null
        val next = o.optJSONObject("next")
        Snapshot(
            streak = o.optInt("streak", 0),
            lastActive = o.optString("lastActive", "")
                .takeIf { it.isNotBlank() && it != "null" }
                ?.let { LocalDate.parse(it) },
            freezes = o.optInt("freezes", 0),
            hasPlan = o.optBoolean("hasPlan", false),
            nextFrom = next?.optInt("from", 0)?.takeIf { it > 0 },
            nextTo = next?.optInt("to", 0)?.takeIf { it > 0 },
            lastPage = optInt("lastPage")?.takeIf { it in 1..604 },
        )
    }.getOrNull()

    fun load(ctx: Context): Snapshot? =
        prefs(ctx).getString(KEY_SNAPSHOT, null)?.let { parse(it) }

    /** Stores [json] as sent by the app, after checking it parses. */
    fun save(ctx: Context, json: String): Boolean {
        if (parse(json) == null) return false
        prefs(ctx).edit().putString(KEY_SNAPSHOT, json).apply()
        return true
    }

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}
