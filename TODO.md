# TODO

Rafeeq is live on Google Play (production), versionCode 29 (1.1.0); 30 is on closed testing.

## Next up

1. [ ] **Supabase Free to Pro** before synced data builds up (Free has
       no backups; `sync_items` holds the notes, bookmarks, progress and
       settings of everyone signed in, now that sync is free). Deferred by the owner on 7 Nov 2026.
2. [ ] **Free release** (below).
3. [ ] **Later**: Apple sign-in and the rest of the iPhone work are in
       `APPLE-TODO.md`.

### Free release

The app has no paid part any more: no paywall, no RevenueCat, and recite, Hifz
streak restore and sync are free. On Android recite uses Tasmee, on the phone.
RevenueCat showed 0 active subscriptions and 0 trials on 2026-12-23.

- [x] **Build 30**: signed, and on closed testing since 24 Dec 2026.
- [ ] **Test version 30 from closed testing.** Check recite in the viewer and both quizzes in airplane
      mode too.
- [ ] **Stop sales in Play Console** once the free build is live on production:
      deactivate the `monthly` and `yearly` base plans of `rafeeq_pro`, then
      check again that nobody is subscribed. Not earlier: the live build still
      has the paywall, and with no plans nobody new could unlock recite.
- [ ] **Store forms and texts.** Written, not submitted: the listing is in
      `PLAY-LISTING-COPY.md`, the form answers and their order in
      `PLAY-CONSOLE-PREP.md` §0 and §2. The voice and purchase answers come off
      only after version 30 has replaced every older one.
- [x] **Privacy policy and terms**: updated online 24 Dec 2026; they say the
      app asks before it syncs.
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
- [ ] **iPhone recite.** Tasmee is ported to iOS but has never run on an
      iPhone: do the recite checks in `APPLE-TODO.md` §5.

### On-device recite engines: device test (Android)

Tasmee is the engine people get. Tilawa and TajweedFormer stay in the code and
have no screen to pick them: in a debug build, set `rafiq_recite_engine_v2` in
localStorage to `tilawa` or `tajweedformer` (through `chrome://inspect`).
TajweedFormer also needs your Quran Lab key. In debug builds the
app now warms the saved engine at launch, so the first session after a
restart does not wait for it.

- [ ] **Build.** `npx cap sync android`, then a debug build. If it reports
      duplicate classes or a kotlinx-coroutines clash between the engine
      AARs and Media3, tell Claude before testing anything.
- [ ] **Tasmee compileSdk workaround.** The Tasmee library says it needs
      compileSdk 37; the app stays on 36, so `android/app/build.gradle`
      switches off only Gradle's AAR-metadata check
      (`checkDebugAarMetadata` / `checkReleaseAarMetadata`). Confirm the
      debug and release builds succeed and recite works. Remove that block
      when the app moves to compileSdk 37 (the AGP 9 / Capacitor 9 upgrade).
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
- [ ] **Switching engines.** In Settings switch between Tilawa and Tasmee,
      then start recite right away: the mic must open. Try both directions.
- [ ] **Leaving at the microphone prompt.** With the microphone permission
      reset, start recite, leave the page while the prompt is up, then
      allow it: the mic must not open.
- [ ] **Tilawa first download.** The first use downloads about 33 MB once
      (model + reference data). Check the percentage shows in Settings and
      that recite works offline afterwards.
- [ ] **Logs.** Collect `chrome://inspect` logs filtered on `[recite-stream]`.
- [ ] **Judge each engine on:** hears right, matches, shows mistakes, fast
      and reliable.
- [ ] **TajweedFormer key.** Get a development key from sdk.quranlab.ai for
      `com.rafeeq.quranquiz` and put it in `~/.gradle/gradle.properties` as
      `quranlabKey=...`, or in `android/local.properties` as
      `QURANLAB_KEY=...` (never in the repo). Then make a new debug build.
      A phone with an unlocked bootloader cannot open the model.
- [ ] **TajweedFormer first use.** It downloads about 57 MB once. Check the
      percentage shows in Settings, and that logcat (`TajweedBackend`) has no
      "word count" warning: one means words may be marked one place off
      (it compares totals only).
- [ ] **TajweedFormer place and mistakes.** Start mid-page; jump to another
      page; repeat an ayah; cross into a new surah with the basmala; recite
      ayahs that repeat (Ar-Rahman). Its place finding and word marking are
      our own code, tested only with simulated recitation so far.
- [ ] **Release build without Tilawa and TajweedFormer.** Their SDKs are left
      out of release builds. Confirm a release build succeeds (no "Missing class" from R8).
- [ ] **TajweedFormer before it could ship.** Its licence (NPL-1.3) forbids
      charging for what it powers. Its analytics are always on, and it may ask reciters to share recordings with Quran
      Lab. Settle these first if it wins the test.

## Later

- [ ] **Locked-phone verse repeat, device check (Android).** The Kotlin was
      written without a build. First run the unit test
      `RafeeqVerseRepeatTest`, then on a phone, playing a range of 3 or more
      short verses. The first verse end after locking may pause for about
      1.5 s; that is native waiting for the sleeping app.
      1. Repeat each verse 3 times, lock during the 2nd play of a verse: it
         plays once more, then every later verse plays 3 times.
      2. Once: lock; each verse plays once and the range ends or loops as set.
      3. Endless: lock; the verse never moves on. Next on the lock screen
         moves to the next verse, which then repeats.
      4. While playing, change the repeat from 1 to 3 in the playback sheet
         and lock straight away, before the verse ends: it plays 3 times.
      5. Unlock and open the app during the 2nd of 3 plays: the sound carries
         on and the verse plays once more, not twice.
      6. Swipe the app away during a verse, let it repeat, reopen: the count
         carries on.
      7. Range played twice, each verse twice, with a pause between verses:
         lock; the order is right and playback stops after the 2nd pass.
- [ ] **Ionic 8 device check.** `@ionic/react` and `@ionic/react-router` are on
      8.8.19 (was 7.8.6 + 8.8.19, two Ionic copies), TypeScript on 5.9, and the
      WebView floor rose from 79 to 89 (Ionic 8's minimum: `browserslist` and
      `minWebViewVersion`). Tests and `tsc` pass; on a phone, check: page
      transitions, hardware Back and the double-back exit toast, edge
      swipe-back (blocked on the root tabs), toasts (top and exit), sheets
      closing on Back, the bottom nav, the onboarding tours' spotlight timing,
      and the Hifz page.
