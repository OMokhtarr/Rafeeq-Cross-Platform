package com.rafeeq.quranquiz.prayer

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.res.Resources
import androidx.annotation.StringRes
import com.rafeeq.quranquiz.R
import com.rafeeq.quranquiz.auto.RafeeqMediaService

/**
 * The app's notification channels, named in the app's language.
 *
 * Android shows a channel's name when a notification is long-pressed and in
 * the app's notification settings. Named from the device's resources, an
 * English phone running Rafeeq in Arabic filed Arabic notifications under
 * English channel names.
 *
 * Creating a channel that already exists only renames it: its importance,
 * sound and whatever the user changed stay as they are.
 */
object AppChannels {

    private class Label(@StringRes val name: Int, @StringRes val description: Int? = null)

    private val LABELS = mapOf(
        PrayerAlarmReceiver.CHANNEL_ID to Label(R.string.prayer_reminder_channel, R.string.prayer_reminder_channel_desc),
        AzkarReminderReceiver.CHANNEL_ID to Label(R.string.azkar_reminder_channel),
        FastingReminderReceiver.CHANNEL_ID to Label(R.string.fasting_reminder_channel),
        HifzStreakReminderReceiver.CHANNEL_ID to Label(R.string.streak_reminder_channel),
        AlarmRingService.CHANNEL to Label(R.string.alarm_channel_name, R.string.alarm_channel_desc),
        AlarmRingService.MISSED_CHANNEL to Label(R.string.alarm_missed_channel_name),
        PrayerAlarmRingReceiver.FALLBACK_CHANNEL to Label(R.string.alarm_fallback_channel_name),
        RafeeqMediaService.CHANNEL_ID to Label(R.string.media_channel, R.string.media_channel_desc),
    )

    /** Creates channel [id] named in the app's language, or renames it if it exists. */
    fun create(ctx: Context, id: String, importance: Int, configure: NotificationChannel.() -> Unit = {}) {
        val channel = NotificationChannel(id, id, importance).apply(configure)
        name(channel, PrayerConfig.appResources(ctx))
        manager(ctx).createNotificationChannel(channel)
    }

    /**
     * Renames the channels already made, for the app's current language.
     * Ones not made yet are left alone: they are named when first used.
     */
    fun rename(ctx: Context) {
        val res = PrayerConfig.appResources(ctx)
        val nm = manager(ctx)
        for (id in LABELS.keys) {
            val channel = nm.getNotificationChannel(id) ?: continue
            name(channel, res)
            nm.createNotificationChannel(channel)
        }
    }

    private fun name(channel: NotificationChannel, res: Resources) {
        val label = LABELS.getValue(channel.id)
        channel.name = res.getString(label.name)
        label.description?.let { channel.description = res.getString(it) }
    }

    private fun manager(ctx: Context) =
        ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
}
