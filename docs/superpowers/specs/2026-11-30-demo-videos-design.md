# Feature demo videos — design

Date: 2026-11-30 · Status: **paused** — draft, two open questions for the
owner (below), then owner approval, then a plan.

## Open questions (owner)

1. **Will recite mode (and the Similar Verses quiz) go behind Rafeeq Pro
   while these clips are live?** Both are free today only because
   `REACT_APP_PRO_GATE` and the broker's `REQUIRE_PRO` are off. If they
   may go Pro: clip 1's caption and `youtube.md` must say "Rafeeq Pro",
   and the runner needs a way to run as Pro (test account or similar),
   or re-runs hit the paywall.
2. **Whose recitation audio is heard?** Clip 4 plays a reciter; clip 1
   feeds a recording in as "the user reciting". Famous reciters often get
   YouTube Content ID claims (muted, monetised or blocked). Options:
   accept the risk; use the owner's own voice (or another recitation they
   have rights to) for clip 1; or a reciter known to be safe. Decide
   before rendering — changing it later means re-rendering both clips in
   both languages.

## Intent

Short how-to clips that teach Rafeeq's users how to operate the app, one
feature per clip. The welcome slides and spotlight tours already exist in
the app; the clips cover what still text can't: a feature in motion,
start to finish. They go on YouTube (a playlist, and as Shorts). Playing
them from inside the app is a possible later step, so the clips are cut
so they can be reused there without re-recording.

## Goals

- 8 clips × 2 languages = **16 MP4 files**, one per feature per language.
- Each clip is **vertical 9:16, 1080×1920, ≤ 60 s** so the same file
  works as a YouTube Short and in a normal playlist.
- **Text-only**: on-screen captions plus a gold touch dot marking where
  each tap/long-press/swipe happens. No voice.
- The Arabic clip shows the app in Arabic (RTL) with Arabic captions;
  the English clip shows the app in English with English captions.
- **Fully re-runnable**: one command regenerates every clip (or one clip)
  from scripts, so a UI change means a re-run, not a re-shoot.
- The owner never records anything by hand.

## Non-goals

- Android Auto (owner dropped it).
- Voice-over, text-to-speech, background music.
- Playing videos inside the app (possible later, separate work).
- Uploading to YouTube — the owner uploads. (A small titles/descriptions
  file is produced to paste from — see Deliverables.)
- A Play listing promo video, and the foreground-service compliance video
  (A5, already done).

## Anti-goals (fail even if it "works")

- Any of the owner's personal data on screen (account, notes, location,
  notifications from other apps).
- Welcome slides, spotlight tours or What's new decks popping up mid-clip.
- Captions that mistranslate or misname a religious term — captions must
  use the app's own terms (e.g. وضع التسميع, المتشابهات, أذكاري).
- Music. For a Quran app many users object to it; the only audio is the
  Quran audio a feature itself plays.
- A one-off pipeline that only works once — if a re-run after a small UI
  change needs hand edits everywhere, it has failed.

## Constraints

- **Device:** the existing Android emulator AVD `Pixel_8_Pro`
  (Android 36.1, google_apis_playstore, x86_64) in
  `%LOCALAPPDATA%\Android\Sdk`. No real phone.
- **App build:** the existing debug APK
  `android/app/build/outputs/apk/debug/Rafeeq-1.1.0-debug.apk`
  (built 2026-11-23 from `409439c`, current `main`). Do not rebuild the
  app (owner builds it themselves). Package id `com.rafeeq.quranquiz`.
  Being a debug build, its WebView is debuggable.
- **Tools present:** `@playwright/test` (project devDependency),
  `adb` and `emulator` in the Android SDK (not on PATH).
  **ffmpeg is not installed** — install it with `winget`.
- `adb screenrecord` captures **no audio** and has a 3-minute cap per
  file (fine for ≤ 60 s clips).
- Project rules in `CLAUDE.md` apply to any code touched; this work adds
  no app code.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Script the app in a desktop browser (Playwright, phone viewport) | Repeatable, but native-only features (prayer location, alarms, notifications, background controls) can't be shown |
