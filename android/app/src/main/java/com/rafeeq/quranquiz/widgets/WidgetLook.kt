package com.rafeeq.quranquiz.widgets

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.res.ColorStateList
import android.net.Uri
import android.os.Build
import android.util.TypedValue
import android.widget.RemoteViews
import com.rafeeq.quranquiz.MainActivity
import com.rafeeq.quranquiz.prayer.PrayerConfig
import com.rafeeq.quranquiz.prayer.PrayerWidgetConfig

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
 * [custom] is what the user chose for this widget on its settings screen
 * (PrayerWidgetConfigActivity); anything left on Auto comes from the theme.
 * Every colour is painted at render time, so there is no night layout variant.
 */
internal data class WidgetLook(
    val night: Boolean,
    val custom: PrayerWidgetConfig.Appearance? = null,
    /** How far the chosen text size is from the widget's default, in sp. */
    val fontDelta: Int = 0,
) {
    /**
     * Whether Auto colours are the dark theme's. A chosen background decides
     * it over the app's theme, or Auto text would be white on white.
     */
    private val dark: Boolean = custom?.background?.let(PrayerWidgetConfig::isDark) ?: night

    val background: Int = PrayerWidgetConfig.withTransparency(
        custom?.background ?: if (night) 0xFF1A1A1A.toInt() else 0xFFFFFFFF.toInt(),
        custom?.transparency ?: 0,
    )
    val text: Int = custom?.textColor ?: if (dark) 0xFFE8E8E8.toInt() else 0xFF111111.toInt()

    /** Secondary text: a chosen text colour, slightly faded. */
    val subtext: Int = custom?.textColor?.let { (it and 0x00FFFFFF) or SUBTEXT_ALPHA }
        ?: if (dark) 0xFFB0A898.toInt() else 0xFF3A3A3A.toInt()

    /** [subtext] for icons. Opaque: a see-through tint lets the icon's own white show. */
    val mutedIcon: Int = custom?.textColor ?: subtext

    /** The accent: gold unless another was chosen. */
    val accent: Int = custom?.accent ?: if (dark) 0xFFD4B48C.toInt() else 0xFFB8860B.toInt()

    /** The faint accent fill behind pills. */
    val accentFaint: Int = (accent and 0x00FFFFFF) or (if (dark) 0x33000000 else 0x22000000)

    /** Sets [viewId]'s text size: [baseSp], the layout's own, moved by the user's choice. */
    fun textSize(views: RemoteViews, viewId: Int, baseSp: Int) {
        views.setTextViewTextSize(viewId, TypedValue.COMPLEX_UNIT_SP, (baseSp + fontDelta).toFloat())
    }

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
        private const val SUBTEXT_ALPHA = 0xB8000000.toInt()

        /** The look stored for a placed widget. */
        fun of(ctx: Context, widgetId: Int, kind: WidgetKind): WidgetLook =
            of(ctx, PrayerWidgetConfig.appearance(ctx, widgetId, kind.fonts), kind)

        /** The look for [custom], which the settings screen previews before saving. */
        fun of(ctx: Context, custom: PrayerWidgetConfig.Appearance, kind: WidgetKind): WidgetLook =
            WidgetLook(PrayerConfig.appNight(ctx), custom, custom.fontSp - kind.fonts.default)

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
