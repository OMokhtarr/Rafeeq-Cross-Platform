package com.rafeeq.quranquiz.auto

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.BitmapFactory
import android.content.SharedPreferences
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.support.v4.media.MediaBrowserCompat
import android.support.v4.media.MediaDescriptionCompat
import android.support.v4.media.MediaMetadataCompat
import android.support.v4.media.session.MediaSessionCompat
import android.support.v4.media.session.PlaybackStateCompat
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.media.MediaBrowserServiceCompat
import androidx.media.session.MediaButtonReceiver
import com.rafeeq.quranquiz.MainActivity
import com.rafeeq.quranquiz.R
import com.rafeeq.quranquiz.prayer.AppChannels
import com.rafeeq.quranquiz.prayer.PrayerConfig

/**
 * RafeeqMediaService — Android Auto entry point.
 *
 * Android Auto talks to this service via MediaBrowserServiceCompat.
 * The content tree has two levels:
 *   ROOT → Reciter items (browsable)
 *   Reciter → Surah items (playable)
 *
 * When a surah is selected, we fire an intent to RafeeqAutoPlugin which
 * bridges the command into the JS PlaybackContext via Capacitor events.
 *
 * Playback state (playing/paused/track title) is pushed from JS → here
 * via RafeeqAutoPlugin.updatePlaybackState().
 */
class RafeeqMediaService : MediaBrowserServiceCompat() {

    companion object {
        const val CHANNEL_ID = "rafeeq_media"
        const val NOTIFICATION_ID = 1001
        const val ROOT_ID = "__root__"
        const val RECITERS_LIST_ID = "__reciters__"
        const val RECITER_PREFIX = "reciter:"
        // Android Auto's browser client. Only this client gets an eager foreground promote on
        // connect (see onGetRoot) — every other media browser (Bluetooth AVRCP, Assistant,
        // System UI) browses without causing a notification card to appear.
        const val ANDROID_AUTO_PKG = "com.google.android.projection.gearhead"
        // Android Auto's car-connection provider and its change broadcast — what androidx.car.app's
        // CarConnection reads. State 0 = not connected, 1 = automotive OS, 2 = projection.
        private val CAR_CONNECTION_URI: Uri = Uri.parse("content://androidx.car.app.connection")
        private const val CAR_CONNECTION_STATE = "CarConnectionState"
        private const val ACTION_CAR_CONNECTION_UPDATED =
            "androidx.car.app.connection.action.CAR_CONNECTION_UPDATED"
        const val ACTION_JUMP_TO_PAGE = "com.rafeeq.quranquiz.JUMP_TO_PAGE"
        const val EXTRA_AYA = "aya"
        const val EXTRA_PAGE = "page"

        // SharedPreferences for persisting the last flat queue so cold-start car
        // playback has instant sound before the JS brain wakes up.
        private const val PREFS = "rafeeq_player"
        private const val KEY_QUEUE_URLS = "queue_urls"
        private const val KEY_QUEUE_INDEX = "queue_index"
        private const val KEY_QUEUE_TITLE = "queue_title"
        // The surah of the persisted queue, so a native fallback (brain died) can restore page
        // markers / repeat-page / duration without the JS brain. 0 when unknown.
        private const val KEY_QUEUE_SURA = "queue_sura"
        private const val KEY_QUEUE_VERSES = "queue_verses"
        // The reciter of the persisted queue. The persisted URLs already embed the reciter's CDN
        // path (so cold-start car playback SOUNDS right), but currentReciter resets to "" when the
        // service restarts — so the car→phone handoff reported an empty reciter and the phone app
        // switched to the DEFAULT reciter on open. Persisting it lets the handoff report the real
        // one, and lets a resumed queue fetch the correct duration total.
        private const val KEY_QUEUE_RECITER = "queue_reciter"
        // The silence after every verse (ms; RafeeqPlayer.GAP_VERSE_LENGTH = the verse's length),
        // kept so car playback honours it with the app closed.
        private const val KEY_VERSE_GAP_MS = "verse_gap_ms"
        // The playback speed, kept so car playback uses it with the app closed.
        private const val KEY_PLAYBACK_SPEED = "playback_speed"
        // Exact verse durations the brain resolved for its last queue ("sura:aya=ms,..."), and the
        // reciter they are for. They place each verse on the range timeline, so a car seek can be
        // resolved without the brain.
        private const val KEY_VERSE_DURATIONS = "verse_durations"
        private const val KEY_VERSE_DURATIONS_RECITER = "verse_durations_reciter"

        /** Store the brain's verse durations (see [KEY_VERSE_DURATIONS]). */
        fun saveVerseDurations(context: Context, reciter: String, durationsMs: Map<String, Long>) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putString(KEY_VERSE_DURATIONS, RafeeqSeek.encodeDurations(durationsMs))
                .putString(KEY_VERSE_DURATIONS_RECITER, reciter)
                .apply()
        }

        /** Store the silence after every verse (seconds; 0 = none, negative = the verse's own
         *  length) and return it in the player's ms form. Works before the service exists, so a
         *  setting made before the first playback is not lost. */
        @androidx.media3.common.util.UnstableApi
        fun saveVerseGap(context: Context, seconds: Double): Long {
            val ms = if (seconds < 0) RafeeqPlayer.GAP_VERSE_LENGTH else (seconds * 1000).toLong()
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putLong(KEY_VERSE_GAP_MS, ms).apply()
            return ms
        }

