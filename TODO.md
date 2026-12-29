# TODO

Rafeeq is live on Google Play (production), versionCode 29 (1.1.0); 35 is the next production build.

## Next up

1. [ ] **Free release** (below).
2. [ ] **Later**: Apple sign-in and the rest of the iPhone work are in
       `APPLE-TODO.md`.

### Free release

The app has no paid part any more: no paywall, no RevenueCat, and recite, Hifz
streak restore and sync are free. On Android recite uses Tasmee, on the phone.
RevenueCat showed 0 active subscriptions and 0 trials on 2026-12-23.

- [ ] **Test version 35 before production.** Seek in the car, go through "Recordings
      of recite sessions" below, then check recite in the viewer and both quizzes in airplane
      mode too.
- [ ] **Stop sales in Play Console** once the free build is live on production:
      deactivate the `monthly` and `yearly` base plans of `rafeeq_pro`, then
      check again that nobody is subscribed. Not earlier: the live build still
      has the paywall, and with no plans nobody new could unlock recite.
- [ ] **Store forms and texts.** Written, not submitted: the listing is in
      `PLAY-LISTING-COPY.md`, the form answers and their order in
      `PLAY-CONSOLE-PREP.md` §0 and §2. The voice and purchase answers come off
      only after version 30 or later has replaced every older one.
- [ ] **Check the Data safety additions** before submitting: religious beliefs
      (synced prayers and fasts), search history (synced recent searches) and
      approximate location (used to look up the town name). It's your
      declaration, so read the reasons in `PLAY-CONSOLE-PREP.md` §2 first.
- [ ] **Families policy label.** The live Play page says "Committed to follow
      the Play Families Policy", but the app is meant for ages 13 and over.
      Check App content → Target audience in Play Console.
- [ ] **New Play screenshots** (doesn't block the release). The ones in
      `play-assets/` are from August 2026 and don't show prayer times, widgets
      or the worship tracker.
- [ ] **Keep the servers as they are for now.** Leave the broker's
      `REQUIRE_PRO = "true"`: older app versions still use Soniox, and
      turning it off would let anyone run up its cost. Keep the RevenueCat
      project and its secret key too: the `delete-account` function stops with
      an error without them. Take that step out of the function first.
- [ ] **Two accounts on one phone.** Sign in with one Google account, add a
      note and wait for "Synced", sign out, then sign in with another. The app
      must ask what to do with the phone's data before anything syncs. Try
      both answers, and check the first account still has its note.
- [ ] **iPhone recite.** Tasmee is ported to iOS but untested there: do the
      recite checks in `APPLE-TODO.md` §5.

### Recordings of recite sessions: before the build that has them

- [x] **Policy pages first.** The new text of `privacy.html` and
      `privacy-ar.html` went live on 2026-12-29.
- [ ] **On a phone:**
  - "Hear me" on ten slips starts at or just before the right ayah. Try the
    short surahs of Juz Amma too.
  - A 20-minute session: size, time to prepare the sound, and no slowdown.
  - A full disk, and closing the app during reciting.
  - Leaving the app and locking the phone while reciting, for 10 seconds: it
    says "Reciting is paused", then goes on with the start sound, and the review
    plays both parts. For 11 minutes: the review opens on return.
  - A call while reciting, answered and declined: it goes on afterwards.
  - Leaving while the reciter's ayah plays: the microphone stays off until the
    return.
  - Save, close the app, open the list again: the sound still plays. Save an
    eleventh.
  - The bookmark comes back every way Recite Mode can end.
  - Both themes, both languages, odd and even pages, a small phone, landscape.

### On-device recite engines: device test (Android)

Tasmee is the engine people get. Tilawa and TajweedFormer stay in the code and
have no screen to pick them: in a debug build, set `rafiq_recite_engine_v2` in
localStorage to `tilawa` or `tajweedformer` (through `chrome://inspect`).
TajweedFormer also needs your Quran Lab key. In debug builds the
app now warms the saved engine at launch, so the first session after a
restart does not wait for it.

- [ ] **Tasmee compileSdk workaround.** The Tasmee library says it needs
      compileSdk 37; the app stays on 36, so `android/app/build.gradle`
      switches off Gradle's AAR-metadata check (`checkDebugAarMetadata` /
      `checkReleaseAarMetadata`). Remove that block when the app moves to
      compileSdk 37 (the AGP 9 / Capacitor 9 upgrade).
- [ ] **Recitation that never pauses.** Recite mode with Tasmee, on a phone:
  1. Read 2:255 to 2:257 in one go, hardly pausing: words keep showing, and
     recite mode does not close.
  2. Without pausing: repeat half an ayah, then skip a few words. The page
     catches up within a few words, with no burst of red.
  3. Stop reciting: the mic closes by itself after about 20 seconds.
  4. The same in a quiz answer.
- [ ] **Tasmee 0.8.1.** Before merging `feat/tasmee-0.8.1`, with Tasmee:
  1. Start in the middle of a page.
  2. The isti'adhah and basmala, then an ayah, in one breath: its first word
     must not be red.
  3. Repeat an ayah without pausing, then go back one ayah without pausing:
     no burst of red words, and the ayah's first words are not red.
  4. Jump to another ayah on the page, then to another page.
  5. Cross into a new surah, with the basmala.
  6. One wrong word and one skipped word: both red, nothing else.
  7. A quiz question with 1, 2 and 3 hidden words.
  8. Search by voice.
  9. All of it again in airplane mode.
