package com.rafeeq.quranquiz.auto

import android.util.Log
import com.rafeeq.quranquiz.BuildConfig
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * RafeeqQfApi — minimal native client for the Quran Foundation verse timings.
 *
 * Used ONLY by the native playback path to fetch how long each verse of a surah is, so the car's
 * duration bar and seeks are correct without the JS brain. The web/JS
 * path keeps using its own client (quran-api.client.ts); this mirrors just the token-broker
 * POST + the one GET we need.
 *
 * Auth: POST the token broker (holds the OAuth secret server-side) → {access_token, expires_in};
 * then GET the timings with authorization/x-auth-token/x-client-id headers. The
 * broker URL + client id come from BuildConfig (injected from the same root .env as the web
 * build), so there are no duplicated/hardcoded values.
 *
 * All calls are blocking and MUST run off the main thread (see RafeeqMediaService usage).
 */
object RafeeqQfApi {

    private const val TAG = "RafeeqQfApi"

    @Volatile private var cachedToken: String? = null
    @Volatile private var tokenExpiryMs: Long = 0L

    private fun configured(): Boolean =
        BuildConfig.QF_TOKEN_BROKER_URL.isNotEmpty() &&
            BuildConfig.QF_CONTENT_API_BASE.isNotEmpty()

    /** Get a cached access token, refreshing via the broker when missing/near expiry. */
    @Synchronized
    private fun getToken(forceRefresh: Boolean): String? {
        val now = System.currentTimeMillis()
        if (!forceRefresh) {
            val t = cachedToken
            if (t != null && tokenExpiryMs - 60_000 > now) return t
        }
        return try {
            val conn = (URL(BuildConfig.QF_TOKEN_BROKER_URL).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 8000
                readTimeout = 8000
                doOutput = false
            }
            val code = conn.responseCode
            if (code !in 200..299) {
                Log.w(TAG, "token broker HTTP $code")
                conn.disconnect()
                return null
            }
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            conn.disconnect()
            val json = JSONObject(body)
            val token = json.optString("access_token", "")
            val expiresIn = json.optLong("expires_in", 3600L)
            if (token.isEmpty()) return null
            cachedToken = token
            tokenExpiryMs = now + expiresIn * 1000L
            token
        } catch (e: Exception) {
            Log.w(TAG, "token fetch failed: ${e.message}")
            null
        }
    }

    /** GET a content API path, or null on failure. Handles auth headers and one 401-retry. */
    private fun getJson(path: String): JSONObject? {
        if (!configured()) return null

        // One retry: a 401 forces a token refresh.
        for (attempt in 0..1) {
            val token = getToken(forceRefresh = attempt > 0) ?: return null
            try {
                val conn = (URL(BuildConfig.QF_CONTENT_API_BASE + path).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 8000
                    readTimeout = 8000
                    setRequestProperty("accept", "application/json")
                    setRequestProperty("authorization", "Bearer $token")
                    setRequestProperty("x-auth-token", token)
                    if (BuildConfig.QF_CLIENT_ID.isNotEmpty()) {
                        setRequestProperty("x-client-id", BuildConfig.QF_CLIENT_ID)
                    }
                }
                val code = conn.responseCode
                if (code == 401 && attempt == 0) { conn.disconnect(); continue }
                if (code !in 200..299) {
                    Log.w(TAG, "HTTP $code for $path")
                    conn.disconnect()
                    return null
                }
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                conn.disconnect()
                return JSONObject(body)
            } catch (e: Exception) {
                Log.w(TAG, "$path failed: ${e.message}")
                return null
            }
        }
        return null
    }

    /** How long each verse of a surah is, by "sura:aya". Empty when nothing could be fetched. */
    fun fetchVerseDurationsMs(reciter: String, sura: Int): Map<String, Long> {
        val recordingId = RafeeqAudioUrls.timestampReciterId(reciter)
        val recitationId = recordingId ?: reciter.takeIf { it.toIntOrNull() != null } ?: return emptyMap()
        val files = getJson("/recitations/$recitationId/by_chapter/$sura?fields=duration&per_page=300")
            ?.let(RafeeqSeek::parseFileDurations) ?: emptyMap()
        val recording = recordingId?.let { getJson("/chapter_recitations/$it/$sura?segments=true") }
            ?.let(RafeeqSeek::parseRecordingDurations) ?: emptyMap()
        return RafeeqSeek.bestDurations(files, recording)
    }
}
