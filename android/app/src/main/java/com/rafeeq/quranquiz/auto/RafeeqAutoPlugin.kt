package com.rafeeq.quranquiz.auto

import android.content.Intent
import android.util.Log
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * RafeeqAutoPlugin — Capacitor bridge between JS and RafeeqMediaService.
 *
 * JS → Native:
 *   setContentTree(reciters, surahs)   — push browsable content to Android Auto
 *   updatePlaybackState(state)         — sync car display (title, playing/paused)
 *   jsReady()                         — JS signals listener is registered; flushes pending events
 *
 * Native → JS:
 *   'carAction' events fired by RafeeqMediaService.SessionCallback when the
 *   user interacts with car controls or selects a surah.
 *
 *   Event payload: { action: string, reciter?: string, surah?: number }
 */
@CapacitorPlugin(name = "RafeeqAuto")
class RafeeqAutoPlugin : Plugin() {

    companion object {
        @Volatile var instance: RafeeqAutoPlugin? = null

        // Pre-launch pending event: set by RafeeqMediaService when the plugin
        // instance doesn't exist yet (car event arrived before MainActivity started).
        // Picked up by load() and moved into the instance's pendingEvent slot.
        // Guarded by `lock` to prevent a race between the binder thread (service)
        // writing storePendingEvent and the main thread reading it in load().
        private val lock = Any()
        private var preLaunchPendingEvent: JSObject? = null

        fun storePendingEvent(
            action: String,
            reciter: String?,
            surah: Int?,
            aya: Int?,
            positionMs: Long?
        ) {
            val event = JSObject().apply {
                put("action", action)
                if (reciter != null) put("reciter", reciter)
                if (surah != null) put("surah", surah)
                if (aya != null) put("aya", aya)
                if (positionMs != null) put("positionMs", positionMs)
            }
            // If a live plugin instance already exists, deliver directly
            val live = instance
            if (live != null) {
                live.pendingEvent = event
                return
            }
            synchronized(lock) { preLaunchPendingEvent = event }
        }

        fun takePendingEvent(): JSObject? = synchronized(lock) {
            val e = preLaunchPendingEvent
            preLaunchPendingEvent = null
            e
        }

        /** True when the JS brain (WebView) is alive AND has registered its carAction listener,
         *  i.e. it can actually drive verse progression. False after the app is closed/terminated
         *  — the service then self-advances natively so playback (e.g. on the car) keeps going. */
        fun brainAlive(): Boolean = instance?.jsReady == true

        /** True when the brain can act on a command NOW: alive and on screen. The WebView is frozen
         *  while the app is in the background or the phone is locked, so a command sent then only
         *  runs once the phone is unlocked. */
        fun brainResponsive(): Boolean = instance?.let { it.jsReady && it.onScreen } == true
    }

    // Holds at most one pending event while JS is not yet ready (cold launch).
    // Only the latest event is kept — intermediate ones (e.g. double-tap) are dropped.
    @Volatile private var pendingEvent: JSObject? = null
    @Volatile private var jsReady = false
    // Whether the app's activity is resumed (on screen). It starts resumed: the plugin loads as
    // the activity opens.
    @Volatile private var onScreen = true

    override fun handleOnResume() {
        onScreen = true
        super.handleOnResume()
    }

    override fun handleOnPause() {
        onScreen = false
        super.handleOnPause()
    }

    override fun load() {
        instance = this
        jsReady = false
        // Pick up any event that arrived before the plugin was initialised
        // (e.g. car pressed play before MainActivity ever started).
        val pre = takePendingEvent()
        if (pre != null) {
            pendingEvent = pre
            Log.d("RafeeqAuto", "load: picked up pre-launch pending event: ${pre.getString("action")}")
        }
        // NOTE: we intentionally do NOT start the media service here. Starting it on
        // every app open made the media notification card appear immediately, even when
        // nothing was playing. Android Auto binds to the MediaBrowserService on its own
        // when a car connects (no notification needed for browsing), and the service is
        // started on demand the first time content/playback is pushed (see ensureService).
    }

    /**
     * Start the media service if it isn't already running. Uses a plain startService —
     * the service only promotes to a foreground service (showing the media card) once
     * audio actually plays.
     */
    private fun ensureService() {
        if (RafeeqMediaService.instance != null) return
        context.startService(Intent(context, RafeeqMediaService::class.java))
    }

