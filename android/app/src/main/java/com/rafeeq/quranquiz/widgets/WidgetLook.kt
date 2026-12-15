package com.rafeeq.quranquiz.widgets

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.net.Uri
import android.os.Build
import android.widget.RemoteViews
import com.rafeeq.quranquiz.MainActivity
import com.rafeeq.quranquiz.prayer.PrayerConfig

/**
 * Colours for the daily widgets (verse, Hifz, azkar, tracker), taken from
 * Rafeeq's own theme rather than the device's dark mode: the theme is the
 * app's own setting, mirrored into [PrayerConfig.appNight] by the web layer.
 *
 * The values match the app's tokens (src/styles/tokens.css): gold for text
 * and accents, never green text, which is the app's rule for its controls.
 * The surface matches the prayer widgets' own default, so all of Rafeeq's
 * widgets side by side are one colour.
 *
 * Unlike the prayer widgets these have no per-widget appearance screen, so
 * they need no night layout variant: every colour is painted at render time.
 */
internal data class WidgetLook(val night: Boolean) {
    val background: Int = if (night) 0xFF1A1A1A.toInt() else 0xFFFFFFFF.toInt()
    val text: Int = if (night) 0xFFE8E8E8.toInt() else 0xFF111111.toInt()
    val subtext: Int = if (night) 0xFFB0A898.toInt() else 0xFF3A3A3A.toInt()
    val gold: Int = if (night) 0xFFD4B48C.toInt() else 0xFFB8860B.toInt()

    /** The faint gold fill behind pills and done ticks. */
    val goldFaint: Int = (gold and 0x00FFFFFF) or (if (night) 0x33000000 else 0x22000000)

    /** The freeze blue the Hifz page uses for a day kept by a freeze. */
    val freeze: Int = if (night) 0xFF3D8FD1.toInt() else 0xFF2F7FC4.toInt()

    /**
     * Paints [viewId]'s rounded background.
     *
     * A tint, not `setBackgroundColor`, which would replace the rounded shape
     * with a flat fill. Below API 31 there is no tint call for RemoteViews, so
     * the corners are lost there, the same trade the prayer widgets make.
     */
    fun paintSurface(views: RemoteViews, viewId: Int, color: Int = background) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            views.setColorStateList(viewId, "setBackgroundTintList", ColorStateList.valueOf(color))
        } else {
            views.setInt(viewId, "setBackgroundColor", color)
        }
    }

    /** Like [paintSurface], but leaves the view alone below API 31 rather than squaring a pill. */
    fun tintPill(views: RemoteViews, viewId: Int, color: Int) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            views.setColorStateList(viewId, "setBackgroundTintList", ColorStateList.valueOf(color))
        }
    }

    companion object {
        fun of(ctx: Context): WidgetLook = WidgetLook(PrayerConfig.appNight(ctx))

        /**
         * Opens the app on a `rafeeq://` link, which App.tsx routes. The
         * same path the reminder notifications take, so a cold start carries it
         * as the launch URL and a running app receives it as appUrlOpen.
         *
         * [requestCode] must differ between links a single widget sets, or
         * the second PendingIntent would overwrite the first's data.
         */
        fun openLink(ctx: Context, link: String, requestCode: Int): PendingIntent =
            PendingIntent.getActivity(
                ctx,
                requestCode,
                Intent(ctx, MainActivity::class.java).apply {
                    action = Intent.ACTION_VIEW
                    data = Uri.parse(link)
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
    }
}