| B | Owner records each clip by hand on the phone, captions added after | Real, but 16 manual takes, retakes on slips, re-shoot on every UI change; owner doesn't want to record |
| C | A + hand-recorded inserts for native moments | Repeatable for most, but still needs the owner to record |
| **D (chosen)** | **Script the real installed app on the emulator** | Everything native works; fully repeatable; no manual recording. Costs: emulator set-up and mapping WebView coordinates to screen pixels for the touch dot |

Owner picked D, with Android Auto dropped and the existing APK used.

## How it works (decided)

1. **Emulator prep (once per run):** boot `Pixel_8_Pro`; set the screen
   to exactly 9:16 with `adb shell wm size 1080x1920` (and a matching
   `wm density`, ≈ 420) so the app lays out natively at the target size,
   no cropping; turn on System UI demo mode (fixed clock, full battery,
   full signal, no notification icons); install the APK; pre-grant
   `RECORD_AUDIO`, location and notification permissions with
   `pm grant`; set the GPS with `adb emu geo fix` to **Makkah**
   (21.4225 N, 39.8262 E). Restore `wm size`/`density` at the end.
   **System language follows the clip language** (Claude's call): the
   Arabic pass runs the emulator in Arabic and the English pass in
   English, so the notification shade, media controls and alarm screen
   match the app. Runs are grouped by language — one locale switch per
   pass (e.g. booting with `emulator -change-locale ar`), restored after.
2. **Driving the app:** Playwright's Android support attaches to the
   app's WebView over adb, so clip scripts use the same selectors/tour
   ids the app already tags (`tourAttr("…")`). Anything outside the
   WebView (notification shade, alarm screen, system dialogs) is driven
   with `adb shell input` / `cmd statusbar expand-notifications`.
3. **Clean state per clip:** clear app data (`pm clear`), relaunch, then
   seed `localStorage` before the app reads it: onboarding marked done
   (`rafiq_onboarding_v1`, all tours and release keys seen), language
   (`ar` / `en`), and the clip's demo data (e.g. a Hifz plan with a
   streak, a part-filled tracker week). Never signed in. Same theme
   (the app's default) in every clip.
4. **Recording:** `adb shell screenrecord` (1080×1920, 30 fps) wraps each
   scripted run; the raw file is pulled to the PC.
5. **Event log:** while running, each clip script writes a timeline JSON:
   for every step, its start time, caption key, and the tap/long-press/
   swipe screen coordinates (WebView CSS coords converted to screen
   pixels using the WebView's offset and device pixel ratio).
6. **Overlays in post:** caption cards and the touch dot are drawn as
   **PNGs rendered by Playwright from HTML/CSS** (so Arabic is shaped
   and RTL correctly, in the app's fonts), then composited with ffmpeg
   `overlay … enable='between(t,a,b)'` from the timeline. This also lets
   overlays sit on top of native screens like the notification shade.
7. **Audio:** clips are silent except where the feature itself plays
   Quran — playback (the reciter audio) and recite mode (the recitation
   fed in as the "microphone"). Since screenrecord has no audio, the
   known source MP3 is muxed in post, aligned from the timeline (the
   step where playback/recording starts).
8. **Recite mode input:** the WebView's `getUserMedia` is overridden
   (init script) with a decoded recitation MP3 — the same trick used to
   test recite tours in a browser (download.quranicaudio.com sends CORS).
   Recite needs network (Soniox via the token broker), as in normal use.
9. **Encode:** H.264 + AAC MP4, 1080×1920, 30 fps, to the output folder.

### Look of the overlays

- **Caption card:** one short line (two at most), on a dark translucent
  rounded card, light text, a thin gold edge — gold for text/edges and
  green only as fills, as everywhere in the app. Placed in the upper-
  middle of the frame, clear of YouTube Shorts' bottom ~20% and right-hand
  buttons. Fades in/out with its step; ~2.5 s minimum on screen.
- **Touch dot:** the gold dot the tours use (`.ob-touch-*` in
  `onboarding.css`): a ripple on tap, held on long-press, travels on swipe.
- **Opening card (~1.5 s):** app icon + feature name. **End card
  (~2 s):** "Rafeeq" + "Get it on Google Play" text (no Google badge
  artwork).

### Caption text

Captions are drawn from the app's own tour copy in
`src/app/features/onboarding/onboardingCopy.ts` (already written and
reviewed in both languages), shortened where needed. New lines not in
the tour copy are written in both languages and kept in one file per
language beside the clip scripts, so wording is reviewed in one place.

## The 8 clips

Order and contents are a starting storyboard; each should land at
30–60 s. Pro-only features are left out (debug build, no account).

1. **Recite mode — وضع التسميع.** Open Al-Fatiha → hide the verses →
   long-press play to start recite mode → recite (fed audio): what
   Rafeeq hears appears, verses reveal word by word with the green glow →
   a mistaken word turns red → "Stuck?" reveal next word → stop.
2. **Hifz plan.** Hifz tab → add what you know (e.g. Juz 'Amma) → set the
   per-session goal → build the plan → dashboard: today's sessions,
   mark a session done → the streak → set the daily streak reminder time.
3. **Quiz — Similar verses.** Quiz tab → the three quiz types → Similar
   Verses → Advanced → "Between surahs only" → pick scope and number of
   questions → start → answer two questions (one right, one wrong to show
   the feedback).
4. **Listening.** Mushaf → tap play → the playback sheet: choose a range,
   quick select, reciter, speed & repeat → play: the verse highlights
   follow the reciter → leave the app → pause/next from the notification.
5. **Prayer times & alarms.** More → Prayer times (Makkah) → next prayer
   countdown → Qibla → set an alarm before Fajr (suhoor) → Sunnah
   fasting reminders on → an alarm ringing.
6. **Worship tracker.** More → Worship Tracker → log acts done today →
   a locked act ("not yet") → long-press shortcut to azkar → past days
   strip → settings & scoring help.
7. **Feelings — مشاعري.** More → Feelings → pick a feeling → verses for
   you → open one in the Quran → back → duas with their source.
8. **Reading the mushaf.** Swipe pages → surah/juz picker jump →
   long-press a word: verse sheet → tafsir → bookmark it and add a note →
   open bookmarks → double-tap for distraction-free reading.

## Deliverables and where they go

- `tools/demo-videos/` (beside `tools/recite-harness/`): the runner, one
  script per clip, the demo-data seeds, caption text files (`en`, `ar`),
  the overlay HTML templates, and a README with the one command to run
  everything or a single clip/language.
- Output to `tools/demo-videos/out/` — **git-ignored** (large binaries):
  `NN-<feature>-<lang>.mp4`, e.g. `01-recite-ar.mp4`.
- `tools/demo-videos/youtube.md`: per-clip title and description in both
  languages, ready to paste when uploading.
- This spec in `docs/superpowers/specs/`.

## Left to the builder

- Exact `wm density`, demo-mode clock time, step timings and pauses.
- How each clip's demo data is shaped (which localStorage keys/stores),
  read from the feature code.
- **The red-word moment (clip 1):** producing a recitation with a
  deliberate mistake (e.g. splicing a different word's audio into the
  Fatiha MP3). If it can't be made reliable, drop that step.
- **The alarm-ringing moment (clip 5):** the emulator image isn't
  rootable, so the clock can't be moved. Options: pick a GPS location
  where a prayer (± the alarm offset) falls a minute or two after the
  run starts, or set the alarm offset to land just ahead. If neither is
  reliable, end the clip on the alarm set, without the ring.
- Whether Playwright's Android WebView attach works on this emulator; if
  not, fall back to Chrome DevTools Protocol directly via
  `adb forward … localabstract:webview_devtools_remote_<pid>`.
- Overlay timing/animation details, within the look above.
