/**
 * NATIVE AUDIO OUTPUT (Android and iOS)
 *
 * A thin bridge that lets the JS playback brain (usePlaybackQueue) drive the native
 * player (ExoPlayer, or AVPlayer on iOS) instead of the WebView <audio> element. The brain stays the
 * single source of truth for queue/repeat/range/page logic; this only handles OUTPUT:
 * "play this resolved file/URL", "pause", "seek", and "tell me when the track ended".
 *
 * Why: the native player needs no running WebView, which is what lets Android Auto and
 * CarPlay start playback on their own and keeps it going behind a locked screen. On the web
 * this module is unused (isNativeOutput() returns false) and the <audio> element plays.
 */

import { Capacitor } from "@capacitor/core";
import { DrivingMode } from "../native/driving-mode.plugin";
import { getNativeAudioUri } from "./audio-cache.service";
import { getColdStartUri } from "./audio-file-cache.service";

/** True in the apps, where playback output goes through the native player. */
export function isNativeOutput(): boolean {
  return Capacitor.isNativePlatform();
}

// The latest verse asked for wins: an older one whose download ends later must not replace it, nor
// play after a stop.
let latestVerse = 0;

/** Forget a verse that is still downloading, so it doesn't play when it arrives. */
export function dropPendingVerse(): void {
  latestVerse++;
}

/**
 * iOS: ask for the session that went on while this web view slept or the car started it. It comes
 * back as an "adoptNative" carAction, or "stop" when its range finished; nothing comes when nothing
 * changed. False on Android, where the brain asks with nativeGetState instead.
 */
export async function nativeHandOver(): Promise<boolean> {
  if (Capacitor.getPlatform() !== "ios") return false;
  await DrivingMode.handOver().catch(() => {});
  return true;
}

/**
 * Resolve a verse to its native file:// URI and play it on the native player.
 * `index` is the queue index (echoed back in nativeTrackEnded so the brain knows
 * which track finished), and `versePlay` which play of the verse this is, from 1.
 * Says "superseded", and plays nothing, when another verse was asked for or
 * playback was stopped during the download.
 */
export async function nativePlayVerse(
  reciter: string,
  sura: number,
  aya: number,
  index: number,
  title: string,
  versePlay: number,
  signal?: AbortSignal,
): Promise<"superseded" | void> {
  const verse = ++latestVerse;
  const uri = await getNativeAudioUri(reciter, sura, aya, signal);
  if (verse !== latestVerse) return "superseded";
  await DrivingMode.loadNativeTrack({ url: uri, index, title, autoplay: true, versePlay });
}

/**
 * Push the whole resolved queue to native so cold-start car playback can begin instantly
 * from the persisted list. Each verse resolves to a cached file:// URI if available, else
 * its remote https:// URL (ExoPlayer streams https directly). We must NOT drop uncached
 * verses — when this runs, the live path has only just started downloading, so most aren't
 * cached yet. Dropping them would persist a near-empty list and cold start would play
 * nothing (the exact bug we're fixing). One bad resolution is replaced with "" and only
 * trailing/leading empties are trimmed; gaps would misalign indices, so we keep order and
 * let ExoPlayer skip an occasional bad item.
 */
export async function pushNativeQueue(
  reciter: string,
  queue: Array<{ sura: number; aya: number }>,
  startIndex: number,
  title: string,
): Promise<void> {
  // Announce the queue straight away. Resolving the urls below takes one request per uncached verse,
  // and if the app is closed before that finishes, native must not continue the PREVIOUS queue.
  // With no urls, native builds them itself where it can.
  void DrivingMode.setNativeQueue({
    urls: [],
    startIndex,
    title,
    autoplay: false,
    sura: queue[0]?.sura ?? 0,
    reciter,
    verses: verseKeys(queue),
  }).catch(() => {});
  await resolveNativeQueue(reciter, queue, startIndex, title);
}

function verseKeys(queue: Array<{ sura: number; aya: number }>): string {
  return queue.map(({ sura, aya }) => `${sura}:${aya}`).join(",");
}

// The latest resolve wins, so an older queue's slow urls can't overwrite a newer queue.
let latestResolve = 0;

