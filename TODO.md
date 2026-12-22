# TODO

Rafeeq is live on Google Play (production), versionCode 25 (1.1.0).

## Next up

1. [ ] **Supabase Free to Pro** before subscribers' synced data builds up
       (Free has no backups; `sync_items` holds subscribers' notes,
       bookmarks, progress and settings). Deferred by the owner on 7 Nov 2026.
2. [ ] **Later**: turn on the Pro gate (below). Apple sign-in and the rest
       of the iPhone work are in `APPLE-TODO.md`.

### On-device recite engines: device test (Android)

Tasmee, Tilawa and TajweedFormer are built behind the debug-only "Recite engine (testing)"
switch in Settings. None of the Android code has run on a device yet.
TajweedFormer stays greyed out until your Quran Lab key is in place. In debug builds the
app now warms the saved engine at launch, so the first session after a
restart does not wait for it.

- [ ] **Build.** `npx cap sync android`, then a debug build. If it reports
      duplicate classes or a kotlinx-coroutines clash between the engine
      AARs, Media3 and RevenueCat, tell Claude before testing anything.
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
- [ ] **Release build without TajweedFormer.** Its SDK is left out of release
      builds. Confirm a release build succeeds (no "Missing class" from R8).
- [ ] **TajweedFormer before it could ship.** Its licence (NPL-1.3) forbids a
      paywall on what it powers, and Recite is a Pro feature. Its analytics
      are always on, and it may ask reciters to share recordings with Quran
      Lab. Settle these first if it wins the test.

## Rafeeq Pro launch (RevenueCat)

In this order. Full detail in `PLAY-CONSOLE-PREP.md` §6.

- [ ] **Real-purchase test.** A Play build (testing track or production)
      with the `goog_` key and the license-tester account: buy, renew, expire, reinstall + Restore,
      Customer Center.
- [ ] **Retention device test.** On a device: a new buyer's paywall shows the
      full price and the free trial on Yearly and Monthly (no save offer
      leaking), and Cancel → "Too expensive" shows the save offer and
      accepting it completes. The offer's eligibility is first seen > 20 days
      AND first purchase > 30 days — set both to 0 for the test, then restore.
      Refund runbook: `PLAY-CONSOLE-PREP.md` §6 "Retention offers".
- [ ] **RevenueCat transfer behaviour.** Confirm a purchase stays with the
      account that bought it (`PLAY-CONSOLE-PREP.md` §6, Accounts).
- [ ] **Launch.** Set `REACT_APP_PRO_GATE=on` in `.env.production` (leave it
      out of `.env.local`) and release; then set `REQUIRE_PRO = "true"` in
      `token-broker/wrangler.toml` and deploy; then run
      `PRO_TOKEN=<access token of a signed-in Pro account> bash token-broker/verify-deploy.sh`
      — every check must pass. (`PRO_TOKEN` is a fresh Supabase access
      token, not a user id.)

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
