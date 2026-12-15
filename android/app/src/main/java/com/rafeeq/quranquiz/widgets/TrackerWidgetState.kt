package com.rafeeq.quranquiz.widgets

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * What the worship-tracker widget shows, and the ticks made on it.
 *
 * The tracker's days live in the WebView's storage, so two things meet here:
 * - a [Snapshot] the app pushes (widget-bridge.ts): which of a day's prayers
 *   were ticked when the app last ran;
 * - [Change]s made on the widget since, kept until the app takes them
 *   (`takeTrackerWidgetChanges`), writes them into its own store, and syncs
 *   them like any tick made on the tracker page.
 *
 * A change records the state it set ("done" or "not done"), never a toggle,
 * so applying it twice, once in the snapshot and again from the queue, is
 * harmless. The queue is cleared only when the app takes it, never when a
 * snapshot arrives: a snapshot taken between a widget tick and the app's next
 * take would otherwise lose that tick.
 */
internal object TrackerWidgetState {

    private const val PREFS = "rafeeq_widgets"
    private const val KEY_SNAPSHOT = "tracker_snapshot"
    private const val KEY_CHANGES = "tracker_changes"

    /** The prayers the widget shows, as the tracker's item ids, in order. */
    val PRAYERS = listOf("fajr", "dhuhr", "asr", "maghrib", "isha")

    data class Snapshot(val day: String, val done: Set<String>)

    data class Change(val day: String, val item: String, val done: Boolean)

    /** The prayers done on [day]: the snapshot's, if it is for [day], then every change for [day] in order. */
    fun doneOn(day: String, snapshot: Snapshot?, changes: List<Change>): Set<String> {
        val done = if (snapshot?.day == day) snapshot.done.toMutableSet() else mutableSetOf()
        changes.filter { it.day == day }.forEach { c ->
            if (c.done) done.add(c.item) else done.remove(c.item)
        }
        return done
    }

    fun parseSnapshot(json: String): Snapshot? = runCatching {
        val o = JSONObject(json)
        val day = o.getString("day")
        if (!DAY_RE.matches(day)) return@runCatching null
        val arr = o.optJSONArray("done") ?: JSONArray()
        Snapshot(day, (0 until arr.length()).map { arr.getString(it) }.toSet())
    }.getOrNull()

    fun parseChanges(json: String?): List<Change> = runCatching {
        if (json.isNullOrBlank()) return@runCatching emptyList()
        val arr = JSONArray(json)
        (0 until arr.length()).map { i ->
            val o = arr.getJSONObject(i)
            Change(o.getString("day"), o.getString("item"), o.getBoolean("done"))
        }
    }.getOrDefault(emptyList())

    fun changesToJson(changes: List<Change>): String {
        val arr = JSONArray()
        changes.forEach { c ->
            arr.put(JSONObject().put("day", c.day).put("item", c.item).put("done", c.done))
        }
        return arr.toString()
    }

    fun loadSnapshot(ctx: Context): Snapshot? =
        prefs(ctx).getString(KEY_SNAPSHOT, null)?.let { parseSnapshot(it) }

    fun saveSnapshot(ctx: Context, json: String): Boolean {
        if (parseSnapshot(json) == null) return false
        prefs(ctx).edit().putString(KEY_SNAPSHOT, json).apply()
        return true
    }

    fun loadChanges(ctx: Context): List<Change> = parseChanges(prefs(ctx).getString(KEY_CHANGES, null))

    /** Records a tick on the widget. Synchronous: the next render reads it straight back. */
    @Synchronized
    fun addChange(ctx: Context, change: Change) {
        val changes = loadChanges(ctx) + change
        prefs(ctx).edit().putString(KEY_CHANGES, changesToJson(changes)).commit()
    }

    /** Hands every queued change to the app and clears the queue. */
    @Synchronized
    fun takeChanges(ctx: Context): List<Change> {
        val changes = loadChanges(ctx)
        prefs(ctx).edit().remove(KEY_CHANGES).commit()
        return changes
    }

    private val DAY_RE = Regex("""\d{4}-\d{2}-\d{2}""")

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}