/** Replace native's persisted urls with the resolved ones (cached files where available). */
export async function resolveNativeQueue(
  reciter: string,
  queue: Array<{ sura: number; aya: number }>,
  startIndex: number,
  title: string,
): Promise<void> {
  const resolve = ++latestResolve;
  const uris = await Promise.all(
    queue.map(async ({ sura, aya }) => {
      try {
        return await getColdStartUri(reciter, sura, aya);
      } catch {
        return "";
      }
    }),
  );
  if (resolve !== latestResolve) return;
  // Keep index alignment: only drop entries if ALL are empty (nothing resolved).
  const anyResolved = uris.some((u) => u.length > 0);
  if (!anyResolved) return; // nothing to persist; leave any prior queue intact
  await DrivingMode.setNativeQueue({
    urls: uris,
    startIndex,
    title,
    autoplay: false,
    // The surah of this (single-surah) queue, so native can restore page-nav / repeat-page /
    // duration if it has to self-advance after the app/brain is closed.
    sura: queue[0]?.sura ?? 0,
    // The reciter (numeric id or slug), so a native stall fallback keeps the SAME reciter when
    // it rebuilds the surah URLs — otherwise it could switch to the default reciter.
    reciter,
    // Which verses the URLs are, so a brain reopened mid-playback can adopt this exact range.
    // Native drops empty URLs, so an unresolved verse must be left out here too to stay aligned.
    verses: verseKeys(queue.filter((_, i) => uris[i].length > 0)),
  });
}

/**
 * Hand native the range's exact verse durations (seconds, aligned with `queue`), so it can turn a
 * car / notification seek into a verse and an offset itself when the WebView is frozen.
 */
export function pushVerseDurations(
  reciter: string,
  queue: Array<{ sura: number; aya: number }>,
  perVerseSec: number[],
): void {
  if (!perVerseSec.some((sec) => sec > 0)) return;
  void DrivingMode.setVerseDurations({
    reciter,
    verses: verseKeys(queue),
    durationsMs: queue.map((_, i) => Math.round((perVerseSec[i] ?? 0) * 1000)),
  }).catch(() => {});
}

/**
 * Play the bismillah (1:1) as a one-shot intro on ExoPlayer and resolve when it ends.
 * Uses a one-time listener on the 'nativeIntroEnded' carAction. Falls back to a timeout
 * so a missing/failed intro never blocks the first verse.
 *
 * Resolves true if native already moved on without us (this WebView was frozen when the intro
 * ended, so its watchdog started the queue). The caller must then re-sync, not play verse 1.
 */
export async function nativeBismillahIntro(reciter: string): Promise<boolean> {
  let uri: string;
  try {
    uri = await getNativeAudioUri(reciter, 1, 1);
  } catch {
    return false; // can't fetch bismillah — skip silently
  }

  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      handle?.remove();
      clearTimeout(timer);
      // Tell native we're alive before fetching verse 1, so its watchdog waits for a slow download.
      DrivingMode.ackTrackEnded()
        .then((r) => resolve(r?.stale === true))
        .catch(() => resolve(false));
    };
    let handle: { remove: () => void } | undefined;
    // Safety timeout: bismillah is short; never wait more than 15s.
    const timer = setTimeout(finish, 15000);
    void DrivingMode.addListener("carAction", (event) => {
      if (event.action === "nativeIntroEnded") finish();
    }).then((h) => {
      handle = h;
      if (settled) h.remove();
    });
    void DrivingMode.playNativeIntro({ url: uri }).catch(() => finish());
  });
}

export function nativePause(): void {
  void DrivingMode.nativePause().catch(() => {});
}

export function nativeStop(): void {
  dropPendingVerse();
  void DrivingMode.nativeStop().catch(() => {});
}

export function nativeResume(): void {
  void DrivingMode.nativePlay().catch(() => {});
}

export function nativeSeek(positionMs: number): void {
  void DrivingMode.nativeSeek({ positionMs }).catch(() => {});
}

export function nativeSetSpeed(speed: number): void {
  void DrivingMode.nativeSetSpeed({ speed }).catch(() => {});
}

/** The silence after every verse: seconds (0 = none), or "ayah" for the verse's own length. */
export function nativeSetVerseGap(gap: number | "ayah"): void {
  void DrivingMode.nativeSetVerseGap({ seconds: gap === "ayah" ? -1 : gap }).catch(() => {});
}

/** Read the native player's position so the brain can re-sync after the WebView was frozen
 *  (phone locked) while native kept advancing the range. */
export async function nativeGetState(): Promise<{
  nativeDriving: boolean;
  coldIndex: number;
  versePlay?: number;
  positionMs: number;
  playing: boolean;
  resumable?: boolean;
}> {
  try {
    return await DrivingMode.getNativeState();
  } catch {
    return { nativeDriving: false, coldIndex: -1, positionMs: 0, playing: false };
  }
}