- [ ] **Tajweed notes.** Before merging `feat/tajweed-notes`, with Tasmee:
  1. In at least three different ayahs each, on purpose: a wrong harakah; a
     long madd read short; a ghunnah left out; an ikhfa read as a plain noon;
     a qalqalah left out at a stop. Write down how many were caught.
  2. Read a full page carefully, twice. Count the false notes of each kind.
     **More than one false note of a kind on a page, or a kind never caught:
     take it out of `SHOWN_REASONS` (`tajweedNotes.ts`).**
  3. Stop in the middle of a phrase with a slip in it: it is in the review.
  4. Go back to the start of an ayah and read it properly: its note goes.
  5. Hear an ayah from the bar, and from the review: from the bar the mic
     comes back after it, from the review it stays off.
  6. Turn "Tajweed notes" off in Settings: orange goes, wrong harakat stay
     red.
  7. A quiz answer with a wrong harakah: still accepted, as before.
  8. Stop, then start again at once: no word or note of the first recording
     shows in the second.
  9. Start on an ayah that resembles others: no note names an ayah that was
     not recited. If one does, keep notes only for ayahs the session landed on.
  10. Read Al-Mulk 1-7 without pausing: each ayah gets its notes as the next
      one starts, and no first word of an ayah is lost or red. If one is, take
      the cut out (`AyahCut`, Android and iOS).
- [ ] **Per engine (Tasmee, Tilawa, TajweedFormer).** Al-Fatiha; a page in Al-Baqarah; a
      page crossing a surah boundary; one wrong word; one skipped word; one
      repeated ayah; a quiz question with 1 to 3 hidden words. Then repeat
      in airplane mode, after the engine has downloaded and the test pages have
      been opened once online.
- [ ] **Tilawa quiz with 1 hidden word.** Does recite start at the right
      word (the hidden one is not marked as missed)?
- [ ] **Warm-up at launch.** With Tilawa saved, close the app fully, reopen
      it and start a quiz recite at once: it should listen without a long
      wait.
- [ ] **Search by voice (Tasmee).** Never run with a real voice yet. In
      Search, tap the mic, in airplane mode too, and recite: a verse from its
      start and from its middle; one after the isti'adhah and basmala (it must
      not answer 16:98 or 1:1); the start of Al-Kahf after the basmala (not
      Al-Fatiha); Al-Fatiha; a phrase found in many verses. Refuse the mic
      once, leave the page while listening, and start a search while a
      recitation is playing.
- [ ] **Repeat an ayah without pausing (Tasmee).** It should find its place
      again without a burst of red words.
- [ ] **Quiz speed.** Move quickly from one quiz question to the next,
      especially on an older phone (Android 8 to 9): the mic must keep
      working.
- [ ] **Surah crossing (Tasmee).** Crossing into the next surah: the basmala
      at the start of the new surah must not show red words.
- [ ] **ONNX telemetry hook.** The ONNX Runtime startup usage-reporting hook
      is removed in `AndroidManifest.xml`: check Tilawa still recognises
      speech and logcat shows no ORTTelemetry warnings.
- [ ] **Switching engines.** In a debug build, change `rafiq_recite_engine_v2`
      between `tilawa` and `tasmee`, then start recite right away: the mic must
      open. Try both directions.
- [ ] **Leaving at the microphone prompt.** With the microphone permission
      reset, start recite, leave the page while the prompt is up, then
      allow it: the mic must not open.
- [ ] **Tilawa first download.** The first use downloads about 33 MB once
      (model + reference data), with no progress shown. Check that recite works
      offline afterwards.
- [ ] **Logs.** Collect `chrome://inspect` logs filtered on `[recite-stream]`.
- [ ] **Judge each engine on:** hears right, matches, shows mistakes, fast
      and reliable.
- [ ] **TajweedFormer key.** Get a development key from sdk.quranlab.ai for
      `com.rafeeq.quranquiz` and put it in `~/.gradle/gradle.properties` as
      `quranlabKey=...`, or in `android/local.properties` as
      `QURANLAB_KEY=...` (never in the repo). Then make a new debug build.
      A phone with an unlocked bootloader cannot open the model.
- [ ] **TajweedFormer first use.** It downloads about 57 MB once, with no
      progress shown. Check that logcat (`TajweedBackend`) has no "word count"
      warning: one means words may be marked one place off (it compares totals
      only).
- [ ] **TajweedFormer place and mistakes.** Start mid-page; jump to another
      page; repeat an ayah; cross into a new surah with the basmala; recite
      ayahs that repeat (Ar-Rahman). Its place finding and word marking are
      our own code, tested only with simulated recitation so far.
- [ ] **TajweedFormer before it could ship.** Its licence (NPL-1.3) forbids
      charging for what it powers. Its analytics are always on, and it may ask reciters to share recordings with Quran
      Lab. Settle these first if it wins the test.