    @androidx.media3.common.util.UnstableApi
    override fun handleOnDestroy() {
        instance = null
        jsReady = false
        pendingEvent = null
        RafeeqMediaService.instance?.onBrainGone()
        super.handleOnDestroy()
    }

    // ── JS → Native ────────────────────────────────────────────────────────────

    /**
     * Called by JS whenever the selected mushaf changes (and once at boot). Persists the page
     * layout so RafeeqMediaService can read it on a cold start from Android Auto, and applies
     * it to the in-process page lookup immediately.
     */
    @PluginMethod
    fun setPageLayout(call: PluginCall) {
        val is1405 = call.getString("layout") == "1405"
        RafeeqAudioUrls.layout1405 = is1405
        context.getSharedPreferences(RafeeqAudioUrls.PAGE_LAYOUT_PREFS, android.content.Context.MODE_PRIVATE)
            .edit()
            .putBoolean(RafeeqAudioUrls.KEY_PAGE_LAYOUT_1405, is1405)
            .apply()
        call.resolve()
    }


    /**
     * Called by JS (PlaybackContext) as soon as the carAction listener is registered.
     * Flushes any event that arrived before JS was ready.
     */
    @androidx.media3.common.util.UnstableApi
    @PluginMethod
    fun jsReady(call: PluginCall) {
        jsReady = true

        // notifyListeners must run on the main thread; PluginMethod threads vary.
        val main = android.os.Handler(android.os.Looper.getMainLooper())
        main.post {
            val svc = RafeeqMediaService.instance
            // Native is still holding a session (the app was closed and reopened, or the car started
            // it). It wins over whatever is pending: this brain has an empty queue, so a bare 'play'
            // would default to Al-Fatiha. Sent with no delay, so it reaches JS before any verse-end
            // that now routes to the brain.
            val live = svc?.handLiveSessionToBrain()
            val pending = pendingEvent
            pendingEvent = null
            when {
                live != null -> {
                    Log.d("RafeeqAuto", "jsReady: handing over session index=${live.index} of ${live.verses.size} playing=${live.playing}")
                    notifyListeners("carAction", adoptNativeEvent(live))
                }
                // Native-driven but not adoptable (a finished range, or a range persisted before
                // verse keys were stored). Starting anything here would replace it or replay it.
                svc?.isNativeDriving() == true ->
                    Log.d("RafeeqAuto", "jsReady: native session not adoptable, leaving it alone")
                pending != null -> {
                    Log.d("RafeeqAuto", "jsReady: flushing ${pending.getString("action")} surah=${pending.optInt("surah", -1)} aya=${pending.optInt("aya", -1)}")
                    main.postDelayed({ notifyListeners("carAction", pending) }, 100)
                }
            }
        }
        call.resolve()
    }

    private fun adoptNativeEvent(live: RafeeqMediaService.LiveSession) = JSObject().apply {
        put("action", "adoptNative")
        put("verses", live.verses.joinToString(","))
        put("aya", live.index)
        put("positionMs", live.positionMs)
        put("playing", live.playing)
        put("rangeRemainingPasses", live.rangeRemainingPasses)
        put("repeatVerse", live.versePlays)
        put("versePlay", live.versePlay)
        put("repeatPageActive", live.repeatPageActive)
        put("speed", live.speed.toDouble())
        put("started", live.started)
        put("needsUrls", live.needsUrls)
        if (live.reciter.isNotEmpty()) put("reciter", live.reciter)
    }

    /**
     * The brain received a 'nativeTrackEnded' and is alive (it acks synchronously, before it
     * resolves the next verse). Tell the service so its stall watchdog knows the brain is
     * responsive and must NOT self-advance the persisted queue — even if the next verse's
     * download is slow. A frozen WebView never reaches this, so the watchdog still fires when the
     * brain is genuinely dead/suspended.
     */
    @androidx.media3.common.util.UnstableApi
    @PluginMethod
    fun ackTrackEnded(call: PluginCall) {
        val stale = RafeeqMediaService.instance?.onBrainAckTrackEnded() ?: false
        val ret = JSObject()
        ret.put("stale", stale)
        call.resolve(ret)
    }

