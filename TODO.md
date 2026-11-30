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

- [ ] **Ionic 8 device check.** `@ionic/react` and `@ionic/react-router` are on
      8.8.19 (was 7.8.6 + 8.8.19, two Ionic copies), TypeScript on 5.9, and the
      WebView floor rose from 79 to 89 (Ionic 8's minimum: `browserslist` and
      `minWebViewVersion`). Tests and `tsc` pass; on a phone, check: page
      transitions, hardware Back and the double-back exit toast, edge
      swipe-back (blocked on the root tabs), toasts (top and exit), sheets
      closing on Back, the bottom nav, the onboarding tours' spotlight timing,
      and the Hifz page.
