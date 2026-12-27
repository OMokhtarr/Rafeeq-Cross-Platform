package com.rafeeq.quranquiz.auto

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.SilenceMediaSource

/**
 * RafeeqPlayer — the "dumb" native playback engine.
 *
 * It does NOT own the queue/repeat/range/page logic. That lives in the JS brain
 * (usePlaybackQueue). This player only ever plays ONE track at a time:
 *   - JS resolves the next verse to a URL/file and calls [load].
 *   - When the track ends, [onEnded] fires so the JS brain decides what comes next.
 *
 * Why "dumb": it lets us keep a single source of truth for progression logic in JS
 * (shared with web/iOS), while ExoPlayer provides reliable native audio output that
 * works on Android Auto cold start without a running WebView.
 *
 * Cold start: the service can also hand this player a pre-resolved flat list of URLs
 * (the last queue persisted to disk) and walk it index-by-index via [loadList], so the
 * car has instant sound before the WebView/JS brain wakes up.
 *
 * ExoPlayer requires its API calls on the main thread, so every public method posts to
 * the main looper.
 */
@androidx.media3.common.util.UnstableApi
class RafeeqPlayer(
    private val context: Context,
    private val callbacks: Callbacks,
) {

    interface Callbacks {
        /** Fired when the current track finishes (ExoPlayer STATE_ENDED). */
        fun onEnded(index: Int)
        /** Fired roughly once per second with the current position/duration in ms. */
        fun onPosition(positionMs: Long, durationMs: Long)
        /** Fired when playing/paused changes so the service can sync the MediaSession. */
        fun onPlayingChanged(isPlaying: Boolean)
        /** Fired on a fatal playback error for the current track. */
        fun onError(index: Int, message: String)
        /** Fired when the cold list reached its end with nothing left to self-advance to (the
         *  whole surah finished and repeat-page wasn't looping). The service uses this to start
         *  the NEXT surah natively, so playback continues past the end of a surah without the
         *  JS brain. */
        fun onColdListEnded()
        /** Fired right after the player self-advances (or repeat-loops) to a new cold-list index,
         *  so the service can immediately republish the correct cumulative position instead of
         *  leaving the bar frozen at the previous verse until the next poll tick. */
        fun onColdAdvanced(index: Int)
    }

    private val main = Handler(Looper.getMainLooper())
    private var player: ExoPlayer? = null

    // ── Thread-safe snapshots of ExoPlayer state ────────────────────────────────
    // ExoPlayer MUST be accessed on the main thread; touching it from a binder / Capacitor
    // plugin thread throws "Player is accessed on the wrong thread" (and crashed the app on
    // play / getNativeState). These @Volatile fields are written ONLY on the main thread (from
    // the poller + listeners) and read from any thread by the public getters, so cross-thread
    // callers never touch ExoPlayer directly.
    @Volatile private var cachedPositionMs: Long = 0L
    @Volatile private var cachedIsPlaying: Boolean = false
    @Volatile private var cachedPlaybackState: Int = Player.STATE_IDLE
    @Volatile private var cachedHasMediaItem: Boolean = false

    // The flat list of resolved URLs the player can walk on its own during cold start,
    // before the JS brain is alive. When JS is driving, it loads one URL at a time and
    // this stays empty.
    private var coldList: List<String> = emptyList()
    private var currentIndex: Int = 0
    // The source of the verse loaded last, so a seek within it can reload it when the silence after
    // it is what's playing. Main thread only.
    private var currentSource: String? = null
    // Where the last seek landed in the verse, -1 = none. Main thread only.
    private var soughtMs: Long = -1L

    // Repeat-page loop range over the cold list [first, last] inclusive. (-1, -1) = off. When
    // active, the self-advance loops back to `first` after finishing `last` (native repeat-page).
    private var coldRepeatRange: Pair<Int, Int> = -1 to -1

    // How many times each verse plays (RafeeqVerseRepeat.ENDLESS = until the listener moves on), and
    // which of those plays the loaded verse is on. The brain counts for itself while it drives; the
    // self-advance goes on from here when it can't.
    @Volatile private var versePlays: Int = 1
    @Volatile private var versePlay: Int = 1

    // When set, the currently-loaded track is a one-shot intro (e.g. bismillah). On end,
    // this callback fires instead of the normal onEnded/advance, then is cleared.
    private var introCallback: (() -> Unit)? = null

    // Silence after every verse, so the listener can repeat it after the reciter: ms, 0 = none,
    // GAP_VERSE_LENGTH = as long as the verse itself. Main thread only.
    private var verseGapMs: Long = 0L
    // Kept here because the ExoPlayer is only built on the first load, after the speed was chosen.
    // Main thread only.
    private var playbackSpeed: Float = 1f
    // True while that silence plays. It is a real (silent) track, so ExoPlayer keeps "playing"
    // through it: pause/resume, the notification and a locked screen all behave as mid-verse,
    // and the verse-end (onEnded, the brain's watchdog, the cold self-advance) only follows it.
    private var inGap = false

    private val positionPoller = object : Runnable {
        override fun run() {
            val p = player ?: return
            // Runs on the main thread — safe to read ExoPlayer. Refresh the cached snapshot so
            // off-thread getters have a recent value.
            cachedPositionMs = p.currentPosition
            cachedIsPlaying = p.isPlaying
            cachedPlaybackState = p.playbackState
            cachedHasMediaItem = p.currentMediaItem != null
            // The gap is not part of the verse, so its position must not reach the range bar.
            if (p.isPlaying && !inGap) {
                val dur = if (p.duration == C.TIME_UNSET) 0L else p.duration
                callbacks.onPosition(p.currentPosition, dur)
            }
            main.postDelayed(this, 1000)
        }
    }

    private fun ensurePlayer(): ExoPlayer {
        player?.let { return it }
        val p = ExoPlayer.Builder(context)
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(C.USAGE_MEDIA)
                    .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
                    .build(),
                // handleAudioFocus = false: the SERVICE (RafeeqMediaService) owns the single
                // AudioFocusRequest so there's exactly one focus owner for this app. Letting
                // ExoPlayer ALSO manage focus created two competing requests from the same app
                // (their grants/losses cross-fire) and, worse, gave ExoPlayer its own unconditional
                // resume-on-focus-gain — which auto-restarted playback after a phone call even when
                // the app had been closed. The service's listener now gates resume on a flag.
                /* handleAudioFocus = */ false,
            )
            .setHandleAudioBecomingNoisy(true)
            .build()
        p.addListener(object : Player.Listener {
            override fun onPlaybackStateChanged(state: Int) {
                // On the main thread — refresh the cached snapshot (the poller stops when paused,
                // so listeners keep the caches fresh too).
                cachedPlaybackState = state
                cachedHasMediaItem = player?.currentMediaItem != null
                cachedPositionMs = player?.currentPosition ?: cachedPositionMs
                if (state == Player.STATE_ENDED) {
                    // One-shot intro (bismillah): fire its completion and stop — do not
                    // advance any queue. The brain will load the first real verse next.
                    val intro = introCallback
                    if (intro != null) {
                        introCallback = null
                        Log.d("RafeeqPlayer", "intro ended")
                        intro()
                        return
                    }
                    if (!inGap && landInsideVerse()) return
                    if (inGap) {
                        inGap = false
                    } else {
                        val gapUs = gapDurationUs()
                        if (gapUs > 0) {
                            startGap(gapUs)
                            return
                        }
                    }
                    Log.d("RafeeqPlayer", "track ended index=$currentIndex")
                    callbacks.onEnded(currentIndex)
                    // Cold-start self-advance: if we're walking a pre-resolved list and JS
                    // hasn't taken over, move to the next URL ourselves.
                    if (coldList.isNotEmpty()) {
                        val next = RafeeqVerseRepeat.after(
                            currentIndex, versePlay, versePlays, coldRepeatRange, coldList.size,
                        )
                        if (next != null) {
                            loadInternal(coldList, next.index, playWhenReady = true, play = next.play)
                            callbacks.onColdAdvanced(currentIndex)
                        } else {
                            // End of the cold list (whole surah finished, not looping). Ask the
                            // service to continue with the next surah natively.
                            Log.d("RafeeqPlayer", "cold list ended at index=$currentIndex")
                            callbacks.onColdListEnded()
                        }
                    }
                }
            }

            override fun onIsPlayingChanged(isPlaying: Boolean) {
                cachedIsPlaying = isPlaying
                cachedPositionMs = player?.currentPosition ?: cachedPositionMs
                callbacks.onPlayingChanged(isPlaying)
                if (isPlaying) {
                    main.removeCallbacks(positionPoller)
                    main.post(positionPoller)
                } else {
                    main.removeCallbacks(positionPoller)
                }
            }

            override fun onPlayerError(error: PlaybackException) {
                Log.e("RafeeqPlayer", "player error index=$currentIndex: ${error.message}")
                // If an intro failed, don't leave the caller hanging — complete it so the
                // first real verse still plays.
                val intro = introCallback
                if (intro != null) {
                    introCallback = null
                    intro()
                    return
                }
                callbacks.onError(currentIndex, error.message ?: "playback error")
            }
        })
        p.setPlaybackSpeed(playbackSpeed)
        player = p
        return p
    }

    /**
     * Load and play a single resolved source (http URL or file:// path). Used when the
     * JS brain is driving — it resolves one verse at a time and calls this. [play] is which play of
     * the verse this is, from 1.
     */
    fun load(source: String, index: Int, playWhenReady: Boolean = true, play: Int = 1) {
        main.post {
            coldList = emptyList()
            coldRepeatRange = -1 to -1
            // A verse replacing an unfinished intro must not end up firing that intro's callback.
            introCallback = null
            loadInternal(listOf(source), 0, playWhenReady, indexOverride = index, play = play)
        }
    }

    /**
     * Play a one-shot intro track (e.g. bismillah). [onComplete] fires when it ends (or
     * immediately on error) so the caller can then load the first real verse. Does not
     * affect the queue/cold-list.
     */
    fun playIntro(source: String, onComplete: () -> Unit) {
        main.post {
            coldList = emptyList()
            inGap = false
            introCallback = onComplete
            val p = ensurePlayer()
            p.setMediaItem(MediaItem.fromUri(Uri.parse(source)))
            p.prepare()
            p.playWhenReady = true
        }
    }

    /**
     * Hand the player a pre-resolved flat list (cold-start path). The player walks it
     * itself, firing onEnded per track, until JS takes over with [load]. [play] is which play of
     * the first verse this is, from 1, and [startMs] where in it to begin.
     */
    fun loadList(
        sources: List<String>, startIndex: Int, playWhenReady: Boolean = true, play: Int = 1, startMs: Long = 0L,
    ) {
        main.post {
            coldList = sources
            introCallback = null
            loadInternal(sources, startIndex, playWhenReady, play = play, startMs = startMs)
        }
    }

    /**
     * Jump to another track within the CURRENT cold list (native cold-start path) — e.g. the
     * page-nav / next / prev buttons when the JS brain isn't driving. No-op if there's no
     * cold list or the index is out of range. [startMs] is where in the verse to begin.
     */
    fun jumpToColdIndex(index: Int, playWhenReady: Boolean = true, startMs: Long = 0L) {
        main.post {
            val list = coldList
            if (list.isEmpty() || index < 0 || index >= list.size) return@post
            loadInternal(list, index, playWhenReady, startMs = startMs)
        }
    }

    /** Atomically set the repeat-page loop range AND jump to a track, on the same main-thread
     *  post — so a page-nav while looping can't race the self-advance (which would otherwise
     *  loop the old page back over the jump). Pass repeat (-1,-1) to just jump without looping. */
    fun jumpToColdIndexWithRange(
        index: Int, rangeFirst: Int, rangeLast: Int, playWhenReady: Boolean = true, startMs: Long = 0L,
    ) {
        main.post {
            coldRepeatRange = rangeFirst to rangeLast
            val list = coldList
            if (list.isEmpty() || index < 0 || index >= list.size) return@post
            loadInternal(list, index, playWhenReady, startMs = startMs)
        }
    }

    /** Set/clear the native repeat-page loop range over the cold list (inclusive indices).
     *  Pass (-1, -1) to disable. */
    fun setColdRepeatRange(first: Int, last: Int) {
        main.post { coldRepeatRange = first to last }
    }

    /** Set how many times each verse plays ([RafeeqVerseRepeat.ENDLESS] = until skipped). */
    fun setVersePlays(plays: Int) { versePlays = plays }

    fun versePlays(): Int = versePlays

    /** Which play of the loaded verse this is, from 1. */
    fun versePlay(): Int = versePlay

    /** Stop walking the cold list but keep the current track playing, so verse-ends go to the JS
     *  brain from here on. MUST be called on the main thread, in the same step as the caller's
     *  switch to brain-driven mode, so a track ending in between can't advance twice. */
    fun detachColdList() {
        coldList = emptyList()
        coldRepeatRange = -1 to -1
    }

    /** True while a one-shot intro (bismillah) is loaded rather than a queue verse. Main thread. */
    fun isPlayingIntro(): Boolean = introCallback != null

    /** Set the silence after every verse: ms, 0 = none, [GAP_VERSE_LENGTH] = the verse's length. */
    fun setVerseGap(ms: Long) = main.post { verseGapMs = ms }

    /** How long the silence after the verse that just ended lasts, in media time (µs). Silence
     *  plays at the current speed too, so a fixed gap is stretched by it to keep its wall-clock
     *  length, while a verse-length gap already takes exactly as long as the verse did. */
    private fun gapDurationUs(): Long {
        val p = player ?: return 0L
        if (verseGapMs == GAP_VERSE_LENGTH) {
            val dur = p.duration
            return if (dur == C.TIME_UNSET || dur <= 0) 0L else dur * 1000L
        }
        if (verseGapMs <= 0) return 0L
        return (verseGapMs * 1000L * p.playbackParameters.speed).toLong()
    }

    private fun startGap(durationUs: Long) {
        val p = player ?: return
        Log.d("RafeeqPlayer", "gap after index=$currentIndex for ${durationUs / 1000}ms")
        inGap = true
        p.setMediaSource(SilenceMediaSource(durationUs))
        p.prepare()
    }

    private fun loadInternal(
        sources: List<String>,
        index: Int,
        playWhenReady: Boolean,
        indexOverride: Int? = null,
        play: Int = 1,
        startMs: Long = 0L,
    ) {
        val p = ensurePlayer()
        // Loading a track (next verse, skip, jump) replaces any silence still running.
        inGap = false
        currentIndex = indexOverride ?: index
        versePlay = play
        var src = sources.getOrNull(index)
        var beginMs = startMs
        // Skip empty entries (a verse whose URL couldn't be resolved when the cold queue
        // was persisted). Advance to the next non-empty source in the cold list.
        if (src.isNullOrEmpty()) {
            var i = index + 1
            while (i < sources.size && sources[i].isEmpty()) i++
            if (i >= sources.size) { Log.w("RafeeqPlayer", "no playable source from index=$index"); return }
            currentIndex = i
            versePlay = 1
            src = sources[i]
            beginMs = 0L
        }
        currentSource = src
        soughtMs = if (beginMs > 0) beginMs else -1L
        p.setMediaItem(MediaItem.fromUri(Uri.parse(src)), beginMs)
        p.prepare()
        p.playWhenReady = playWhenReady
        // Seed the caches immediately (all on the main thread here) so getters are correct before
        // the first listener callback / poll tick.
        cachedHasMediaItem = true
        cachedPlaybackState = p.playbackState
        cachedPositionMs = beginMs
        cachedIsPlaying = playWhenReady
    }

    fun play() = main.post {
        player?.playWhenReady = true
        cachedIsPlaying = true
    }
    fun pause() = main.post {
        player?.playWhenReady = false
        cachedIsPlaying = false
    }

    /** End playback and unload the track, so nothing is left to resume ([isResumable] is false). */
    fun stop() = main.post {
        coldList = emptyList()
        coldRepeatRange = -1 to -1
        introCallback = null
        inGap = false
        player?.stop()
        player?.clearMediaItems()
        cachedIsPlaying = false
        cachedHasMediaItem = false
        cachedPlaybackState = Player.STATE_IDLE
        cachedPositionMs = 0L
    }

    /** Seek within the verse that's loaded. During the silence after it the player holds the
     *  silence, not the verse, so the verse is loaded again first (same index, same play state). */
    fun seekInCurrentVerse(offsetMs: Long) = main.post {
        val p = player ?: return@post
        val src = currentSource
        soughtMs = offsetMs
        cachedPositionMs = offsetMs
        if (inGap && src != null) {
            inGap = false
            p.setMediaItem(MediaItem.fromUri(Uri.parse(src)), offsetMs)
            p.prepare()
        } else {
            p.seekTo(offsetMs)
        }
    }

    /**
     * The bar's verse lengths come from the surah's recording, and a verse's own file can be a little
     * shorter. A seek past the file's end would end the verse at once and skip to the next, so play
     * its last moments instead. True if that was the case.
     */
    private fun landInsideVerse(): Boolean {
        val p = player ?: return false
        val sought = soughtMs
        soughtMs = -1L
        val length = p.duration
        if (sought < 0 || length == C.TIME_UNSET || length <= 0 || sought < length) return false
        p.seekTo((length - VERSE_TAIL_MS).coerceAtLeast(0L))
        return true
    }

    fun setPlaybackSpeed(speed: Float) = main.post {
        playbackSpeed = if (speed > 0f) speed else 1f
        player?.setPlaybackSpeed(playbackSpeed)
    }

    // These getters may be called from ANY thread (Capacitor plugin, MediaSession binder), so
    // they read the @Volatile snapshots — NEVER the ExoPlayer instance directly (which would throw
    // "Player is accessed on the wrong thread").
    fun isPlaying(): Boolean = cachedIsPlaying

    /** True when a track is loaded and playback is only paused (not ended/idle) — i.e. a play
     *  press should RESUME it rather than reload from the start. False when nothing is prepared,
     *  so the caller does a fresh (cold) start. */
    fun isResumable(): Boolean =
        cachedHasMediaItem &&
            cachedPlaybackState != Player.STATE_IDLE &&
            cachedPlaybackState != Player.STATE_ENDED

    fun currentPositionMs(): Long = cachedPositionMs

    /** The index of the track currently loaded (within the cold list or single load). */
    fun currentIndex(): Int = currentIndex

    companion object {
        /** [setVerseGap] value for a silence as long as the verse that just played. */
        const val GAP_VERSE_LENGTH = -1L

        /** What still plays of a verse after a seek past the end of its file. */
        private const val VERSE_TAIL_MS = 1000L
    }

    fun release() = main.post {
        main.removeCallbacks(positionPoller)
        player?.release()
        player = null
        inGap = false
        coldList = emptyList()
        cachedIsPlaying = false
        cachedHasMediaItem = false
        cachedPlaybackState = Player.STATE_IDLE
        cachedPositionMs = 0L
    }
}