    @PluginMethod
    fun setContentTree(call: PluginCall) {
        ensureService()
        val service = RafeeqMediaService.instance
        if (service == null) {
            // Service is starting (startService → onCreate is async). Retry shortly so the
            // content tree is ready by the time Android Auto browses it.
            android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
                val s = RafeeqMediaService.instance
                if (s != null) {
                    applyContentTree(call, s)
                } else {
                    call.reject("MediaService not running")
                }
            }, 300)
            return
        }
        applyContentTree(call, service)
    }

    private fun applyContentTree(call: PluginCall, service: RafeeqMediaService) {
        val recitersArr = call.getArray("reciters") ?: JSArray()
        val surahsArr = call.getArray("surahs") ?: JSArray()

        val reciters = (0 until recitersArr.length()).mapNotNull { i ->
            val obj = recitersArr.getJSONObject(i)
            val id = obj.optString("id").takeIf { it.isNotEmpty() } ?: return@mapNotNull null
            val name = obj.optString("name", id)
            RafeeqMediaService.ReciterItem(id, name)
        }

        val surahs = (0 until surahsArr.length()).mapNotNull { i ->
            val obj = surahsArr.getJSONObject(i)
            val number = obj.optInt("number", -1).takeIf { it > 0 } ?: return@mapNotNull null
            val name = obj.optString("name", "Surah $number")
            val arabicName = obj.optString("arabicName", name)
            RafeeqMediaService.SurahItem(number, name, arabicName)
        }

        service.setReciters(reciters)
        service.setSurahs(surahs)
        call.resolve()
    }

    @androidx.media3.common.util.UnstableApi
    @PluginMethod
    fun updatePlaybackState(call: PluginCall) {
        ensureService()
        val service = RafeeqMediaService.instance
        if (service == null) {
            call.reject("MediaService not running")
            return
        }

        val isPlaying = call.getBoolean("isPlaying") ?: false
        val surahName = call.getString("surahName") ?: ""
        val verseKey = call.getString("verseKey") ?: ""
        val reciterName = call.getString("reciterName") ?: ""
        val positionMs = (call.getDouble("positionMs") ?: 0.0).toLong()
        val durationMs = (call.getDouble("durationMs") ?: 0.0).toLong()
        val currentPage = call.getInt("currentPage") ?: 0

        val markersArr = call.getArray("pageMarkers")
        val pageMarkers = if (markersArr != null) {
            (0 until markersArr.length()).mapNotNull { i ->
                val obj = markersArr.getJSONObject(i)
                val page = obj.optInt("page", -1).takeIf { it > 0 } ?: return@mapNotNull null
                val aya = obj.optInt("aya", -1).takeIf { it > 0 } ?: return@mapNotNull null
                RafeeqMediaService.PageMarker(page, aya)
            }
        } else null

        val repeatPageActive = call.getBoolean("repeatPageActive") ?: false
        val queueIndex = call.getInt("queueIndex") ?: -1
        val queueLength = call.getInt("queueLength") ?: 0
        val rangeLoops = call.getBoolean("rangeLoops") ?: true
        val rangeRemainingPasses = call.getInt("rangeRemainingPasses") ?: -1
        val versePlays = RafeeqVerseRepeat.fromApp(call.getInt("repeatVerse"))
        // Current in-app playback speed, so the car's speed-button label follows an in-app change.
        // -1 (default) means "not provided" → the service keeps its current speed.
        val speed = (call.getDouble("speed") ?: -1.0).toFloat()

        Log.d("RafeeqAuto", "updatePlaybackState: markersArr=${markersArr?.length() ?: "null"} parsed=${pageMarkers?.size ?: "null"} page=$currentPage surah=$surahName repeatPage=$repeatPageActive qIdx=$queueIndex qLen=$queueLength loops=$rangeLoops remain=$rangeRemainingPasses versePlays=$versePlays")

        service.updateState(isPlaying, surahName, verseKey, reciterName, positionMs, durationMs, pageMarkers, currentPage, repeatPageActive, queueIndex, queueLength, rangeLoops, rangeRemainingPasses, versePlays, speed)
        call.resolve()
    }

    // ── JS → Native ExoPlayer control ───────────────────────────────────────────
    // The JS brain (usePlaybackQueue) resolves verse URLs/files and drives the native
    // ExoPlayer through these methods. On web/iOS these are never called (the <audio>
    // element is used instead).

    /**
     * Load a single resolved source (http URL or file:// path) for one verse and play it.
     * The JS brain owns progression — when the track ends, the service fires a
     * 'nativeTrackEnded' carAction so JS picks the next verse.
     */
    @androidx.media3.common.util.UnstableApi
    @PluginMethod
    fun loadNativeTrack(call: PluginCall) {
        ensureService()
        val service = RafeeqMediaService.instance ?: run { call.reject("MediaService not running"); return }
        val url = call.getString("url") ?: run { call.reject("url required"); return }
        val index = call.getInt("index") ?: 0
        val title = call.getString("title") ?: ""
        val autoplay = call.getBoolean("autoplay") ?: true
        val versePlay = call.getInt("versePlay") ?: 1
        service.loadNativeTrack(url, index, title, autoplay, versePlay)
        call.resolve()
    }

    /**
     * Push the full resolved flat queue so the service can persist it for cold-start
     * car playback. `urls` is the ordered list of resolved sources; `startIndex` is where
     * to begin; `title` is the display title for the notification/car.
     */
    @androidx.media3.common.util.UnstableApi
    @PluginMethod
    fun setNativeQueue(call: PluginCall) {
        ensureService()
        val service = RafeeqMediaService.instance ?: run { call.reject("MediaService not running"); return }
        val urlsArr = call.getArray("urls") ?: JSArray()
        val urls = (0 until urlsArr.length()).mapNotNull { i -> urlsArr.optString(i).takeIf { it.isNotEmpty() } }
        val startIndex = call.getInt("startIndex") ?: 0
        val title = call.getString("title") ?: "رفيق"
        val autoplay = call.getBoolean("autoplay") ?: true
        val sura = call.getInt("sura") ?: 0
        val reciter = call.getString("reciter") ?: ""
        val verses = call.getString("verses") ?: ""
        service.setNativeQueue(urls, startIndex, title, autoplay, sura, reciter, verses)
        call.resolve()
    }

    /**
     * The exact duration of each verse of the queue (from the timestamp endpoint), so the service
     * can turn a car / notification seek into a verse and an offset without the brain. `verses` are
     * "sura:aya" keys, aligned with `durationsMs`.
     */
    @PluginMethod
    fun setVerseDurations(call: PluginCall) {
        val reciter = call.getString("reciter") ?: ""
        val verses = (call.getString("verses") ?: "").split(",")
        val arr = call.getArray("durationsMs") ?: JSArray()
        val durations = HashMap<String, Long>()
        for (i in verses.indices) {
            val ms = arr.optLong(i, 0L)
            if (verses[i].isNotEmpty() && ms > 0) durations[verses[i]] = ms
        }
        RafeeqMediaService.saveVerseDurations(context, reciter, durations)
        RafeeqMediaService.instance?.onVerseDurationsChanged()
        call.resolve()
    }

    @androidx.media3.common.util.UnstableApi
    @PluginMethod
    fun nativePlay(call: PluginCall) {
        RafeeqMediaService.instance?.nativePlay()
        call.resolve()
    }

    @androidx.media3.common.util.UnstableApi
    @PluginMethod
    fun nativePause(call: PluginCall) {
        RafeeqMediaService.instance?.nativePause()
        call.resolve()
    }

    @androidx.media3.common.util.UnstableApi
    @PluginMethod
    fun nativeStop(call: PluginCall) {
        RafeeqMediaService.instance?.nativeStop()
        call.resolve()
    }

    @androidx.media3.common.util.UnstableApi
    @PluginMethod
    fun nativeSeek(call: PluginCall) {
        val pos = (call.getDouble("positionMs") ?: 0.0).toLong()
        RafeeqMediaService.instance?.nativeSeek(pos)
        call.resolve()
    }

    @androidx.media3.common.util.UnstableApi
    @PluginMethod
    fun nativeSetSpeed(call: PluginCall) {
        val speed = (call.getDouble("speed") ?: 1.0).toFloat()
        RafeeqMediaService.instance?.nativeSetSpeed(speed)
        call.resolve()
    }

    @androidx.media3.common.util.UnstableApi
    @PluginMethod
    fun nativeSetVerseGap(call: PluginCall) {
        val ms = RafeeqMediaService.saveVerseGap(context, call.getDouble("seconds") ?: 0.0)
        RafeeqMediaService.instance?.nativeSetVerseGap(ms)
        call.resolve()
    }

    /**
     * Report the native player's current position so the JS brain can re-sync after the WebView
     * was frozen (phone locked / backgrounded) while native kept advancing the range. Returns:
     *   nativeDriving — true if native (not the brain) is currently the playback driver,
     *   coldIndex     — the cold-list/queue index native is on (== brain queue index; -1 if n/a),
     *   positionMs    — the current verse's in-verse position (for a precise resume seek),
     *   versePlay     — which play of that verse this is, from 1 (repeat each verse),
     *   playing       — whether the player is actually playing,
     *   resumable     — false once the player finished (ended/idle), so play() would stay silent.
     */
    @androidx.media3.common.util.UnstableApi
    @PluginMethod
    fun getNativeState(call: PluginCall) {
        val service = RafeeqMediaService.instance
        val ret = JSObject()
        ret.put("nativeDriving", service?.isNativeDriving() ?: false)
        ret.put("coldIndex", service?.nativeCurrentColdIndex() ?: -1)
        ret.put("positionMs", service?.nativeCurrentVersePositionMs() ?: 0L)
        ret.put("versePlay", service?.nativeCurrentVersePlay() ?: 1)
        ret.put("playing", service?.nativeIsPlaying() ?: false)
        ret.put("resumable", service?.nativeIsResumable() ?: false)
        call.resolve(ret)
    }

    /** Play a one-shot intro (bismillah); 'nativeIntroEnded' fires when it finishes. */
    @androidx.media3.common.util.UnstableApi
    @PluginMethod
    fun playNativeIntro(call: PluginCall) {
        ensureService()
        val service = RafeeqMediaService.instance ?: run { call.reject("MediaService not running"); return }
        val url = call.getString("url") ?: run { call.reject("url required"); return }
        service.playNativeIntro(url)
        call.resolve()
    }

    // ── Native → JS ────────────────────────────────────────────────────────────

    /**
     * Called by RafeeqMediaService.SessionCallback to push car events to JS.
     * action: "play" | "pause" | "next" | "prev" | "stop" | "selectSurah" | "seekTo" | "replayPage"
     *
     * If JS is not yet ready (cold launch), we:
     *  1. Wake MainActivity so the WebView initialises.
     *  2. Store the event — jsReady() will flush it once the listener is registered.
     * If JS is already ready, fire immediately (app was already in foreground/background-alive).
     */
    fun sendCarEvent(action: String, reciter: String?, surah: Int?, aya: Int? = null, positionMs: Long? = null, durationMs: Long? = null) {
        val data = JSObject().apply {
            put("action", action)
            if (reciter != null) put("reciter", reciter)
            if (surah != null) put("surah", surah)
            if (aya != null) put("aya", aya)
            if (positionMs != null) put("positionMs", positionMs)
            if (durationMs != null) put("durationMs", durationMs)
            // Wall-clock send time, so JS can tell an event delivered promptly from one that sat
            // queued while the WebView was frozen (see the 'nativeTrackEnded' handler).
            put("sentAtMs", System.currentTimeMillis())
        }

        // Internal player→brain events (position ticks, track/intro end) are only
        // meaningful while JS is already live and driving. They must fire DIRECTLY and
        // must NEVER wake the activity or go through the pending-event/delay path — that
        // path is for cold-start INTERACTIVE car commands. Routing these through it caused
        // every verse-end to relaunch the activity and let rapid events overwrite each
        // other's pendingEvent (so advance() silently dropped → playback stalled after
        // the first ayah).
        if (RafeeqCarEvents.isBrainOnly(action)) {
            // setSpeed is a live sync (native already applied the speed); if JS isn't ready there's
            // nothing to sync and we must NOT wake the activity for a speed tap.
            if (jsReady) notifyListeners("carAction", data)
            return
        }

        if (jsReady) {
            // JS listener is live. Store the event as pending before waking the activity —
            // if wakeActivity() causes a re-create (activity was killed), the new instance's
            // load() will pick it up. If the activity stays alive, jsReady() won't be called
            // again and we fire via notifyListeners after the delay.
            pendingEvent = data
            wakeActivity()
            android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
                // Only fire if this instance is still live and jsReady (not replaced by a new one)
                if (jsReady && pendingEvent === data) {
                    pendingEvent = null
                    notifyListeners("carAction", data)
                }
            }, 200)
        } else {
            // Cold launch — wake the activity and queue the event.
            // jsReady() called from JS will flush it once the listener is registered.
            Log.d("RafeeqAuto", "sendCarEvent: JS not ready, queuing '$action'")
            pendingEvent = data
            wakeActivity()
        }
    }

    private fun wakeActivity() {
        // FLAG_ACTIVITY_REORDER_TO_FRONT is ignored when combined with FLAG_ACTIVITY_NEW_TASK
        // on many Android versions. With launchMode="singleTask" in the manifest, NEW_TASK
        // alone is sufficient to bring the existing task to the front without recreating it.
        val launchIntent = Intent(context, com.rafeeq.quranquiz.MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        }
        context.startActivity(launchIntent)
    }
}
