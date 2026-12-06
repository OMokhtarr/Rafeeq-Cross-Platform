# Play Update Prompt — Design

Date: 2026-12-06 · Size: small change (short design) · Status: approved

## Intent

Users stay on old versions and miss fixes. When the app opens and Google Play
has a newer version for this user, show a short Rafeeq-styled message with an
**Update** button that opens Rafeeq's Play Store page.

## Goals

- Detect a newer version using Google Play's In-App Updates library (only
  reports an update the user can actually get, so staged rollouts are
  respected).
- Show our own message (Arabic / English), buttons **Update** and **Later**.
- Show it at most once per new version.
- Nothing to configure in Play Console; every normal release is picked up.

## Non-goals

- No Play-driven download or "restart to update" bar (flexible / immediate
  flows) — the Play Store page does the updating.
- No iOS or web check (app is live on Android only).
- No forced or blocking update.
- No self-hosted "latest version" number.

## Anti-goals

- Nagging: the message on every launch.
- Covering the welcome slides, What's new, or a spotlight tour.
- Any error, delay or blank screen when Play is missing, offline, or the build
  was sideloaded — the check just finds nothing.

## Approaches

- **A. Play flexible update** — Play's own dialog, background download, restart
  bar. Smoothest, but the most moving parts (progress, restart, half-finished
  downloads).
- **B. Play detection + our own message → Play Store page** — *picked by the
  owner.* Matches the ask ("even just a message that navigates to the Play
  Store page"), fewest parts, respects staged rollouts.
- **C. Self-hosted latest version** — works on iOS, but needs a manual bump
  every release and nudges users Play isn't offering the update to yet.

## Design

**Native (Android):** a small in-project Capacitor plugin,
`RafeeqUpdatePlugin` (next to `auto/` and `prayer/`, registered in
`MainActivity`), not an npm plugin — avoids the stale `capacitor.plugins.json`
trap. Dependency: `com.google.android.play:app-update`.

- `check()` → `{ available: boolean, availableVersionCode?: number }` from
  `AppUpdateManager.appUpdateInfo` (`UPDATE_AVAILABLE`). Any failure resolves
  `{ available: false }`.
- `openStore()` → `market://details?id=com.rafeeq.quranquiz`, falling back to
  the `https://play.google.com/store/apps/details?id=…` URL.

**JS:** a thin service wrapper (no-op off Android) and a launch-level component
mounted inside `TourProvider`'s tree.

- Runs the check on cold start and when the app returns to the foreground
  (Android keeps apps alive in the background for days, so "opens the app"
  includes coming back to it). *Builder's call, owner may override.*
- Waits until no onboarding deck or tour is on screen, then shows the message.
- Once-per-version rule: the offered `availableVersionCode` is stored in
  Preferences when the user taps **Update** or **Later**; the message shows
  only when Play offers a higher versionCode than the stored one.

**Message** (bottom card over the page, unified controls: green-filled
Update, plain Later; above the bottom nav):

```
┌────────────────────────────────────┐
│  A new version of Rafeeq is ready  │
│  Update for the latest fixes and   │
│  features.                         │
│                                    │
│        [ Later ]   [ Update ]      │
└────────────────────────────────────┘
```

Arabic copy goes in `strings.ts` alongside the English.

## Testing

- Jest: show/hide rules (no update, already-dismissed version, newer version,
  waits for deck/tour, web no-op).
- Device: only a Play-installed copy sees updates. Install an older build via
  internal testing / internal app sharing, publish a higher versionCode to the
  same track, reopen the app. Steps to be written in the PR.

## Device test steps

Play only reports updates to a copy it installed, so a debug or sideloaded
build never shows the card.

1. Bump `versionCode` (say to N) and upload that build to the **Internal
   testing** track. Add your Google account as a tester and install Rafeeq
   from the tester link (uninstall any sideloaded copy first).
2. Bump to N+1 and upload it to the same track. Wait until the Play Store
   app shows "Update" on Rafeeq's page (can take a few minutes; clearing the
   Play Store app's cache helps).
3. Open Rafeeq (the N copy) → the card appears. Tap **Update** → Rafeeq's
   Play Store page opens.
4. Without updating, close and reopen Rafeeq → no card (N+1 already seen).
   Upload N+2 → reopen → the card appears again.

Faster alternative: **Internal app sharing** (upload two builds with
different versionCodes, install the lower one from its link, then open the
higher one's link once so Play knows it — then reopen Rafeeq).

## Left to the builder

Exact copy wording, card styling details, entrance animation.
