# TODO

Rafeeq is live on Google Play (production), versionCode 25 (1.1.0).

## Next up

1. [ ] **Supabase Free to Pro** before subscribers' synced data builds up
       (Free has no backups; `sync_items` holds subscribers' notes,
       bookmarks, progress and settings). Deferred by the owner on 7 Nov 2026.
2. [ ] **Later**: turn on the Pro gate (below). Apple sign-in and the rest
       of the iPhone work are in `APPLE-TODO.md`.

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