        /** Store the playback speed. Works before the service exists, so a speed chosen before the
         *  first playback is not lost. */
        fun savePlaybackSpeed(context: Context, speed: Float) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putFloat(KEY_PLAYBACK_SPEED, speed).apply()
        }

        // Home page background (forest-deep, #0d1f14 — see Home.css). Used to tint the
        // media notification card so it matches the app's identity.
        val HOME_BG_COLOR = android.graphics.Color.parseColor("#0D1F14")

        // Singleton so RafeeqAutoPlugin can push state updates here
        var instance: RafeeqMediaService? = null
    }

    data class PageMarker(val page: Int, val aya: Int)

    private lateinit var session: MediaSessionCompat
    private lateinit var audioManager: AudioManager
    private var audioFocusRequest: AudioFocusRequest? = null
    private var hasAudioFocus = false
    // Whether a focus GAIN should auto-resume playback. Set true ONLY when a transient loss
    // (a phone call, a notification beep) interrupts playback that was ACTUALLY playing at the
    // time; cleared on manual pause/stop and on permanent loss. This is what stops the "media
    // restarts by itself after a call even though the app is closed" bug: if the user had paused
    // (or nothing was playing) before the call, there's nothing to resume when the call ends.
    private var resumeOnFocusGain = false

    // Native playback engine (the "dumb" player). Drives actual audio output so
    // Android Auto cold start works without a running WebView.
    @androidx.media3.common.util.UnstableApi
    private var player: RafeeqPlayer? = null
    // True while the JS brain is alive and feeding URLs one at a time. When false
    // (cold start), the player walks the persisted flat queue itself.
    private var jsDriving = false
    private lateinit var prefs: SharedPreferences

    // The custom actions (prev/next page, replay) from the last updateState. The per-second
    // position ticks must re-apply these, otherwise they'd clobber the page-nav buttons in
    // the car/notification by publishing a PlaybackState without them.
    private var currentCustomActions: List<PlaybackStateCompat.CustomAction> = emptyList()

    // The transport actions advertised on EVERY PlaybackState. SKIP_TO_NEXT/PREVIOUS MUST stay in
    // the mask: the phone notification's prev/next-verse buttons use
    // MediaButtonReceiver.buildMediaButtonPendingIntent(ACTION_SKIP_TO_*), which returns a usable
    // PendingIntent ONLY when that action bit is advertised here. Dropping them (an earlier attempt
    // to free Android Auto slots) silently made the notification's per-ayah skip buttons inert.
    private val TRANSPORT_ACTIONS =
        PlaybackStateCompat.ACTION_PLAY or
        PlaybackStateCompat.ACTION_PAUSE or
        PlaybackStateCompat.ACTION_SKIP_TO_NEXT or
        PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS or
        PlaybackStateCompat.ACTION_STOP or
        PlaybackStateCompat.ACTION_SEEK_TO

    private var reciters: List<ReciterItem> = emptyList()
    private var surahs: List<SurahItem> = emptyList()
    private var currentReciter: String = ""
    private var pageMarkers: List<PageMarker> = emptyList()
    private var currentPage: Int = 0
    private var repeatPageActive: Boolean = false

    // ── Playback speed (Android Auto speed button) ──────────────────────────────
    // The current playback speed, shown on the car's speed custom action and cycled by tapping it.
    // Always the player's real speed: restored from [KEY_PLAYBACK_SPEED] when the service starts,
    // then changed by a car tap (which dispatches "setSpeed" so the in-app rate follows) or by an
    // in-app change (nativeSetSpeed). The cycle mirrors the in-app speed options.
    private var currentSpeed: Float = 1.0f
    // True while the phone is projecting to a car (Android Auto's connection provider, see
    // refreshCarConnection). The speed button is a CAR-ONLY control: on Android 13+ the phone's
    // media notification no longer renders the NotificationCompat actions we add in
    // buildNotification() and instead derives its buttons from the session's PlaybackState, so a
    // speed custom action in slot 0 pushed the next-page button out of the phone's visible slots.
    // NOT a latch on Auto's onGetRoot: the Auto app binds media services with no car attached
    // (and stays bound), which left the speed button on the phone notification for good.
    private var carConnected = false
    private val carConnectionReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) = refreshCarConnection()
    }

    // 1 → 1.25 → 1.5 → 1.75 → 2, then wraps back to 1 (the list starts at 1, so nextSpeedInCycle
    // returns to it after 2). Normal-and-faster only; no slow speeds.
    private val SPEED_CYCLE = listOf(1.0f, 1.25f, 1.5f, 1.75f, 2.0f)

    // The speed button's action id is this prefix + the current speed label ("cycleSpeed_1.25x").
    // A new id per speed makes Android Auto treat each speed as a new button and draw its icon
    // fresh, so the needle can't stick on an icon it cached for the old speed. onCustomAction
    // matches the prefix, so any speed's id cycles.
    private val SPEED_ACTION_PREFIX = "cycleSpeed_"

    /** The next speed in the cycle after the current one (wraps around). */
    private fun nextSpeedInCycle(): Float {
        val i = SPEED_CYCLE.indexOfFirst { kotlin.math.abs(it - currentSpeed) < 0.01f }
        return SPEED_CYCLE[(if (i < 0) 0 else i + 1) % SPEED_CYCLE.size]
    }

    /** Speed formatted for the button label: "1x", "1.25x", "1.5x", "1.75x", "2x". */
    private fun speedLabel(s: Float): String {
        val txt = if (s == s.toLong().toFloat()) s.toLong().toString()
        else s.toString().trimEnd('0').trimEnd('.')
        return "${txt}x"
    }

    // Gauge icons whose needle points at each speed in SPEED_CYCLE: 1x far left .. 2x far right.
    private val SPEED_ICONS = intArrayOf(
        R.drawable.ic_speed_100, R.drawable.ic_speed_125, R.drawable.ic_speed_150,
        R.drawable.ic_speed_175, R.drawable.ic_speed_200,
    )

    /** The gauge icon whose needle shows speed [s] (nearest 0.25x step, clamped to 1x..2x). */
    private fun speedIcon(s: Float): Int =
        SPEED_ICONS[Math.round((s - 1f) / 0.25f).coerceIn(0, SPEED_ICONS.lastIndex)]

    // The surah being played by the NATIVE cold-start path (no JS brain). Non-zero only when
    // native is the playback driver; used to recompute the current page from the player's
    // track index so the page-nav buttons track playback. Cleared when JS takes over.
    private var nativeColdStartSura: Int = 0

    // ── Auto-resume suppression ─────────────────────────────────────────────────
    // Some head units IGNORE the EXTRA_RECENT opt-out and fire a bare onPlay() right after
    // connecting, auto-resuming the last media. We suppress that by only honoring onPlay()
    // once the user has actually interacted (browsed a list or selected a surah) in this
    // connection. Reset to false on each fresh browser connect (onGetRoot).
    private var userInteracted: Boolean = false

    // ── Native cold-start duration model ────────────────────────────────────────
    // The exact whole-surah duration (ms) fetched from the QF timestamp endpoint, so the car
    // duration bar shows the correct FIXED range total without the JS brain. 0 until fetched.
    private var nativeRangeTotalMs: Long = 0L
    // Per-verse durations learned from ExoPlayer (index → ms), to build the cumulative range
    // position = sum(prior verses) + current verse position.
    private val nativeVerseDurationsMs = HashMap<Int, Long>()
    // Background fetcher for the timestamp total (network must be off the main thread).
    private val nativeDurationExecutor = java.util.concurrent.Executors.newSingleThreadExecutor()

    // Native repeat-page: the cold-list index range [first, last] of the page currently being
    // looped (inclusive). null when repeat-page is off or not on the native path.
    private var nativeRepeatPageFirst: Int = -1
    private var nativeRepeatPageLast: Int = -1

    // The surah/aya the JS brain is currently playing, captured from every updateState() tick
    // (verseKey). This is the AUTHORITATIVE current position while the brain drives — the
    // persisted queue only reflects where playback STARTED, so the stall fallback rebuilds from
    // these instead (otherwise it could resume the wrong surah, e.g. switch surahs mid-page when
    // the phone locks). 0 until the brain reports a verse.
    private var brainSura: Int = 0
    private var brainAya: Int = 0
    // The brain's position within the SELECTED RANGE (the persisted queue), so a stall fallback
    // continues the range and stops/loops at its end rather than overrunning it into the surah.
    private var brainQueueIndex: Int = -1
    private var brainQueueLength: Int = 0
    // The index a queue the brain announced will start at, until a verse from it is loaded (-1 = no
    // such queue). Until then the player still holds the previous queue or a bismillah, so its index
    // says nothing about the announced queue.
    @Volatile private var pendingQueueStart: Int = -1
    private var brainRangeLoops: Boolean = true
    // Full range passes still to play for a finite Nx range (includes the pass in progress);
    // -1 = loop (infinite). The stall fallback decrements this at each range end and stops at 0.
    private var brainRangeRemainingPasses: Int = -1
    // True when the native player is playing a BOUNDED range (a stall fallback continuing the
    // selected page/hizb/rub). While true, reaching the end of the cold list must NOT roll into
    // the next surah — the range simply ends. False for whole-surah cold-start playback, where
    // rolling to the next surah IS desired.
    private var nativeRangeBounded: Boolean = false

    // ── Brain-stall watchdog ────────────────────────────────────────────────────
    // When the JS brain is driving and a verse ends, we ask the brain to feed the next verse.
    // But the WebView is FROZEN while the phone screen is locked (or the app is backgrounded on
    // some OEMs), so the brain won't respond and playback would stall at the verse boundary.
    // On each verse-end we arm this watchdog; if the brain hasn't loaded the next verse before it
    // fires, we self-advance natively (ExoPlayer keeps playing through the lock). Cancelled when
    // the brain DOES load the next verse (loadNativeTrack) so we never double-advance.
    private var brainWatchdog: Runnable? = null
    private val BRAIN_STALL_TIMEOUT_MS = 1500L
    // After the brain ACKs (it's alive, just resolving a slow verse) we give it a much longer grace
    // window before rescuing playback. A normal download finishes well within this; only a hung
    // fetch (flaky mobile data, no error, no loadNativeTrack) exceeds it — at which point the user
    // has heard silence the whole time and a native takeover (same position, same bounded range) is
    // the right recovery, not a bug. One extension only — a dead brain that acked once must not be
    // able to keep extending forever.
    private val BRAIN_STALL_EXTENDED_MS = 13500L
    // Set true when the watchdog handled the current verse-end natively (took over or finished the
    // range) because the brain was frozen. The brain's late ack then learns its queued
    // 'nativeTrackEnded' is stale and must not advance/replay the range itself.
    @Volatile private var nativeHandledThisEnd = false
    // Set true when the brain ACKs a 'nativeTrackEnded' (it does so synchronously, before it
    // downloads the next verse). A frozen/dead WebView can't run JS, so it never acks. The
    // watchdog uses this to tell "brain alive but the next verse's download is slow" (do NOT
    // self-advance — that jumps to a different range) from "brain is genuinely gone" (self-advance
    // so car playback continues). Reset the moment we arm a new watchdog.
    @Volatile private var brainAckedThisEnd: Boolean = false

    // Last metadata pushed to the session. METADATA_KEY_DURATION is what scales the
    // notification's progress bar; re-setting metadata on every verse (even with the same
    // values) makes Android reinitialise the bar — the visible "reset" at each verse start.
    // We therefore only call setMetadata when the title, duration or page actually changes.
    private var lastMetaTitle: String? = null
    private var lastMetaDurationMs: Long = -1L
    // The page last shown under the title (0 = none).
    private var lastMetaPage: Int = 0

    // Pending detached results waiting for content to arrive from JS
    private val pendingReciters = mutableListOf<Result<List<MediaBrowserCompat.MediaItem>>>()
    private val pendingSurahs = mutableMapOf<String, Result<List<MediaBrowserCompat.MediaItem>>>()

    data class ReciterItem(val id: String, val name: String)
    data class SurahItem(val number: Int, val name: String, val arabicName: String)

    // ── Lifecycle ──────────────────────────────────────────────────────────────

    @androidx.media3.common.util.UnstableApi
    override fun onCreate() {
        super.onCreate()
        // NOTE: `instance` is published LAST (end of onCreate), not here. Other code uses
        // `RafeeqMediaService.instance != null` as the signal that the service is fully
        // ready (session + player built). Publishing it before buildMediaSession() caused
        // a crash: JS calls updatePlaybackState → ensureService → sees a non-null instance
        // and immediately calls updateState() while `session` is still uninitialized
        // (UninitializedPropertyAccessException).
        audioManager = getSystemService(AUDIO_SERVICE) as AudioManager
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE)
        RafeeqAudioUrls.layout1405 = prefs.getBoolean(RafeeqAudioUrls.KEY_PAGE_LAYOUT_1405, true) // 1405 is the default mushaf
        createNotificationChannel()
        buildMediaSession()
        buildPlayer()
        player?.setVerseGap(prefs.getLong(KEY_VERSE_GAP_MS, 0L))
        nativeSetSpeed(prefs.getFloat(KEY_PLAYBACK_SPEED, 1f))
        // Advertise the transport actions so the car's play button works on cold start, but keep
        // the state STATE_NONE (not STATE_PAUSED) and publish NO metadata yet. A fresh session that
        // reports "something paused" with a title makes Android Auto open straight into the
        // now-playing screen (with a back-to-browse button) instead of the reciter browse list —
        // which is what the user should see first. STATE_NONE = "nothing to resume", so AA shows
        // the browse tree. (isActive stays true so media-button routing keeps working; only a real
        // pause later — after the user actually played something — should present now-playing.)
        val initialState = PlaybackStateCompat.Builder()
            .setActions(TRANSPORT_ACTIONS)
            .setState(PlaybackStateCompat.STATE_NONE, 0L, 0f)
            .build()
        session.setPlaybackState(initialState)
        // NOTE: we intentionally do NOT call startForeground() here. The service is
        // created either by Android Auto binding (for browsing — no notification needed)
        // or lazily when playback starts. The media notification card only appears once
        // audio actually plays, via promoteToForeground(). This stops the card from
        // showing the instant the phone app opens.

        // Seed the Android Auto browse tree with static defaults so the car can list
        // reciters/surahs immediately on a cold start (phone app never opened). JS may
        // later override these via setContentTree.
        if (reciters.isEmpty()) reciters = RafeeqContentDefaults.RECITERS
        if (surahs.isEmpty()) surahs = RafeeqContentDefaults.SURAHS

        // Follow the car connection so the speed button shows in the car and only there. Exported:
        // the update broadcast comes from the Android Auto app.
        ContextCompat.registerReceiver(
            this,
            carConnectionReceiver,
            IntentFilter(ACTION_CAR_CONNECTION_UPDATED),
            ContextCompat.RECEIVER_EXPORTED,
        )
        refreshCarConnection()

        // Publish the singleton LAST — only now is the service safe to call into.
        instance = this
    }

    // Tracks whether we've already promoted to a foreground service so we don't
    // repeatedly call startForeground.
    private var isForeground = false

    /**
     * Promote to a foreground service and show the media notification. Called the moment
     * playback begins (from the player's onPlayingChanged or a cold-start play). Idempotent.
     */
    private fun promoteToForeground(title: String, playing: Boolean) {
        val notification = buildNotification(title, playing, pageMarkers, currentPage)
        if (!isForeground) {
            startForeground(NOTIFICATION_ID, notification)
            isForeground = true
        } else {
            val nm = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(NOTIFICATION_ID, notification)
        }
    }

    @androidx.media3.common.util.UnstableApi
    override fun onDestroy() {
        instance = null
        unregisterReceiver(carConnectionReceiver)
        cancelBrainWatchdog()
        player?.release()
        player = null
        abandonAudioFocus()
        session.release()
        nativeDurationExecutor.shutdownNow()
        super.onDestroy()
    }

    // ── Native player ───────────────────────────────────────────────────────────

    @androidx.media3.common.util.UnstableApi
    private fun buildPlayer() {
        player = RafeeqPlayer(this, object : RafeeqPlayer.Callbacks {
            override fun onEnded(index: Int) {
                // If the JS brain is driving, let it apply repeat/range/page logic and
                // feed the next verse. If it isn't (pure cold start before the WebView
                // wakes), the player self-advances through the persisted flat list and we
                // must NOT also notify JS — that would double-advance once JS arrives.
                if (jsDriving) {
                    if (RafeeqAutoPlugin.brainAlive()) {
                        // Ask the brain to feed the next verse, but arm a watchdog: if it doesn't
                        // respond (WebView frozen behind a locked screen / backgrounded), we take
                        // over natively so playback doesn't stall at the verse boundary.
                        dispatchCarEvent("nativeTrackEnded", aya = index)
                        armBrainWatchdog(index + 1)
                    } else {
                        // The app was closed/terminated, so the brain that was feeding verses
                        // is gone. Don't let playback die: take over natively and keep going
                        // from the persisted queue (this is how the car keeps playing after the
                        // phone app is swiped away, like Spotify/Anghami). Hand the player the
                        // persisted flat list at the NEXT verse and self-advance from there.
                        Log.d("RafeeqMedia", "onEnded: brain gone, falling back to native self-advance from index=${index + 1}")
                        fallbackToNativeAdvance(index + 1)
                    }
                }
            }

            override fun onPosition(positionMs: Long, durationMs: Long) {
                // When the JS brain is driving, JS is the SINGLE source of truth for the
                // notification position/duration: it pushes the cumulative RANGE position
                // (elapsed across all verses) via updateState(). ExoPlayer's position here is
                // only PER-VERSE and resets to 0 at every track change, so publishing it would
                // yank the notification bar back to 0 each verse. We therefore only publish
                // natively during cold start (jsDriving == false), and otherwise just forward
                // the per-verse tick to JS to convert into a range position.
                if (jsDriving) {
                    dispatchCarEvent(
                        "nativePosition",
                        surah = player?.currentIndex() ?: 0,
                        positionMs = positionMs,
                        durationMs = durationMs,
                    )
                } else {
                    // Native cold start: learn this verse's duration so the cumulative range
                    // position is correct, then publish the CUMULATIVE position (not per-verse).
                    val idx = player?.currentIndex() ?: 0
                    if (durationMs > 0) nativeVerseDurationsMs[idx] = durationMs
                    publishPlaybackState(player?.isPlaying() == true, nativeCumulativePositionMs())
                }
            }

            override fun onPlayingChanged(isPlaying: Boolean) {
                // Show the media card only once playback actually begins.
                if (isPlaying) {
                    val title = session.controller.metadata
                        ?.getString(MediaMetadataCompat.METADATA_KEY_TITLE) ?: fallbackTitle()
                    promoteToForeground(title, true)
                }
                if (jsDriving) {
                    // JS owns the play/pause state shown on the notification. ExoPlayer briefly
                    // reports paused→playing at EVERY verse boundary (old track ends, new track
                    // loads); publishing that here makes the notification play/pause button
                    // flicker. Instead we forward the raw state to JS, which debounces the
                    // transient between-verse pause and pushes a stable state via updateState().
                    dispatchCarEvent("nativePlaying", surah = if (isPlaying) 1 else 0)
                } else {
                    // Cold start (no JS brain yet): native is the only writer. Publish the
                    // cumulative range position so the bar doesn't reset each verse.
                    publishPlaybackState(isPlaying, nativeCumulativePositionMs())
                }
            }

            override fun onError(index: Int, message: String) {
                Log.e("RafeeqMedia", "player error at index=$index: $message")
            }

            override fun onColdListEnded() {
                // Reached the end of the cold list. If we're playing a BOUNDED range (stall
                // fallback for a selected page/hizb/rub), never roll into the next surah — instead
                // decide whether to loop the range again (infinite loop, or a finite Nx with passes
                // remaining) or stop (finite Nx exhausted / play-once).
                if (nativeRangeBounded) {
                    if (shouldLoopRangeAtEnd()) {
                        Log.d("RafeeqMedia", "onColdListEnded: bounded range — loop again (remain=$brainRangeRemainingPasses)")
                        replayBoundedRangeFromStart()
                    } else {
                        Log.d("RafeeqMedia", "onColdListEnded: bounded range finished — stop")
                        finishBoundedRange()
                    }
                    return
                }
                playNextSurahNatively()
            }

            override fun onColdAdvanced(index: Int) {
                // The player just self-advanced or repeat-looped to `index`. Republish the
                // cumulative position NOW (don't wait for the next ~1s poll tick) so the bar
                // doesn't stay frozen at the previous verse — this is what left the bar stuck at
                // the surah's end when a repeat-page loop rolled back to the page's first verse.
                // derivePage=false: the page didn't change on a within-range loop, and the async
                // player index may not be settled yet.
                mainHandler.post {
                    val elapsed = nativeElapsedBeforeIndex(index)
                    publishPlaybackState(player?.isPlaying() == true, elapsed, derivePage = false)
                    // Snap to the EXACT page/verse start from the timestamp endpoint (the estimate
                    // can be slightly off); corrects the bar to the precise loop-back position.
                    correctNativeJumpPosition(index + 1)
                }
            }
        })
    }

    /**
     * Auto-advance to the NEXT surah on the native cold-start path (no JS brain), mirroring the
     * brain's handleQueueEnded. Builds the next surah's verse URLs, re-arms page markers / duration
     * and plays from verse 1. Stops after An-Nas (114).
     */
    @androidx.media3.common.util.UnstableApi
    private fun playNextSurahNatively() {
        val current = nativeColdStartSura
        if (current <= 0) return
        val next = current + 1
        if (next > 114) return // after An-Nas, stop
        val reciter = currentReciter.ifEmpty { RafeeqAudioUrls.DEFAULT_RECITER }
        val urls = RafeeqAudioUrls.buildSurahUrls(reciter, next)
        if (urls.isEmpty()) return
        Log.d("RafeeqMedia", "playNextSurahNatively: $current -> $next verses=${urls.size}")
        val title = surahTitle(next)
        nativeRangeBounded = false // whole surah — may roll into the next
        nativeColdStartSura = next
        pageMarkers = RafeeqAudioUrls.pageMarkersForSurah(next)
            .map { PageMarker(it.first, it.second) }
        currentPage = pageMarkers.firstOrNull()?.page ?: 0
        repeatPageActive = false
        player?.setColdRepeatRange(-1, -1)
        player?.setVersePlays(1)
        nativeVerseDurationsMs.clear()
        nativeVerseStartMs.clear()
        nativeRangeTotalMs = 0L
        fetchNativeRangeTotal(reciter, next)
        persistQueue(urls, 0, title, sura = next, reciter = reciter)
        player?.loadList(urls, 0, playWhenReady = true)
        updateTitleMetadata(title)
    }

    /**
     * Persist the last flat queue (resolved URLs/files + display title) so a cold-start
     * car play can begin immediately. Called by the plugin when JS pushes a native queue.
     */
    fun persistQueue(urls: List<String>, startIndex: Int, title: String, sura: Int = 0, reciter: String = "", verses: String = "") {
        val e = prefs.edit()
            .putString(KEY_QUEUE_URLS, urls.joinToString("\n"))
            .putInt(KEY_QUEUE_INDEX, startIndex)
            .putString(KEY_QUEUE_TITLE, title)
            .putInt(KEY_QUEUE_SURA, sura)
            .putString(KEY_QUEUE_VERSES, verses)
        // Only overwrite the persisted reciter when the caller actually knows it. An empty reciter
        // (e.g. a page-jump re-persist that doesn't carry it) must NOT wipe a good stored value.
        if (reciter.isNotEmpty()) e.putString(KEY_QUEUE_RECITER, reciter)
        e.apply()
        rangeStartsResolved = false
    }

    /** The brain stored new verse durations: the range's verse starts must be worked out again. */
    fun onVerseDurationsChanged() {
        rangeStartsResolved = false
    }

    // Where each verse of the persisted range starts on its timeline, from the brain's exact
    // durations; null when they don't cover the range. Worked out once per queue/durations change.
    private var rangeStarts: LongArray? = null
    @Volatile private var rangeStartsResolved = false

    private fun rangeVerseStarts(): LongArray? {
        if (rangeStartsResolved) return rangeStarts
        rangeStartsResolved = true
        rangeStarts = run {
            val reciter = prefs.getString(KEY_VERSE_DURATIONS_RECITER, "") ?: ""
            if (reciter.isEmpty() || reciter != persistedReciter()) return@run null
            val keys = RafeeqAudioUrls.queueVerseKeys(
                prefs.getString(KEY_QUEUE_VERSES, "") ?: "",
                prefs.getInt(KEY_QUEUE_SURA, 0),
                loadPersistedQueue()?.first ?: emptyList(),
            ) ?: return@run null
            RafeeqSeek.verseStarts(keys, RafeeqSeek.decodeDurations(prefs.getString(KEY_VERSE_DURATIONS, "") ?: ""))
        }
        return rangeStarts
    }

    /** The reciter of the persisted queue (empty if never stored). The car→phone handoff and a
     *  resumed cold start use this so they don't fall back to the DEFAULT reciter. */
    private fun persistedReciter(): String = prefs.getString(KEY_QUEUE_RECITER, "") ?: ""

    private fun loadPersistedQueue(): Triple<List<String>, Int, String>? {
        val raw = prefs.getString(KEY_QUEUE_URLS, null) ?: return null
        val urls = raw.split("\n").filter { it.isNotBlank() }
        if (urls.isEmpty()) return null
        val idx = prefs.getInt(KEY_QUEUE_INDEX, 0).coerceIn(0, urls.lastIndex)
        // Named again from the surah when it is known, so a language change since the queue
        // was saved still shows in the app's current language.
        val sura = prefs.getInt(KEY_QUEUE_SURA, 0)
        val title = if (sura > 0) surahTitle(sura) else prefs.getString(KEY_QUEUE_TITLE, null) ?: fallbackTitle()
        return Triple(urls, idx, title)
    }

    // ── Native playback control (called by plugin / session callbacks) ──────────

    /**
     * Persist the resolved flat queue for the NEXT cold start. This must NOT touch the
     * live player: when JS is driving, playback advances track-by-track via loadNativeTrack.
     * (Previously this called loadList, which reloaded/stopped the verse that was already
     * playing and re-armed the cold-list self-advance — fighting the JS-driven advance and
     * stalling playback after the first ayah.)
     */
    @androidx.media3.common.util.UnstableApi
    fun setNativeQueue(urls: List<String>, startIndex: Int, title: String, autoplay: Boolean, sura: Int = 0, reciter: String = "", verses: String = "") {
        // Does NOT flip jsDriving: this now arrives before the queue's first verse, while the player
        // may still be walking a cold list. loadNativeTrack switches modes when a verse really loads.
        // Remember the reciter the brain is playing so a stall fallback (locked screen / closed
        // app) rebuilds the surah URLs with the SAME reciter instead of the default.
        if (reciter.isNotEmpty()) currentReciter = reciter
        if (urls.isEmpty()) {
            // The brain announcing a new queue, before its slow per-verse url lookup. From now on
            // this is the queue to continue if the brain goes away, not the previous one.
            persistQueue(RafeeqAudioUrls.buildQueueUrls(reciter, verses), startIndex, title, sura, reciter, verses)
            pendingQueueStart = startIndex
            // The user just pressed play, so go foreground now: while the app is on screen it's
            // allowed, and it keeps this process alive if the app is closed before audio starts.
            try {
                promoteToForeground(title, true)
            } catch (e: IllegalStateException) {
                // Not allowed from the background (e.g. the next surah starting behind a closed
                // screen). Promotion still happens the normal way once audio plays.
                Log.w("RafeeqMedia", "setNativeQueue: can't go foreground yet: ${e.message}")
            }
        } else {
            persistQueue(urls, startIndex, title, sura, reciter, verses)
        }
    }

    /**
     * The JS brain is gone (the app was closed). If it had just started a queue but no verse of it
     * loaded yet, nothing else will ever load one, so start it here. An intro still playing handles
     * this itself when it ends.
     */
    @androidx.media3.common.util.UnstableApi
    fun onBrainGone() {
        if (pendingQueueStart < 0 || player?.isPlayingIntro() == true) return
        Log.d("RafeeqMedia", "onBrainGone: starting announced queue at $pendingQueueStart")
        fallbackToNativeAdvance(nextIndexHint = pendingQueueStart + 1)
    }

    /** JS brain feeds a single resolved URL for one verse (it owns progression). [versePlay] is
     *  which play of that verse this is, from 1. */
    @androidx.media3.common.util.UnstableApi
    fun loadNativeTrack(url: String, index: Int, title: String, autoplay: Boolean, versePlay: Int) {
        jsDriving = true
        // The brain driving playback IS a user-initiated action (the user pressed play in the
        // app). Mark interaction so the auto-resume guard in onPlay() doesn't suppress a later
        // notification play/pause resume — that guard is only meant to block a bare onPlay() that
        // a head unit fires on connect, never a real phone playback resume.
        userInteracted = true
        pendingQueueStart = -1
        // The brain responded with the next verse — cancel any pending stall watchdog.
        cancelBrainWatchdog()
        // JS brain is now driving — stop the native page-marker derivation; JS owns page
        // markers via updateState() from here on.
        nativeColdStartSura = 0
        requestAudioFocus()
        player?.load(url, index, playWhenReady = autoplay, play = versePlay)
        if (title.isNotEmpty()) updateTitleMetadata(title)
    }

    /**
     * Play a one-shot intro (bismillah) and fire a 'nativeIntroEnded' carAction when it
     * finishes so the JS brain proceeds to the first real verse.
     */
    @androidx.media3.common.util.UnstableApi
    fun playNativeIntro(url: String) {
        jsDriving = true
        nativeHandledThisEnd = false
        requestAudioFocus()
        player?.playIntro(url) {
            if (RafeeqAutoPlugin.brainAlive()) {
                // Armed first so the brain's ack can't arrive before it. A frozen brain (locked
                // screen) never acks, so the watchdog starts the queue instead of stalling here.
                armBrainWatchdog(0)
                dispatchCarEvent("nativeIntroEnded")
            } else {
                // The app was closed during the bismillah: nothing is left to feed the first verse.
                fallbackToNativeAdvance(nextIndexHint = 0)
            }
        }
    }

    /** The cold-list index the native player is currently on (verse index == aya - 1). Used by
     *  the plugin to refresh a pending selectSurah/play event's adopt-index at flush time, so the
     *  brain picks up where the car ACTUALLY is when the phone app opens — not the index frozen at
     *  selection time. Returns -1 when native isn't the cold-start driver. */
    @androidx.media3.common.util.UnstableApi
    fun nativeCurrentColdIndex(): Int =
        if (!jsDriving && nativeColdStartSura > 0) (player?.currentIndex() ?: -1) else -1

    /** True when the NATIVE player (not the JS brain) is currently driving playback — i.e. the
     *  brain-stall fallback took over while the WebView was frozen. The brain uses this on wake
     *  to decide whether it must re-sync to native's advanced position. */
    @androidx.media3.common.util.UnstableApi
    fun isNativeDriving(): Boolean = !jsDriving && nativeColdStartSura > 0

    /** The current verse's in-verse position (ms) on the native player, for a precise resume seek
     *  when the brain re-adopts after being frozen. */
    @androidx.media3.common.util.UnstableApi
    fun nativeCurrentVersePositionMs(): Long = player?.currentPositionMs() ?: 0L

    /** Which play of the current verse this is, from 1, so the brain goes on counting its repeats. */
    @androidx.media3.common.util.UnstableApi
    fun nativeCurrentVersePlay(): Int = player?.versePlay() ?: 1

    /** Whether the native player is actually playing right now — false once a range stopped
     *  (repeat count reached) or was paused while the brain was frozen. */
    @androidx.media3.common.util.UnstableApi
    fun nativeIsPlaying(): Boolean = player?.isPlaying() ?: false

    /** Whether a play press would resume real audio — false once the range finished (player
     *  ended/idle). Lets the brain drop a stale mid-range verse instead of "resuming" silence. */
    @androidx.media3.common.util.UnstableApi
    fun nativeIsResumable(): Boolean = player?.isResumable() ?: false

    /** What the player holds when a new brain starts, so it can continue instead of starting over. */
    data class LiveSession(
        val verses: List<String>,
        val index: Int,
        val positionMs: Long,
        val playing: Boolean,
        val reciter: String,
        val rangeRemainingPasses: Int,
        /** Times each verse plays ([RafeeqVerseRepeat.ENDLESS] = endless), and which one this is. */
        val versePlays: Int,
        val versePlay: Int,
        val repeatPageActive: Boolean,
        val speed: Float,
        /** False when the queue hasn't reached its first verse, so the brain must start it. */
        val started: Boolean,
        /** True when native has no urls for this queue, so the brain must resolve them. */
        val needsUrls: Boolean,
    )

    /**
     * A new JS brain just started (the app was closed, then reopened). If a session is still loaded
     * (playing or paused), hand it over: the current track keeps playing and later verse-ends go to
     * the brain. This must not depend on [jsDriving], which stays true until the next verse boundary
     * after the old brain died. Returns null when there's nothing to continue: a finished range,
     * nothing loaded, an intro for a queue never announced, or a queue that can't be named.
     *
     * MUST run on the main thread: the handover and the player's index have to be read as one step,
     * or a verse ending in between would leave the brain a verse behind.
     */
    @androidx.media3.common.util.UnstableApi
    fun handLiveSessionToBrain(): LiveSession? {
        val p = player ?: return null
        if (!p.isResumable()) return null
        val started = pendingQueueStart < 0
        if (started && p.isPlayingIntro()) return null
        val urls = loadPersistedQueue()?.first ?: emptyList()
        val verses = RafeeqAudioUrls.queueVerseKeys(
            prefs.getString(KEY_QUEUE_VERSES, "") ?: "",
            prefs.getInt(KEY_QUEUE_SURA, 0),
            urls,
        ) ?: return null
        val index = if (started) p.currentIndex() else pendingQueueStart
        if (index !in verses.indices) return null

        jsDriving = true
        nativeColdStartSura = 0
        brainQueueIndex = index
        p.detachColdList()

        return LiveSession(
            verses = verses,
            index = index,
            positionMs = if (started) p.currentPositionMs() else 0L,
            playing = p.isPlaying(),
            // The persisted URLs ARE this reciter.
            reciter = persistedReciter().ifEmpty { currentReciter },
            rangeRemainingPasses = brainRangeRemainingPasses,
            versePlays = p.versePlays(),
            versePlay = if (started) p.versePlay() else 1,
            repeatPageActive = repeatPageActive,
            speed = currentSpeed,
            started = started,
            needsUrls = urls.isEmpty(),
        )
    }

    @androidx.media3.common.util.UnstableApi
    fun nativePlay() { requestAudioFocus(); player?.play() }
    @androidx.media3.common.util.UnstableApi
    fun nativePause() { resumeOnFocusGain = false; cancelBrainWatchdog(); player?.pause() }
    /** The brain ended the session (stop button, or the range finished). Unlike a pause, nothing is
     *  left to resume, to hand to a reopened app, or to start if the app is closed now. */
    @androidx.media3.common.util.UnstableApi
    fun nativeStop() {
        resumeOnFocusGain = false
        pendingQueueStart = -1
        cancelBrainWatchdog()
        player?.stop()
    }
    @androidx.media3.common.util.UnstableApi
    fun nativeSeek(positionMs: Long) { player?.seekTo(positionMs) }
    @androidx.media3.common.util.UnstableApi
    fun nativeSetSpeed(speed: Float) {
        currentSpeed = speed
        player?.setPlaybackSpeed(speed)
    }
    /** Apply a silence-after-verse setting [saveVerseGap] stored. */
    @androidx.media3.common.util.UnstableApi
    fun nativeSetVerseGap(ms: Long) { player?.setVerseGap(ms) }

    /**
     * Cold-start play: JS is not driving yet. Start the persisted flat queue directly
     * so the car has sound immediately, then wake the WebView in the background so the
     * brain can take over with full repeat/range logic.
     */
    @androidx.media3.common.util.UnstableApi
    private fun coldStartPlay() {
        pendingQueueStart = -1
        val persisted = loadPersistedQueue()
        if (persisted != null) {
            val (urls, idx, title) = persisted
            Log.d("RafeeqMedia", "coldStartPlay: starting persisted queue size=${urls.size} idx=$idx")
            requestAudioFocus()
            jsDriving = false
            // Only a COMPLETE single surah may roll into the next one. A persisted partial range
            // (page / hizb / rub) must stay bounded — otherwise a play after the range finished
            // (e.g. the head unit's auto-resume) replays the rest of the page and then continues
            // into the next surah (page 61 → An-Nisa).
            val persistedSura = prefs.getInt(KEY_QUEUE_SURA, 0)
            nativeRangeBounded = persistedSura <= 0 ||
                urls.size != (RafeeqAudioUrls.SURAH_VERSE_COUNTS[persistedSura] ?: -1)
            // Restore the persisted reciter UNCONDITIONALLY (the persisted URLs ARE this reciter, so
            // it must win over any folder the user merely browsed and over an empty currentReciter
            // after a service restart). This is what stops the phone app switching reciter on open,
            // and makes the duration fetch below use the right reciter instead of the default.
            val savedReciter = persistedReciter()
            if (savedReciter.isNotEmpty()) currentReciter = savedReciter
            // Restore the page-nav state for the persisted surah so the prev/next-page +
            // repeat-page buttons appear on this resume path too (not just on a fresh surah
            // selection). Without this, pageMarkers stays empty and the buttons don't show.
            val sura = prefs.getInt(KEY_QUEUE_SURA, 0)
            if (sura > 0) {
                nativeColdStartSura = sura
                pageMarkers = RafeeqAudioUrls.pageMarkersForSurah(sura)
                    .map { PageMarker(it.first, it.second) }
                currentPage = RafeeqAudioUrls.estimatePageForVerse(sura, idx + 1)
                repeatPageActive = false
                player?.setColdRepeatRange(-1, -1)
                nativeVerseDurationsMs.clear()
                nativeVerseStartMs.clear()
                nativeRangeTotalMs = 0L
                fetchNativeRangeTotal(currentReciter.ifEmpty { RafeeqAudioUrls.DEFAULT_RECITER }, sura)
            }
            player?.loadList(urls, idx, playWhenReady = true)
            updateTitleMetadata(title)
            // Tell the brain which index ExoPlayer is already playing so it adopts that
            // position on handoff instead of restarting the queue from the beginning.
            dispatchCarEvent("play", aya = idx)
        } else {
            // Nothing played yet on this install (no persisted queue). Build Al-Fatiha's
            // public CDN URLs NATIVELY and play — no WebView wake needed (OEMs like MIUI
            // block that from a background service). The brain can still adopt later.
            Log.d("RafeeqMedia", "coldStartPlay: no persisted queue, native Al-Fatiha")
            val reciter = currentReciter.ifEmpty { RafeeqAudioUrls.DEFAULT_RECITER }
            val urls = RafeeqAudioUrls.buildSurahUrls(reciter, 1)
            if (urls.isNotEmpty()) {
                requestAudioFocus()
                jsDriving = false
                val title = surahTitle(1)
                nativeColdStartSura = 1
                persistQueue(urls, 0, title, sura = 1, reciter = reciter)
                player?.loadList(urls, 0, playWhenReady = true)
                updateTitleMetadata(title)
                dispatchCarEvent("play", aya = 0)
            } else {
                // Should never happen (Al-Fatiha is always resolvable); fall back to wake.
                dispatchCarEvent("play")
            }
        }
    }

    /**
     * Take over playback NATIVELY after the JS brain went away or froze (app closed/terminated, or
     * the WebView suspended behind a locked screen) while audio was JS-driven. Rebuilds the CURRENT
     * surah's verse URLs and continues from the next verse, so ExoPlayer self-advances with no
     * brain — this is what lets playback keep going after the phone is locked / the app is swiped
     * away (Spotify/Anghami behavior).
     *
     * IMPORTANT: it resumes from the surah/aya the brain was ACTUALLY playing (brainSura/brainAya
     * from updateState), NOT the persisted queue — the persisted queue only records where playback
     * STARTED, so relying on it could switch to the wrong surah mid-page when the phone locks.
     * `nextIndexHint` (the ended cold index + 1) is only a fallback when we have no live brain verse.
     */
    @androidx.media3.common.util.UnstableApi
    private fun fallbackToNativeAdvance(nextIndexHint: Int) {
        // The persisted queue IS the selected range (its verses, in order). Continue THAT range —
        // this is the only way to respect a partial range (page / hizb / rub). Playing the whole
        // surah would overrun the range ("jumps far away from what I added").
        val urls = loadPersistedQueue()?.first ?: return
        if (urls.isEmpty()) return

        // Where are we within the range? Prefer the brain's live queue index; else fall back to
        // the ended cold index (they're the same numbering when native is walking the queue).
        // A queue that hasn't reached its first verse starts where it was announced to start: the
        // track that just ended is its bismillah or the previous queue.
        val curIdx = if (brainQueueIndex >= 0) brainQueueIndex else nextIndexHint - 1

        // The verse that just ended still has repeats left. Only when it is the player's verse: the
        // brain may already have moved on to one that never loaded, or an announced queue waits.
        val endedVersePlay = player?.versePlay() ?: 1
        if (pendingQueueStart < 0 && curIdx in urls.indices && curIdx == nextIndexHint - 1 &&
            RafeeqVerseRepeat.playsAgain(endedVersePlay, player?.versePlays() ?: 1)
        ) {
            takeOverNativelyAt(curIdx, pageAya = brainAya, playWhenReady = true, versePlay = endedVersePlay + 1)
            return
        }

        var nextIdx = if (pendingQueueStart >= 0) pendingQueueStart else curIdx + 1
        pendingQueueStart = -1

        if (nextIdx >= urls.size) {
            // Reached the END of the selected range on the very first stalled boundary. Decide
            // loop / count-down / stop exactly like a subsequent range end (see onRangeEnded).
            if (!shouldLoopRangeAtEnd()) {
                Log.d("RafeeqMedia", "fallback: range finished — stop")
                player?.pause()
                finishBoundedRange()
                return
            }
            nextIdx = 0 // loop the range from its first verse
        }

        takeOverNativelyAt(nextIdx, pageAya = brainAya, playWhenReady = true)
    }

    /**
     * Apply a car / notification seek without the brain: resolve the range position to a verse and
     * an offset, then seek in place, jump within the cold list, or (brain frozen) take over from the
     * target verse. The brain adopts native's verse and offset when it wakes (syncFromNative).
     */
    @androidx.media3.common.util.UnstableApi
    private fun seekNatively(pos: Long) {
        val p = player ?: return
        // A queue still waiting for its first verse (bismillah, or the old queue playing): there's
        // no position in it to seek to yet.
        if (pendingQueueStart >= 0 || p.isPlayingIntro()) return
        val starts = seekVerseStarts() ?: run {
            Log.w("RafeeqMedia", "seek: verse durations unknown, ignoring seek to $pos")
            return
        }
        val target = RafeeqSeek.locate(starts, pos)
        // A verse that just ended while the brain is asked for the next one isn't "paused".
        val playing = p.isPlaying() || brainWatchdog != null
        Log.d("RafeeqMedia", "seek: $pos -> verse ${target.index} + ${target.offsetMs}ms (jsDriving=$jsDriving)")
        when {
            jsDriving && target.index == brainQueueIndex -> p.seekInCurrentVerse(target.offsetMs)
            jsDriving -> {
                // Another verse: the frozen brain can't load it, so native takes over from it.
                // A verse-end waiting on the brain is settled by this; its late ack is stale.
                if (brainWatchdog != null) {
                    cancelBrainWatchdog()
                    nativeHandledThisEnd = true
                }
                if (!takeOverNativelyAt(target.index, pageAya = persistedVerseAya(target.index), playWhenReady = playing)) return
                p.seekTo(target.offsetMs)
            }
            target.index == p.currentIndex() -> p.seekInCurrentVerse(target.offsetMs)
            else -> {
                nativeSkipToIndex(target.index)
                p.seekTo(target.offsetMs)
            }
        }
        // Show the seek target now; the next position tick continues from it.
        publishPlaybackState(playing, pos, derivePage = false)
    }

    /** Verse starts to resolve a seek with: the brain's exact durations, else (native driving) the
     *  native estimate the bar itself is drawn from. Null when there's nothing to place verses by. */
    @androidx.media3.common.util.UnstableApi
    private fun seekVerseStarts(): LongArray? {
        rangeVerseStarts()?.let { return it }
        if (jsDriving) return null
        if (nativeVerseDurationsMs.isEmpty() && nativeVerseStartMs.isEmpty()) return null
        val count = loadPersistedQueue()?.first?.size ?: return null
        var prev = 0L
        return LongArray(count) { i -> maxOf(prev, nativeElapsedBeforeIndex(i)).also { prev = it } }
    }

    /** The aya of verse [index] of the persisted range, or 0 if it can't be named. */
    private fun persistedVerseAya(index: Int): Int {
        val keys = RafeeqAudioUrls.queueVerseKeys(
            prefs.getString(KEY_QUEUE_VERSES, "") ?: "",
            prefs.getInt(KEY_QUEUE_SURA, 0),
            loadPersistedQueue()?.first ?: emptyList(),
        ) ?: return 0
        return keys.getOrNull(index)?.substringAfter(':')?.toIntOrNull() ?: 0
    }

    /**
     * Native becomes the driver of the persisted range from verse [nextIdx] (the brain can't feed
     * verses: frozen or gone). [pageAya] is the aya whose page the page buttons show (0 = keep).
     * [versePlay] is which play of that verse this is, from 1.
     * Returns false if [nextIdx] isn't in the range.
     */
    @androidx.media3.common.util.UnstableApi
    private fun takeOverNativelyAt(nextIdx: Int, pageAya: Int, playWhenReady: Boolean, versePlay: Int = 1): Boolean {
        val (urls, _, title) = loadPersistedQueue() ?: return false
        if (nextIdx !in urls.indices) return false

        jsDriving = false
        // This is a BOUNDED range (the selected page/hizb/rub) — don't let it roll into the next
        // surah when it ends. Only whole-surah cold starts clear this.
        nativeRangeBounded = true
        // Restore page-nav so the notification's page buttons keep working. Do NOT re-fetch the
        // whole-chapter duration here — the brain already set the RANGE total (range-relative) in
        // the notification metadata; fetching the chapter total would wrongly show the FULL surah
        // duration for a partial range. We keep lastMetaDurationMs as-is.
        val sura = prefs.getInt(KEY_QUEUE_SURA, 0)
        if (sura > 0) {
            nativeColdStartSura = sura
            // Keep the brain's RANGE-scoped page markers (set via updateState) — do NOT replace
            // them with the whole surah's pages, which would show pages outside the selected range.
            if (pageAya > 0) currentPage = RafeeqAudioUrls.estimatePageForVerse(sura, pageAya)
        }

        // Keep the live position in sync so a later handoff (unlock) adopts the right spot, and
        // so a subsequent stall continues correctly.
        brainQueueIndex = nextIdx

        // Bound ExoPlayer's self-advance. IMPORTANT: only an INFINITE loop uses the player's own
        // repeat range (efficient, no per-lap callback). A FINITE Nx range must NOT — the player
        // would loop forever — so we leave it unbounded and count the laps in onColdListEnded.
        //  - repeat-page on            → loop just the current page (narrowest).
        //  - else infinite range loop  → loop the whole range [0, last] in the player.
        //  - else (finite Nx / once)   → no player loop; onColdListEnded counts down / stops.
        if (repeatPageActive && sura > 0) updateNativeRepeatPageRange()
        else if (brainRangeLoops && brainRangeRemainingPasses < 0) player?.setColdRepeatRange(0, urls.lastIndex)
        else player?.setColdRepeatRange(-1, -1)

        requestAudioFocus()
        prefs.edit().putInt(KEY_QUEUE_INDEX, nextIdx).apply()
        player?.loadList(urls, nextIdx, playWhenReady, versePlay)
        updateTitleMetadata(title)
        return true
    }

    /**
     * Decide whether a BOUNDED range should loop again now that it hit its end, decrementing the
     * finite pass counter as a side effect. Returns true to loop (replay from verse 1), false to
     * stop. Mirrors the JS brain's range-repeat: "loop" is infinite; a finite Nx stops once the
     * remaining-pass count reaches 0.
     */
    private fun shouldLoopRangeAtEnd(): Boolean {
        // Infinite loop (rangeLoops with no finite count) → always loop.
        if (brainRangeLoops && brainRangeRemainingPasses < 0) return true
        // Finite Nx: one pass just completed. Decrement; loop only if passes still remain.
        if (brainRangeRemainingPasses > 0) {
            brainRangeRemainingPasses -= 1
            return brainRangeRemainingPasses > 0
        }
        // Play-once (or count exhausted) → stop.
        return false
    }

    /**
     * A bounded range played its last pass. Rewind the persisted queue to its first verse (so a
     * later deliberate play replays the range from the top, not its tail) and re-arm the
     * auto-resume guard: head units often fire onPlay() as soon as the session goes idle, and that
     * must not resurrect the range the user just finished.
     */
    private fun finishBoundedRange() {
        resumeOnFocusGain = false
        userInteracted = false
        prefs.edit().putInt(KEY_QUEUE_INDEX, 0).apply()
    }

    /** Reload the persisted bounded range from its first verse (a range loop lap). Used by the
     *  finite-Nx path, where the player has no internal repeat range so the service drives each
     *  lap and can stop at the exact count. */
    @androidx.media3.common.util.UnstableApi
    private fun replayBoundedRangeFromStart() {
        val persisted = loadPersistedQueue() ?: return
        val (urls, _, title) = persisted
        if (urls.isEmpty()) return
        brainQueueIndex = 0
        prefs.edit().putInt(KEY_QUEUE_INDEX, 0).apply()
        player?.setColdRepeatRange(-1, -1) // finite: no internal loop; we drive each lap
        player?.loadList(urls, 0, playWhenReady = true)
        updateTitleMetadata(title)
    }

    /**
     * Arm the brain-stall watchdog after asking the JS brain to feed verse [nextIndex]. If the
     * brain loads it in time, loadNativeTrack() cancels this. If not (WebView frozen behind a
     * locked screen / backgrounded), the watchdog self-advances natively so playback continues.
     */
    @androidx.media3.common.util.UnstableApi
    private fun armBrainWatchdog(nextIndex: Int) {
        cancelBrainWatchdog()
        // Fresh boundary: assume no ack until the brain sends one.
        brainAckedThisEnd = false
        nativeHandledThisEnd = false
        val wd = Runnable {
            brainWatchdog = null
            // If the brain ACKED, it's alive and simply resolving the next verse (a slow download
            // can exceed this short timeout). Don't self-advance now — that would fight the brain and
            // jump to a different range. But don't give up entirely either: a hung fetch (flaky data,
            // no error) would otherwise stall forever. Re-arm ONCE with a long grace window; if even
            // that expires with no verse loaded, native rescues playback (same position/range).
            if (brainAckedThisEnd) {
                Log.d("RafeeqMedia", "brainWatchdog: brain acked (alive, slow verse) — extending grace window")
                val ext = Runnable {
                    brainWatchdog = null
                    if (jsDriving && player?.isPlaying() != true) {
                        Log.d("RafeeqMedia", "brainWatchdog(extended): brain acked but never loaded — native rescue to $nextIndex")
                        nativeHandledThisEnd = true
                        fallbackToNativeAdvance(nextIndex)
                    }
                }
                brainWatchdog = ext
                mainHandler.postDelayed(ext, BRAIN_STALL_EXTENDED_MS)
                return@Runnable
            }
            if (jsDriving && player?.isPlaying() != true) {
                Log.d("RafeeqMedia", "brainWatchdog: brain didn't respond, native self-advance to $nextIndex")
                nativeHandledThisEnd = true
                fallbackToNativeAdvance(nextIndex)
            }
        }
        brainWatchdog = wd
        mainHandler.postDelayed(wd, BRAIN_STALL_TIMEOUT_MS)
    }

    private fun cancelBrainWatchdog() {
        brainWatchdog?.let { mainHandler.removeCallbacks(it) }
        brainWatchdog = null
    }

    /**
     * The brain acknowledged (synchronously) that it received the verse-end and is alive. Mark it
     * so the watchdog won't self-advance while the brain resolves a slow (uncached) next verse.
     * If the brain's `loadNativeTrack` lands first, cancelBrainWatchdog() already handled it; this
     * covers the window where the ack arrives before the URL is ready.
     *
     * Returns true when the ack is STALE: the brain was frozen and the watchdog already handled this
     * verse-end natively (continued or finished the range), so the brain must not act on it.
     */
    fun onBrainAckTrackEnded(): Boolean {
        if (nativeHandledThisEnd) return true
        brainAckedThisEnd = true
        return false
    }

    /**
     * Fetch the exact whole-surah duration (ms) for the native cold-start duration bar, on a
     * background thread (network). On success, set nativeRangeTotalMs and push the duration
     * into the session metadata so the bar gets its fixed scale. No-op if QF isn't configured.
     */
    @androidx.media3.common.util.UnstableApi
    private fun fetchNativeRangeTotal(reciter: String, sura: Int) {
        nativeDurationExecutor.execute {
            val totalMs = RafeeqQfApi.fetchChapterDurationMs(reciter, sura)
            if (totalMs > 0 && nativeColdStartSura == sura) {
                nativeRangeTotalMs = totalMs
                // setMetadata must run on the main thread.
                mainHandler.post {
                    if (nativeColdStartSura == sura) {
                        lastMetaDurationMs = totalMs
                        if (lastMetaTitle == null) lastMetaTitle = surahTitle(sura)
                        pushMetadata()
                        publishPlaybackState(player?.isPlaying() == true, nativeCumulativePositionMs())
                    }
                }
            }
        }
    }

    /** Exact verse-start positions (ms on the surah timeline) learned from the timestamp
     *  endpoint, keyed by cold-list index (== aya-1). Used to publish an ACCURATE landing
     *  position after a page jump instead of the averaged estimate (which overshoots). */
    private val nativeVerseStartMs = HashMap<Int, Long>()

    /**
     * After a page jump lands on `aya`, fetch that verse's EXACT start on the surah timeline
     * (timestamp_from) off-thread and re-publish the corrected bar position — but only if the
     * player is still on that verse (the user didn't jump again meanwhile). This fixes the
     * inaccurate landing time (e.g. Taha's last page showing ~32:00 instead of ~27:07).
     */
    @androidx.media3.common.util.UnstableApi
    private fun correctNativeJumpPosition(aya: Int) {
        val sura = nativeColdStartSura
        if (sura <= 0 || aya <= 0) return
        // The brain's durations already place every verse of the range exactly.
        if (rangeVerseStarts() != null) return
        val idx = aya - 1
        // Use a cached exact start if we already have it.
        nativeVerseStartMs[idx]?.let { exact ->
            if (player?.currentIndex() == idx) publishPlaybackState(player?.isPlaying() == true, exact, derivePage = false)
            return
        }
        val reciter = currentReciter.ifEmpty { RafeeqAudioUrls.DEFAULT_RECITER }
        nativeDurationExecutor.execute {
            val start = RafeeqQfApi.fetchVerseStartMs(reciter, sura, aya)
            if (start >= 0) {
                mainHandler.post {
                    nativeVerseStartMs[idx] = start
                    // Only apply if still on the same surah and verse (no later jump/advance).
                    if (nativeColdStartSura == sura && player?.currentIndex() == idx) {
                        publishPlaybackState(player?.isPlaying() == true, start, derivePage = false)
                    }
                }
            }
        }
    }

    /** Recompute the cold-list index range of the page being looped (native repeat-page).
     *  Cleared when repeat is off. Page = the verses whose Mushaf page == currentPage. */
    /** Skip the native cold list to a verse index, keeping the page + repeat range in sync.
     *  When repeat-page is on and the skip crosses a page boundary, the loop range must follow
     *  the verse we land on (otherwise the old page's range would still loop). Sets the new
     *  page's range and jumps atomically so the self-advance can't use a stale range. */
    @androidx.media3.common.util.UnstableApi
    private fun nativeSkipToIndex(index: Int) {
        if (index < 0) return
        if (nativeColdStartSura > 0) {
            val newPage = RafeeqAudioUrls.estimatePageForVerse(nativeColdStartSura, index + 1)
            if (newPage > 0) currentPage = newPage
        }
        if (repeatPageActive && nativeColdStartSura > 0) {
            val (rf, rl) = nativePageIndexRange(currentPage)
            nativeRepeatPageFirst = rf
            nativeRepeatPageLast = rl
            player?.jumpToColdIndexWithRange(index, rf, rl)
        } else {
            player?.jumpToColdIndex(index)
        }
    }

    /** The cold-list index range [first, last] of all verses on `page` of the current native
     *  surah (inclusive). (-1,-1) if none. cold-list index == aya-1. */
    private fun nativePageIndexRange(page: Int): Pair<Int, Int> {
        if (nativeColdStartSura <= 0) return -1 to -1
        val count = RafeeqAudioUrls.SURAH_VERSE_COUNTS[nativeColdStartSura] ?: return -1 to -1
        var first = -1
        var last = -1
        for (aya in 1..count) {
            val p = RafeeqAudioUrls.estimatePageForVerse(nativeColdStartSura, aya)
            if (p == page) {
                if (first == -1) first = aya - 1
                last = aya - 1
            } else if (first != -1) {
                break
            }
        }
        return first to last
    }

    @androidx.media3.common.util.UnstableApi
    private fun updateNativeRepeatPageRange() {
        if (!repeatPageActive || nativeColdStartSura <= 0) {
            nativeRepeatPageFirst = -1
            nativeRepeatPageLast = -1
            player?.setColdRepeatRange(-1, -1)
            return
        }
        val (first, last) = nativePageIndexRange(currentPage)
        nativeRepeatPageFirst = first
        nativeRepeatPageLast = last
        player?.setColdRepeatRange(first, last)
    }

    /** Cumulative range position (ms) for native cold start = sum of the verses BEFORE the
     *  current one + the current verse's position. Verses we've already played have exact
     *  durations; for not-yet-played verses (e.g. after a forward page jump) we estimate with
     *  the average known verse duration so the bar lands at roughly the right spot, then
     *  self-corrects as real durations arrive. */
    @androidx.media3.common.util.UnstableApi
    private fun nativeCumulativePositionMs(): Long {
        val idx = player?.currentIndex() ?: 0
        return nativeElapsedBeforeIndex(idx) + (player?.currentPositionMs() ?: 0L)
    }

    /** Sum of verse durations BEFORE cold-list index `idx`. Prefers the EXACT verse start
     *  (timestamp_from of verse idx == the elapsed time before it) when we've learned it from the
     *  timestamp endpoint; otherwise falls back to summing exact-where-known per-verse durations
     *  and an average estimate for the rest. Used to seed the bar on a page jump before the new
     *  verse's position ticks arrive. */
    private fun nativeElapsedBeforeIndex(idx: Int): Long {
        // Exact: the brain's durations for this range, which is also what its bar showed.
        rangeVerseStarts()?.let { if (idx in it.indices) return it[idx] }
        // Exact: timestamp_from of verse `idx` is precisely the cumulative time before it.
        nativeVerseStartMs[idx]?.let { return it }
        val known = nativeVerseDurationsMs.values
        val avg = if (known.isNotEmpty()) known.sum() / known.size else 0L
        var elapsed = 0L
        for (i in 0 until idx) elapsed += nativeVerseDurationsMs[i] ?: avg
        return elapsed
    }

    private val mainHandler = android.os.Handler(android.os.Looper.getMainLooper())

    private fun updateTitleMetadata(title: String) {
        // Skip if the title is unchanged. loadNativeTrack() calls this for EVERY verse, and
        // re-setting metadata (a) drops METADATA_KEY_DURATION to 0 — collapsing the
        // notification progress bar until the next updateState restores it — and (b) makes
        // Android reinitialise the bar. Both show up as the bar "resetting" at each verse.
        if (title == lastMetaTitle) return
        lastMetaTitle = title
        // Keeps the last known duration, so the bar keeps its scale across the title change.
        pushMetadata()
    }

    /** Send the session metadata: the title, the range duration that scales the progress bar, and
     *  the current page as the line under the title (the car and the phone's media card show it). */
    private fun pushMetadata() {
        lastMetaPage = currentPage
        val b = MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, lastMetaTitle ?: "")
            .putLong(
                MediaMetadataCompat.METADATA_KEY_DURATION,
                if (lastMetaDurationMs >= 0) lastMetaDurationMs else 0L,
            )
        RafeeqCarEvents.pageSubtitle(currentPage, appArabic())?.let {
            b.putString(MediaMetadataCompat.METADATA_KEY_DISPLAY_SUBTITLE, it)
            b.putString(MediaMetadataCompat.METADATA_KEY_ARTIST, it)
        }
        session.setMetadata(b.build())
    }

    /** Resend the metadata when playback reached another page. Only once some has been sent: before
     *  the first playback the session has none, so Android Auto opens on the browse list. */
    private fun syncPageSubtitle() {
        if (lastMetaTitle != null && currentPage != lastMetaPage) pushMetadata()
    }

    /**
     * Publish a PlaybackState that ALWAYS re-applies the current custom actions (page-nav,
     * replay). Used by the per-second position ticks and play/pause changes so they never
     * wipe out the page buttons that updateState added.
     */
    @androidx.media3.common.util.UnstableApi
    private fun publishPlaybackState(playing: Boolean, positionMs: Long, derivePage: Boolean = true) {
        // On the native cold-start path (no JS brain), keep the page-nav buttons live: derive
        // the current page from the player's track index (list index i == aya i+1) and rebuild
        // the custom actions so prev/next-page highlight the right page as playback advances.
        // `derivePage=false` right after a page jump (the jump already set currentPage and the
        // async player index isn't settled yet).
        if (nativeColdStartSura > 0) {
            if (derivePage) {
                val idx = player?.currentIndex() ?: 0
                val aya = idx + 1
                val page = RafeeqAudioUrls.estimatePageForVerse(nativeColdStartSura, aya)
                if (page > 0 && page != currentPage) currentPage = page
            }
            currentCustomActions = buildPageCustomActions()
        }
        val st = if (playing) PlaybackStateCompat.STATE_PLAYING else PlaybackStateCompat.STATE_PAUSED
        val sb = PlaybackStateCompat.Builder()
            .setActions(TRANSPORT_ACTIONS)
            .setState(st, positionMs, if (playing) 1f else 0f)
        currentCustomActions.forEach { sb.addCustomAction(it) }
        session.setPlaybackState(sb.build())
        syncPageSubtitle()
    }

    /**
     * Build the speed + prev-page / next-page / replay-page custom actions from the current
     * currentSpeed + pageMarkers + currentPage + repeatPageActive. The SPEED button always appears
     * and is FIRST (so Android Auto's small custom-action budget never truncates it); the page trio
     * only appears when the surah spans more than one page. Shared by updateState (JS-driven) and
     * the native cold-start path so the buttons appear in both — no-op slots keep positions fixed.
     */
    private fun buildPageCustomActions(): List<PlaybackStateCompat.CustomAction> {
        val actions = mutableListOf<PlaybackStateCompat.CustomAction>()
        // Speed button FIRST so it's guaranteed visible even where a head unit caps the custom-
        // action row (~3–4). Icon is a speedometer whose needle points at the CURRENT speed
        // (speedIcon), and the label shows it as text ("1x".."2x") — some cars hide custom-action
        // labels and show only the icon, so the needle is what tells the driver the speed there.
        // onCustomAction matches by action id (SPEED_ACTION_PREFIX), not position.
        //
        // CAR ONLY. Android 13+ builds the phone's media notification from these custom actions
        // rather than from buildNotification()'s NotificationCompat actions, so a speed button in
        // slot 0 evicted the prev-page / next-page buttons from the phone's visible slots. Speed
        // stays settable in-app on the phone; here it appears only while projecting to a car.
        if (carConnected) {
            actions.add(
                PlaybackStateCompat.CustomAction.Builder(
                    SPEED_ACTION_PREFIX + speedLabel(currentSpeed), speedLabel(currentSpeed), speedIcon(currentSpeed)
                ).build()
            )
        }
        if (pageMarkers.size > 1) {
            val currentIdx = pageMarkers.indexOfFirst { it.page == currentPage }
                .let { if (it < 0) pageMarkers.indexOfFirst { it.page >= currentPage }.let { i -> if (i < 0) pageMarkers.lastIndex else i } else it }

            val prevMarker = if (currentIdx > 0) pageMarkers[currentIdx - 1] else null
            val nextMarker = if (currentIdx < pageMarkers.lastIndex) pageMarkers[currentIdx + 1] else null
            val currentMarker = if (currentIdx >= 0 && currentIdx <= pageMarkers.lastIndex) pageMarkers[currentIdx] else null

            // Icons only on screen; the names are what screen readers say, and a CustomAction
            // must have one. No page numbers in them.
            val strings = appStrings()
            val prevPageName = strings.getString(R.string.media_prev_page)
            val nextPageName = strings.getString(R.string.media_next_page)
            val repeatPageName = strings.getString(R.string.media_repeat_page)

            // Slot 0 — prev-page (no-op when on the first page). Uses the built-in fast-rewind
            // (double chevron ◀◀) so it's visually distinct from the single-triangle prev-VERSE
            // skip, and renders reliably in Android Auto (custom vectors hit AA's icon cache).
            actions.add(
                if (prevMarker != null)
                    PlaybackStateCompat.CustomAction.Builder("prevPage", prevPageName, android.R.drawable.ic_media_rew)
                        .setExtras(Bundle().apply { putInt("aya", prevMarker.aya); putInt("page", prevMarker.page) }).build()
                else
                    PlaybackStateCompat.CustomAction.Builder("prevPage_noop", prevPageName, android.R.drawable.ic_media_rew).build()
            )
            // Slot 1 — next-page (no-op when on the last page)
            actions.add(
                if (nextMarker != null)
                    PlaybackStateCompat.CustomAction.Builder("nextPage", nextPageName, android.R.drawable.ic_media_ff)
                        .setExtras(Bundle().apply { putInt("aya", nextMarker.aya); putInt("page", nextMarker.page) }).build()
                else
                    PlaybackStateCompat.CustomAction.Builder("nextPage_noop", nextPageName, android.R.drawable.ic_media_ff).build()
            )
            // Slot 2 — replay-page toggle
            val replayIcon = if (repeatPageActive) R.drawable.ic_repeat_page_active else R.drawable.ic_repeat_page
            actions.add(
                if (currentMarker != null)
                    PlaybackStateCompat.CustomAction.Builder("replayPage", repeatPageName, replayIcon)
                        .setExtras(Bundle().apply { putInt("aya", currentMarker.aya); putInt("page", currentMarker.page) }).build()
                else
                    PlaybackStateCompat.CustomAction.Builder("replayPage_noop", repeatPageName, R.drawable.ic_repeat_page).build()
            )
        }
        return actions
    }

    /**
     * Re-read whether the phone is projecting to a car and, when that changed, republish the
     * action row so the speed button appears in the car and leaves the phone notification. An
     * unreadable provider (Auto not installed) counts as not connected.
     */
    private fun refreshCarConnection() {
        val connected = try {
            contentResolver.query(CAR_CONNECTION_URI, arrayOf(CAR_CONNECTION_STATE), null, null, null)
                ?.use { c -> c.moveToFirst() && c.getInt(c.getColumnIndexOrThrow(CAR_CONNECTION_STATE)) != 0 }
                ?: false
        } catch (e: Exception) {
            Log.w("RafeeqMedia", "car connection query failed: ${e.message}")
            false
        }
        Log.d("RafeeqMedia", "refreshCarConnection: connected=$connected")
        if (connected == carConnected) return
        carConnected = connected
        currentCustomActions = buildPageCustomActions()
        session.controller.playbackState?.let { st ->
            val sb = PlaybackStateCompat.Builder()
                .setActions(TRANSPORT_ACTIONS)
                .setState(st.state, st.position, st.playbackSpeed)
            currentCustomActions.forEach { sb.addCustomAction(it) }
            session.setPlaybackState(sb.build())
        }
    }

    private fun requestAudioFocus() {
        if (hasAudioFocus) return
        val result = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val attrs = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build()
            val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(attrs)
                .setAcceptsDelayedFocusGain(true)
                .setOnAudioFocusChangeListener { focusChange ->
                    when (focusChange) {
                        AudioManager.AUDIOFOCUS_LOSS -> {
                            // Permanent loss (e.g. another app takes over): pause via JS so
                            // the in-app play/pause button reflects the paused state. A permanent
                            // loss is NOT a resumable interruption — never auto-resume after it.
                            hasAudioFocus = false
                            resumeOnFocusGain = false
                            player?.pause()
                            if (jsDriving) dispatchCarEvent("pause")
                        }
                        AudioManager.AUDIOFOCUS_LOSS_TRANSIENT,
                        AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {
                            // Transient loss (e.g. phone call, notification sound): pause the native
                            // player silently. Remember whether playback was ACTUALLY playing at the
                            // moment of the interruption — only then should focus-regain resume it.
                            // (If the user had already paused, or nothing was playing, a call ending
                            // must NOT start audio — this is the "restarts by itself after a call"
                            // fix.) Do NOT notify JS: this is momentary and telling JS would flip the
                            // in-app button and defeat the resume.
                            resumeOnFocusGain = player?.isPlaying() == true
                            hasAudioFocus = false
                            // Cancel any pending stall watchdog so it can't self-advance (and thus
                            // start audio) mid-call. Resume, if warranted, happens on focus GAIN.
                            cancelBrainWatchdog()
                            player?.pause()
                        }
                        AudioManager.AUDIOFOCUS_GAIN -> {
                            // Focus returned. Only resume if a transient loss interrupted playback
                            // that was actually running (resumeOnFocusGain). Otherwise stay paused —
                            // don't resurrect audio the user had stopped before the interruption.
                            hasAudioFocus = true
                            if (resumeOnFocusGain) {
                                resumeOnFocusGain = false
                                if (player?.isPlaying() == false) {
                                    player?.play()
                                }
                            }
                        }
                    }
                }
                .build()
            audioFocusRequest = req
            audioManager.requestAudioFocus(req)
        } else {
            @Suppress("DEPRECATION")
            audioManager.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN)
        }
        hasAudioFocus = (result == AudioManager.AUDIOFOCUS_REQUEST_GRANTED)
        Log.d("RafeeqMedia", "requestAudioFocus: result=$result hasAudioFocus=$hasAudioFocus")
    }

    private fun abandonAudioFocus() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            audioFocusRequest?.let { audioManager.abandonAudioFocusRequest(it) }
        } else {
            @Suppress("DEPRECATION")
            audioManager.abandonAudioFocus(null)
        }
        hasAudioFocus = false
        audioFocusRequest = null
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_JUMP_TO_PAGE) {
            val aya = intent.getIntExtra(EXTRA_AYA, -1)
            val page = intent.getIntExtra(EXTRA_PAGE, -1)
            if (aya > 0) {
                currentPage = page
                dispatchCarEvent("jumpToAya", aya = aya)
            }
        } else {
            MediaButtonReceiver.handleIntent(session, intent)
        }
        super.onStartCommand(intent, flags, startId)
        // START_STICKY so that if the system kills the process while we're a foreground media
        // service (e.g. the user swipes the app away from Recents), Android keeps/recreates the
        // service rather than tearing playback down with the Activity. This is what lets car
        // playback continue after the phone app is closed.
        return START_STICKY
    }

    // ── MediaBrowserServiceCompat ──────────────────────────────────────────────

    override fun onGetRoot(
        clientPackageName: String,
        clientUid: Int,
        rootHints: Bundle?
    ): BrowserRoot? {
        // Opt OUT of Android Auto / system playback resumption. On connect (or boot), the
        // platform probes for a resumable session by calling onGetRoot with EXTRA_RECENT=true;
        // if we return a root, it then auto-plays the last media. Returning null for that
        // probe tells the system we have nothing to resume, so connecting to the car never
        // auto-starts the last surah — playback only begins on an explicit user action.
        // Logged so that if the media card ever appears (or Auto's play button stops routing),
        // one logcat glance shows WHICH client connected — that's what the promote gate below
        // keys on.
        Log.d(
            "RafeeqMedia",
            "onGetRoot: client=$clientPackageName recent=${rootHints?.getBoolean(BrowserRoot.EXTRA_RECENT) == true}",
        )
        if (rootHints?.getBoolean(BrowserRoot.EXTRA_RECENT) == true) {
            return null
        }
        // Mark the start of a fresh browser connection. An onPlay() with no user interaction
        // since this point is an auto-resume → suppressed (see SessionCallback.onPlay).
        userInteracted = false
        // Promote to a foreground media service NOW — but ONLY for Android Auto. Doing this
        // for every browser client is what made the media card appear on a plain phone-app
        // open: opening the app pushes the content tree / playback state, which starts the
        // service and leaves an ACTIVE session advertising play actions. System media clients
        // (Bluetooth AVRCP whenever earbuds/car BT are attached, Assistant, some OEM System UI
        // media surfaces) then connect and call onGetRoot on their own, with no EXTRA_RECENT —
        // so the old unconditional promote posted a card with nothing playing. Worse,
        // `isForeground` is a one-way latch, so that one spurious promote also flipped the
        // `isPlaying || isForeground` guard in updateState() on permanently, keeping the card
        // alive for the rest of the process.
        //
        // Auto still needs the eager promote so the car's play button (→ onPlay()) is reliably
        // routed on connect, so we keep it for gearhead only. Every other client still gets a
        // real BrowserRoot — browsing works untouched; it just doesn't post a notification.
        // Non-Auto playback is unaffected: the card appears the moment audio actually starts,
        // via promoteToForeground() from onPlayingChanged / updateState.
        if (clientPackageName == ANDROID_AUTO_PKG) {
            // Re-check in case this connect beat the connection broadcast, so the car gets its
            // speed button right away rather than at the next position tick.
            refreshCarConnection()
            promoteToForeground(
                session.controller.metadata
                    ?.getString(MediaMetadataCompat.METADATA_KEY_TITLE) ?: fallbackTitle(),
                false,
            )
        }
        return BrowserRoot(ROOT_ID, null)
    }

    override fun onLoadChildren(
        parentId: String,
        result: Result<List<MediaBrowserCompat.MediaItem>>
    ) {
        when {
            parentId == ROOT_ID -> {
                // Single "Choose Reciter" folder at root — forces a list view
                // instead of Android Auto's tab-strip that appears when browsable
                // items sit directly at the root level.
                val desc = MediaDescriptionCompat.Builder()
                    .setMediaId(RECITERS_LIST_ID)
                    .setTitle("اختر القارئ")
                    .setSubtitle("Choose Reciter")
                    .build()
                val item = MediaBrowserCompat.MediaItem(
                    desc,
                    MediaBrowserCompat.MediaItem.FLAG_BROWSABLE
                )
                result.sendResult(listOf(item))
            }
            parentId == RECITERS_LIST_ID -> {
                // The user opened the reciter list — a real interaction, so a later onPlay()
                // is a genuine press, not an auto-resume.
                userInteracted = true
                if (reciters.isEmpty()) {
                    result.detach()
                    pendingReciters.add(result)
                } else {
                    result.sendResult(buildReciterItems())
                }
            }
            parentId.startsWith(RECITER_PREFIX) -> {
                userInteracted = true
                // Listing a folder must not touch what's playing: Android Auto also reloads folders
                // by itself, e.g. whenever the phone app opens and refreshes the content tree.
                if (surahs.isEmpty()) {
                    result.detach()
                    pendingSurahs[parentId] = result
                } else {
                    result.sendResult(buildSurahItems(parentId.removePrefix(RECITER_PREFIX)))
                }
            }
            else -> result.sendResult(emptyList())
        }
    }

    // ── Content tree updates from JS ───────────────────────────────────────────

    fun setReciters(list: List<ReciterItem>) {
        reciters = list
        notifyChildrenChanged(RECITERS_LIST_ID)
        val items = buildReciterItems()
        pendingReciters.forEach { it.sendResult(items) }
        pendingReciters.clear()
    }

    fun setSurahs(list: List<SurahItem>) {
        surahs = list
        reciters.forEach { notifyChildrenChanged("$RECITER_PREFIX${it.id}") }
        pendingSurahs.forEach { (parentId, result) ->
            result.sendResult(buildSurahItems(parentId.removePrefix(RECITER_PREFIX)))
        }
        pendingSurahs.clear()
    }

    private fun buildReciterItems(): List<MediaBrowserCompat.MediaItem> =
        reciters.map { reciter ->
            val desc = MediaDescriptionCompat.Builder()
                .setMediaId("$RECITER_PREFIX${reciter.id}")
                .setTitle(reciter.name)
                .build()
            MediaBrowserCompat.MediaItem(desc, MediaBrowserCompat.MediaItem.FLAG_BROWSABLE)
        }

    private fun buildSurahItems(reciter: String): List<MediaBrowserCompat.MediaItem> =
        surahs.map { surah ->
            val desc = MediaDescriptionCompat.Builder()
                .setMediaId(RafeeqCarEvents.surahMediaId(surah.number, reciter))
                .setTitle(surah.arabicName)
                .setSubtitle(surah.name)
                .build()
            MediaBrowserCompat.MediaItem(desc, MediaBrowserCompat.MediaItem.FLAG_PLAYABLE)
        }

    // ── Playback state updates from JS ─────────────────────────────────────────

    @androidx.media3.common.util.UnstableApi
    fun updateState(
        isPlaying: Boolean,
        surahName: String,
        verseKey: String,
        reciterName: String,
        positionMs: Long,
        durationMs: Long,
        newPageMarkers: List<PageMarker>?,
        newCurrentPage: Int,
        repeatPageActive: Boolean = false,
        queueIndex: Int = -1,
        queueLength: Int = 0,
        rangeLoops: Boolean = true,
        rangeRemainingPasses: Int = -1,
        versePlays: Int = 1
    ) {
        if (newPageMarkers != null) pageMarkers = newPageMarkers
        if (newCurrentPage > 0) currentPage = newCurrentPage
        this.repeatPageActive = repeatPageActive

        // Track the brain's live position WITHIN THE SELECTED RANGE so a stall fallback continues
        // the persisted range from the exact queue index and stops/loops at its end — instead of
        // running past the range into the rest of the surah (the "jumps far away" bug).
        if (queueIndex >= 0) brainQueueIndex = queueIndex
        if (queueLength > 0) brainQueueLength = queueLength
        brainRangeLoops = rangeLoops
        // Remaining full passes for a finite Nx range (-1 = loop). Lets the stall fallback stop
        // after exactly N passes even while locked.
        brainRangeRemainingPasses = rangeRemainingPasses
        // Likewise for the repeats of each verse, which the player counts when it walks the range.
        player?.setVersePlays(versePlays)

        // Track the brain's current verse so a stall fallback resumes the RIGHT surah/aya
        // (verseKey is "sura:aya"). The persisted queue only reflects the start position.
        val kp = verseKey.split(":")
        if (kp.size == 2) {
            kp[0].toIntOrNull()?.let { brainSura = it }
            kp[1].toIntOrNull()?.let { brainAya = it }
        }

        Log.d("RafeeqMedia", "updateState: isPlaying=$isPlaying surah=$surahName verse=$verseKey page=$currentPage markers=${pageMarkers.size} -> ${pageMarkers.map { "p${it.page}a${it.aya}" }} repeatPage=$repeatPageActive")

        val stateBuilder = PlaybackStateCompat.Builder()
            .setActions(TRANSPORT_ACTIONS)
            .setState(
                if (isPlaying) PlaybackStateCompat.STATE_PLAYING else PlaybackStateCompat.STATE_PAUSED,
                positionMs,
                if (isPlaying) 1f else 0f
            )

        // Build prev-page / next-page / replay custom actions from the current pageMarkers/
        // currentPage/repeatPageActive (shared with the native cold-start path).
        val actions = buildPageCustomActions()
        currentCustomActions = actions
        actions.forEach { stateBuilder.addCustomAction(it) }
        session.setPlaybackState(stateBuilder.build())

        // Only push metadata when the title, duration or page actually changed. Re-sending it on
        // every verse (with the now-fixed range duration) made Android reinitialise the
        // notification progress bar — the bar/timestamp "reset" the user saw at verse start.
        if (surahName != lastMetaTitle || durationMs != lastMetaDurationMs) {
            lastMetaTitle = surahName
            lastMetaDurationMs = durationMs
            pushMetadata()
        } else {
            syncPageSubtitle()
        }

        // Promote to foreground (and show the card) on first play; otherwise just refresh
        // the existing notification. When paused, we keep the card so transport controls
        // remain available, but we never create it before playback has started.
        if (isPlaying || isForeground) {
            promoteToForeground(surahName.ifEmpty { fallbackTitle() }, isPlaying)
        }
    }

    // ── Session & notification ──────────────────────────────────────────────────

    private fun buildMediaSession() {
        val activityIntent = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        session = MediaSessionCompat(this, "RafeeqAuto").apply {
            setSessionActivity(activityIntent)
            setCallback(SessionCallback())
            isActive = true
        }
        sessionToken = session.sessionToken
    }

    private fun buildNotification(
        title: String,
        playing: Boolean,
        markers: List<PageMarker>,
        activePage: Int
    ): Notification {
        // Icons only on screen; the labels are what screen readers say.
        val strings = appStrings()
        val playPauseAction = if (playing) {
            NotificationCompat.Action(
                android.R.drawable.ic_media_pause, strings.getString(R.string.media_pause),
                MediaButtonReceiver.buildMediaButtonPendingIntent(
                    this, PlaybackStateCompat.ACTION_PAUSE
                )
            )
        } else {
            NotificationCompat.Action(
                android.R.drawable.ic_media_play, strings.getString(R.string.media_play),
                MediaButtonReceiver.buildMediaButtonPendingIntent(
                    this, PlaybackStateCompat.ACTION_PLAY
                )
            )
        }

        val openAppIntent = PendingIntent.getActivity(
            this, 0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val largeIcon = buildLargeIcon()

        Log.d("RafeeqMedia", "buildNotification: markers=${markers.size} activePage=$activePage")

        // Compute page-nav markers.
        var prevMarker: PageMarker? = null
        var nextMarker: PageMarker? = null
        if (markers.size > 1) {
            val currentIdx = markers.indexOfFirst { it.page == activePage }
                .let { if (it < 0) markers.indexOfFirst { it.page >= activePage }.let { i -> if (i < 0) markers.lastIndex else i } else it }
            prevMarker = if (currentIdx > 0) markers[currentIdx - 1] else null
            nextMarker = if (currentIdx < markers.lastIndex) markers[currentIdx + 1] else null
        }

        // Fixed layout: [prev-page, prev-verse, play/pause, next-verse, next-page] — indices never shift.
        // prev-page and next-page are always present; when unavailable they use a no-op intent.
        // Compact view always shows indices 1,2,3 (prev-verse / play / next-verse).
        val noopIntent = PendingIntent.getBroadcast(
            this, 0,
            Intent("com.rafeeq.quranquiz.NOOP"),
            PendingIntent.FLAG_IMMUTABLE
        )

        val builder = NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(title)
            .setSmallIcon(R.drawable.ic_transparent)
            .setLargeIcon(largeIcon)
            .setContentIntent(openAppIntent)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            // Tint the media card with the home page's forest-deep background so the card
            // (and its accent) match the app's identity. setColorized asks the system to
            // use this as the card background on the media style notification.
            .setColor(HOME_BG_COLOR)
            .setColorized(true)

        // Index 0 — prev-page (disabled when no previous page)
        if (prevMarker != null) {
            val pi = PendingIntent.getService(this, 100,
                Intent(this, RafeeqMediaService::class.java).apply {
                    action = ACTION_JUMP_TO_PAGE
                    putExtra(EXTRA_AYA, prevMarker.aya)
                    putExtra(EXTRA_PAGE, prevMarker.page)
                }, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            builder.addAction(NotificationCompat.Action(android.R.drawable.ic_media_rew, strings.getString(R.string.media_prev_page), pi))
        } else {
            builder.addAction(NotificationCompat.Action(android.R.drawable.ic_media_rew, strings.getString(R.string.media_prev_page), noopIntent))
        }

        // Index 1 — prev-verse
        builder.addAction(NotificationCompat.Action(
            android.R.drawable.ic_media_previous, strings.getString(R.string.media_prev_verse),
            MediaButtonReceiver.buildMediaButtonPendingIntent(this, PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS)
        ))
        // Index 2 — play/pause
        builder.addAction(playPauseAction)
        // Index 3 — next-verse
        builder.addAction(NotificationCompat.Action(
            android.R.drawable.ic_media_next, strings.getString(R.string.media_next_verse),
            MediaButtonReceiver.buildMediaButtonPendingIntent(this, PlaybackStateCompat.ACTION_SKIP_TO_NEXT)
        ))

        // Index 4 — next-page (disabled when no next page)
        if (nextMarker != null) {
            val pi = PendingIntent.getService(this, 101,
                Intent(this, RafeeqMediaService::class.java).apply {
                    action = ACTION_JUMP_TO_PAGE
                    putExtra(EXTRA_AYA, nextMarker.aya)
                    putExtra(EXTRA_PAGE, nextMarker.page)
                }, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            builder.addAction(NotificationCompat.Action(android.R.drawable.ic_media_ff, strings.getString(R.string.media_next_page), pi))
        } else {
            builder.addAction(NotificationCompat.Action(android.R.drawable.ic_media_ff, strings.getString(R.string.media_next_page), noopIntent))
        }

        // Compact view always shows prev-verse / play / next-verse at fixed indices 1,2,3.
        builder.setStyle(
            androidx.media.app.NotificationCompat.MediaStyle()
                .setMediaSession(session.sessionToken)
                .setShowActionsInCompactView(1, 2, 3)
        )

        return builder.build()
    }

    // Composite the launcher logo onto a forest-deep tile so the media card's large icon
    // blends with the home-page-colored (colorized) card background.
    //
    // NOTE: ic_launcher is an adaptive icon (XML), which BitmapFactory.decodeResource
    // CANNOT decode (returns null → crash). We load it as a Drawable (which supports
    // adaptive/vector drawables) and render it onto the canvas instead.
    private var cachedLargeIcon: android.graphics.Bitmap? = null
    private fun buildLargeIcon(): android.graphics.Bitmap? {
        cachedLargeIcon?.let { return it }
        val drawable = try {
            androidx.core.content.ContextCompat.getDrawable(this, R.mipmap.ic_launcher)
        } catch (e: Exception) {
            null
        } ?: return null

        val size = 256
        val out = android.graphics.Bitmap.createBitmap(size, size, android.graphics.Bitmap.Config.ARGB_8888)
        val canvas = android.graphics.Canvas(out)
        canvas.drawColor(HOME_BG_COLOR)
        // Inset the logo slightly so the forest background shows as a border.
        val pad = (size * 0.12f).toInt()
        drawable.setBounds(pad, pad, size - pad, size - pad)
        drawable.draw(canvas)
        cachedLargeIcon = out
        return out
    }

    private fun createNotificationChannel() {
        AppChannels.create(this, CHANNEL_ID, NotificationManager.IMPORTANCE_LOW)
    }

    // ── SessionCallback — hardware button events → JS via plugin ──────────────

    /**
     * Dispatches a car action to the plugin.
     * If the plugin is already live (MainActivity running), delegates immediately.
     * If the plugin is null (cold launch — MainActivity not started yet), stores the
     * event in the plugin's companion pending slot and wakes MainActivity so it
     * initialises the plugin and flushes the event via jsReady().
     */
    private fun dispatchCarEvent(action: String, reciter: String? = null, surah: Int? = null, aya: Int? = null, positionMs: Long? = null, durationMs: Long? = null) {
        val plugin = RafeeqAutoPlugin.instance
        if (plugin != null) {
            plugin.sendCarEvent(action, reciter, surah, aya, positionMs, durationMs)
        } else if (RafeeqCarEvents.isBrainOnly(action)) {
            // The app is closed: there's no brain to tell, and this must not open it.
            return
        } else {
            // Plugin not loaded yet — store as pending and wake the activity.
            Log.d("RafeeqMedia", "dispatchCarEvent: plugin null, storing pending '$action' and waking MainActivity")
            RafeeqAutoPlugin.storePendingEvent(action, reciter, surah, aya, positionMs)
            val launchIntent = android.content.Intent(this, com.rafeeq.quranquiz.MainActivity::class.java).apply {
                addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK or android.content.Intent.FLAG_ACTIVITY_SINGLE_TOP)
            }
            startActivity(launchIntent)
        }
    }

    inner class SessionCallback : MediaSessionCompat.Callback() {

        @androidx.media3.common.util.UnstableApi
        override fun onPlay() {
            // Suppress auto-resume on connect. Some head units fire onPlay() after connecting
            // (ignoring the EXTRA_RECENT opt-out) to resume the last session. We never want that:
            // playback should only start from an explicit user action. So if nothing is already
            // playing and the user hasn't interacted yet in this connection (browsed a list or
            // selected a surah), treat this onPlay() as an unwanted auto-resume and ignore it.
            // A real play press always follows browsing/selecting (which sets userInteracted) or
            // resumes something already loaded.
            if (!userInteracted && player?.isPlaying() != true) {
                Log.d("RafeeqMedia", "onPlay: suppressing auto-resume (no user interaction yet)")
                return
            }
            // A real press counts as interaction so subsequent plays in this connection pass.
            userInteracted = true
            requestAudioFocus()
            if (jsDriving) {
                // JS brain is alive and owns playback — just resume the native player and
                // notify JS so its UI state stays in sync.
                player?.play()
                dispatchCarEvent("play")
            } else if (player?.isResumable() == true) {
                // A track is already loaded and merely PAUSED (native cold-start playback that
                // the user paused). Resume it in place — do NOT call coldStartPlay(), which would
                // reload the persisted queue from its start index and restart the surah from the
                // beginning. This was the pause→play "restarts from the beginning" bug.
                player?.play()
            } else {
                // Nothing loaded yet — genuine cold start: make sound NOW from the persisted
                // queue, then wake the brain.
                coldStartPlay()
            }
        }

        @androidx.media3.common.util.UnstableApi
        override fun onPause() {
            // A deliberate pause clears the resume-after-interruption flag so a later focus GAIN
            // (e.g. a call that arrives while paused) can't auto-resume what the user paused.
            resumeOnFocusGain = false
            // Also cancel any pending stall watchdog: if the user pauses right at a verse boundary,
            // the watchdog would otherwise see (jsDriving && !isPlaying) and self-advance — starting
            // audio the user just stopped.
            cancelBrainWatchdog()
            player?.pause()
            dispatchCarEvent("pause")
        }

        @androidx.media3.common.util.UnstableApi
        override fun onSkipToNext() {
            if (jsDriving) {
                // Verse/range progression lives in the JS brain — let it pick the next URL.
                dispatchCarEvent("next")
            } else {
                // Native cold start: step the cold list forward one verse.
                val idx = player?.currentIndex() ?: 0
                nativeSkipToIndex(idx + 1)
            }
        }

        @androidx.media3.common.util.UnstableApi
        override fun onSkipToPrevious() {
            if (jsDriving) {
                dispatchCarEvent("prev")
            } else {
                val idx = player?.currentIndex() ?: 0
                if (idx > 0) nativeSkipToIndex(idx - 1)
            }
        }

        @androidx.media3.common.util.UnstableApi
        override fun onStop() {
            resumeOnFocusGain = false
            cancelBrainWatchdog()
            player?.pause()
            dispatchCarEvent("stop")
        }

        @androidx.media3.common.util.UnstableApi
        override fun onSeekTo(pos: Long) {
            // `pos` is an absolute position on the RANGE timeline (cumulative across all
            // verses) because that's the duration/position we publish. ExoPlayer's own
            // timeline is only the CURRENT verse, so it must be resolved to a verse + offset
            // first. Seeking ExoPlayer to `pos` itself overshot the verse, which then just
            // ended and playback carried on: the car's "seek does nothing" bug.
            if (jsDriving && RafeeqAutoPlugin.brainResponsive()) {
                // The brain is on screen and owns progression: it maps and loads the verse.
                dispatchCarEvent("seekTo", positionMs = pos)
            } else {
                // Native is driving, or the brain is frozen (phone locked / app in the
                // background) and would only act once the phone is unlocked.
                seekNatively(pos)
            }
        }

        @androidx.media3.common.util.UnstableApi
        override fun onCustomAction(action: String?, extras: Bundle?) {
            if (action == null) return
            if (action == "prevPage" || action == "nextPage") {
                val aya = extras?.getInt("aya", -1) ?: -1
                val page = extras?.getInt("page", -1) ?: -1
                if (aya > 0) {
                    currentPage = page
                    if (jsDriving) {
                        dispatchCarEvent("jumpToAya", aya = aya)
                    } else {
                        // Native cold start: the cold list is verse 1..N at index 0..N-1, so the
                        // page's first aya maps to index aya-1. Jump AND (re)arm the repeat range
                        // for the new page ATOMICALLY so the self-advance can't loop the old page
                        // back over the jump.
                        if (repeatPageActive) {
                            val (rf, rl) = nativePageIndexRange(page)
                            nativeRepeatPageFirst = rf
                            nativeRepeatPageLast = rl
                            player?.jumpToColdIndexWithRange(aya - 1, rf, rl)
                        } else {
                            player?.jumpToColdIndex(aya - 1)
                        }
                        // Immediately reflect the jumped-to position on the bar (don't wait for
                        // the next tick) using the local estimate, then correct it with the EXACT
                        // verse start from the timestamp endpoint (the estimate uses an averaged
                        // per-verse duration that overshoots — e.g. Taha's last page landed at
                        // ~32:00 instead of the true ~27:07). jumpToColdIndex posts async, so we
                        // compute from aya-1 and skip page-derivation (currentPage set above).
                        val jumpElapsed = nativeElapsedBeforeIndex(aya - 1)
                        publishPlaybackState(true, jumpElapsed, derivePage = false)
                        correctNativeJumpPosition(aya)
                    }
                }
            }
            if (action == "replayPage") {
                val aya = extras?.getInt("aya", -1) ?: -1
                val page = extras?.getInt("page", -1) ?: -1
                if (jsDriving) {
                    if (aya > 0) {
                        currentPage = page
                        dispatchCarEvent("replayPage", aya = aya)
                    }
                } else {
                    // Native cold start: repeat the page where playback ACTUALLY is now, not
                    // the page baked into the button's extras (which can be stale if playback
                    // crossed a page boundary since the button was last rebuilt). Derive the
                    // current page from the player's track index (list index i == aya i+1).
                    if (nativeColdStartSura > 0) {
                        val idx = player?.currentIndex() ?: 0
                        currentPage = RafeeqAudioUrls.estimatePageForVerse(nativeColdStartSura, idx + 1)
                    }
                    repeatPageActive = !repeatPageActive
                    updateNativeRepeatPageRange()
                    // Rebuild the buttons so the repeat icon reflects the new on/off state.
                    currentCustomActions = buildPageCustomActions()
                    publishPlaybackState(player?.isPlaying() == true, nativeCumulativePositionMs())
                }
            }
            if (action.startsWith(SPEED_ACTION_PREFIX)) {
                // Cycle to the next speed and apply it to the native player right away (works in
                // both modes — ExoPlayer is the output whether or not the brain is driving).
                nativeSetSpeed(nextSpeedInCycle())
                savePlaybackSpeed(this@RafeeqMediaService, currentSpeed)
                // Tell the JS brain so the in-app playback rate + settings follow the car change.
                // (When JS isn't alive this simply no-ops; native already applied and saved the speed.)
                dispatchCarEvent("setSpeed", positionMs = (currentSpeed * 1000f).toLong())
                // Rebuild the buttons so the speed label + gauge needle update immediately, and republish.
                currentCustomActions = buildPageCustomActions()
                if (jsDriving) {
                    // JS owns position/duration while driving; just refresh the actions on the
                    // current state (a full updateState will follow from the brain).
                    val cur = session.controller.playbackState
                    val pos = cur?.position ?: 0L
                    val playing = player?.isPlaying() == true
                    val sb = PlaybackStateCompat.Builder()
                        .setActions(TRANSPORT_ACTIONS)
                        .setState(
                            if (playing) PlaybackStateCompat.STATE_PLAYING else PlaybackStateCompat.STATE_PAUSED,
                            pos, if (playing) currentSpeed else 0f
                        )
                    currentCustomActions.forEach { sb.addCustomAction(it) }
                    session.setPlaybackState(sb.build())
                } else {
                    publishPlaybackState(player?.isPlaying() == true, nativeCumulativePositionMs())
                }
            }
        }

        @androidx.media3.common.util.UnstableApi
        override fun onPlayFromMediaId(mediaId: String?, extras: Bundle?) {
            if (mediaId == null) return
            val selection = RafeeqCarEvents.parseSurahMediaId(mediaId)
            if (selection != null) {
                val surahNumber = selection.surah

                // Explicit user selection — any onPlay() from here on is a real press.
                userInteracted = true
                requestAudioFocus()

                // Immediately acknowledge the selection so Android Auto exits the
                // "Getting your selection..." screen.
                val bufferingState = PlaybackStateCompat.Builder()
                    .setActions(
                        PlaybackStateCompat.ACTION_PLAY or
                        PlaybackStateCompat.ACTION_PAUSE or
                        PlaybackStateCompat.ACTION_STOP
                    )
                    .setState(PlaybackStateCompat.STATE_BUFFERING, 0L, 0f)
                    .build()
                session.setPlaybackState(bufferingState)

                // ── Play NATIVELY, no WebView required ──────────────────────────────────
                // Build the whole surah's public CDN URLs and play them on ExoPlayer right
                // now. This is the fix for the cold-start "no sound" bug: resolving audio no
                // longer depends on waking the WebView (which MIUI and other OEMs block from
                // a background service), so the car plays whether the phone is locked or not.
                val reciter = selection.reciter
                    ?: currentReciter.ifEmpty { persistedReciter() }.ifEmpty { RafeeqAudioUrls.DEFAULT_RECITER }
                currentReciter = reciter
                val urls = RafeeqAudioUrls.buildSurahUrls(reciter, surahNumber)
                if (urls.isNotEmpty()) {
                    val title = surahTitle(surahNumber)
                    Log.d("RafeeqMedia", "onPlayFromMediaId: native play surah=$surahNumber reciter=$reciter verses=${urls.size}")
                    // jsDriving=false → player self-advances through the flat list and native
                    // is the sole MediaSession writer (publishPlaybackState). If the WebView is
                    // alive (or wakes), the brain can still take over via dispatchCarEvent below.
                    jsDriving = false
                    pendingQueueStart = -1
                    nativeRangeBounded = false // whole surah selected in the car — may roll over
                    // Compute the page-nav markers natively so prev/next-page + repeat-page
                    // buttons appear even without the WebView/brain (cold start).
                    nativeColdStartSura = surahNumber
                    pageMarkers = RafeeqAudioUrls.pageMarkersForSurah(surahNumber)
                        .map { PageMarker(it.first, it.second) }
                    currentPage = pageMarkers.firstOrNull()?.page ?: 0
                    // Fresh surah → no repeats, of the page or of each verse.
                    repeatPageActive = false
                    player?.setColdRepeatRange(-1, -1)
                    player?.setVersePlays(1)
                    // Reset + fetch the exact whole-surah duration for the bar (off-thread).
                    nativeVerseDurationsMs.clear()
                    nativeVerseStartMs.clear()
                    nativeRangeTotalMs = 0L
                    fetchNativeRangeTotal(reciter, surahNumber)
                    persistQueue(urls, 0, title, sura = surahNumber, reciter = reciter)
                    player?.loadList(urls, 0, playWhenReady = true)
                    updateTitleMetadata(title)
                }

                // Still notify the brain so it adopts/takes over WHEN available (repeat/range
                // logic). On a locked MIUI cold start this wake is blocked and simply no-ops —
                // native playback above already produced sound, so we don't depend on it.
                // `aya` carries the cold-list index the native player is CURRENTLY on so the brain
                // adopts that position instead of restarting the surah from verse 1 — this is what
                // makes opening the phone app later pick up where the car already is, rather than
                // firing a fresh play from the beginning.
                dispatchCarEvent(
                    "selectSurah",
                    reciter = currentReciter,
                    surah = surahNumber,
                    aya = player?.currentIndex() ?: 0,
                )
            }
        }
    }

    /** The surah's name in the app's language, for the notification/metadata title, from the
     *  browse-tree data. */
    private fun surahTitle(number: Int): String {
        val surah = surahs.firstOrNull { it.number == number }
            ?: RafeeqContentDefaults.SURAHS.firstOrNull { it.number == number }
            ?: return fallbackTitle()
        return if (appArabic()) surah.arabicName else surah.name
    }

    /** The title before any surah is known: the app's name, in the app's language. */
    private fun fallbackTitle(): String = appStrings().getString(R.string.media_fallback_title)

    // The media card and the car speak the app's language, not the device's.
    private fun appArabic(): Boolean = PrayerConfig.appLocale(this).language == "ar"

    private var appStringsLocale: java.util.Locale? = null
    private var appStringsCache: android.content.res.Resources? = null

    /** The app's strings in its own language; rebuilt only when that language changes, since
     *  the page buttons are rebuilt with every position tick. */
    private fun appStrings(): android.content.res.Resources {
        val locale = PrayerConfig.appLocale(this)
        val cached = appStringsCache
        if (cached != null && locale == appStringsLocale) return cached
        return PrayerConfig.appResources(this).also {
            appStringsLocale = locale
            appStringsCache = it
        }
    }
}
