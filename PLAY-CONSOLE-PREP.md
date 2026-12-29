# Play Console — Rafeeq

Reference for the Play Store declarations, derived from what the app actually
declares and does, plus what is still open. Answers here match what was
submitted; keep them in step with the app.

App: **Rafeeq** · package `com.rafeeq.quranquiz` · **live on Google Play
(production)** · versionCode 30 (1.1.0, the free release) is on closed testing
since 24 Dec 2026

> ⚠️ **The package name is `com.rafeeq.quranquiz` — 20 characters, ending in
> `z`.** A console entry's package name can never be changed or reused, so
> paste it and count the characters whenever an entry or a store link is made.

---

## 0. Still open

- **The app is going free with version 30.** Do these in order:
  1. Test version 30 from closed testing.
  2. Send to production: version 30, the new listing (`PLAY-LISTING-COPY.md`),
     the stage 1 Data safety answers (§2) and the app access text (§2). Turning
     on Managed publishing first lets them all go live together.
  3. When version 30 is at 100% in production and no other track still offers
     an older version: turn off the `monthly` and `yearly` base plans of
     `rafeeq_pro`, send the stage 2 Data safety answers, and run the content
     rating again.
  Section 6 describes only the older builds that had Rafeeq Pro.
- **Supabase Free → Pro plan** before people's synced data builds up
  (Free has no backups).
- **iPhone** — §6 and `APPLE-TODO.md`.

### Keep an eye on with every release

- **Store forms follow the app.** Any change to what the app collects or
  sends (a new SDK, a new outbound host, analytics) means updating the Data
  safety form (§2) and the hosted privacy policy (§5) *before* that build is
  released. Same for the content rating if purchases or user interaction change.
- **Recite audio stays on the phone** from version 30 (Tasmee). If an online
  speech service ever comes back to the phone apps, declare the audio again first.
- **Android Auto is declared** in the listing, so every update also goes
  through Google's car-app quality review. If that review ever rejects, the
  whole release is held; the fallback is to pull the Auto declaration and
  resubmit (the Auto code can stay in the build).
- **Foreground-service demo video** — re-record it only if the playback
  notification or the service's purpose changes (§3).

### Each new release

Bump `versionCode`, add the "What's new" text to `RELEASE-NOTES.md`, build and
sign the AAB with `rafeeq-upload` (`npm run android:build`), and upload it to
production (or a testing track first).

### Releasing from the command line

Once the bundle is built, `npm run play:release` uploads it to closed testing
with the name and notes from `RELEASE-NOTES.md`. It shows the release and asks
before publishing. Promote it to production in Play Console.

- `npm run play:release -- --check` only checks the version, bundle and notes;
  nothing is sent.
- `npm run play:release -- --draft` leaves a draft to finish in Play Console.
- `npm run play:release -- --track NAME` uses another track. The default,
  `alpha`, is Play's first closed testing track; a closed track you made
  yourself goes by its own name. A wrong name lists the ones there are.

Set it up once:

1. In [Google Cloud Console](https://console.cloud.google.com/), pick a project
   and enable the **Google Play Android Developer API**.
2. Under **IAM & Admin → Service accounts**, create an account (it needs no
   Google Cloud role). On its **Keys** tab, add a JSON key and save the file as
   `android/play-service-account.json`. It's git-ignored; treat it like the
   keystore.
3. In Play Console, under **Users and permissions**, invite the service
   account's email address. Give it access to Rafeeq, with **View app
   information** and **Release apps to testing tracks**. Without the production
   permission, the key can't publish to production.

If Budgy's service account already exists, reuse it: skip steps 1 and 2, copy
its JSON file here, and add Rafeeq to its app permissions in step 3.

---

## 1. What the app actually collects

Established by auditing the manifest and every outbound host. Sign-in is
optional and asks only for the basic profile (name, email); it requests no
Google or Apple API scopes beyond that.

**Permissions declared** (`AndroidManifest.xml`):

| Permission | Why |
|---|---|
| `INTERNET` | Quran content, audio, translations |
| `FOREGROUND_SERVICE` + `FOREGROUND_SERVICE_MEDIA_PLAYBACK` | background/Android Auto recitation playback |
| `RECORD_AUDIO` | recite mode, processed on the phone |
| `MODIFY_AUDIO_SETTINGS` | audio focus handling during playback |
| `ACCESS_COARSE_LOCATION` | prayer times and Qibla |
| `POST_NOTIFICATIONS` | prayer times, reminders, alarms, playback |
| `SCHEDULE_EXACT_ALARM`, `USE_FULL_SCREEN_INTENT`, `FOREGROUND_SERVICE_SYSTEM_EXEMPTED`, `WAKE_LOCK`, `VIBRATE` | prayer alarms that ring on time |
| `RECEIVE_BOOT_COMPLETED` | restores reminders and alarms after a restart |
| `ACCESS_NETWORK_STATE`, `USE_CREDENTIALS`, `USE_BIOMETRIC`, `USE_FINGERPRINT` | added by libraries |

**Outbound hosts:**

| Host | Purpose | Data sent |
|---|---|---|
| `apis.quran.foundation` | Quran text, translations, tafsir, audio timestamps | none personal (via token broker) |
| `verses.quran.foundation` | recitation audio files | none |
| `stt-rt.soniox.com` (wss) | **builds up to 29 only:** recite mode | live microphone audio |
| `api.revenuecat.com` | **builds up to 29 only:** Rafeeq Pro | app-user id, purchase history |
| `mirrors.quranicaudio.com` | recitation audio for some reciters | none |
| Android's geocoder (usually Google) | the name of the user's town | **approximate coordinates** |
| `fonts.googleapis.com`, `unpkg.com` | interface fonts and components | none |
| `<project>.supabase.co` | accounts: sign-in, `delete-account` and `apple-token` edge functions (builds with sign-in) | account id, email, name, sign-in provider; the synced data once the user agrees to sync; on iOS the Sign in with Apple authorization code |
| Google / Apple sign-in | proving identity when the user signs in | handled by the Google / Apple sign-in UI; we receive name + email |
| `cdn.jsdelivr.net` | QPC mushaf fonts | none |

**User sign-in:** optional, and needed only for sync. Google (Android) or Apple (iOS; Android when
`REACT_APP_APPLE_SIGNIN=on`) through Supabase Auth. The account holds an id,
email, name and provider; on iOS Apple's refresh token is kept server-side
(`apple_tokens`) only so deletion can revoke it. Signed out, the token broker
only fetches machine-to-machine tokens for the content API. Notes, bookmarks, and the Hifz streak are local-only
unless the user signs in and says yes to "Turn on sync?": sync then copies the backup categories to Supabase `sync_items`
(notes, bookmarks, hidden verses, Hifz plans/progress/streak days/freezes,
recitation history, worship tracker, favourite azkar, quiz range sets, and
settings such as theme, language, last page and recent searches). Never synced:
the Pro/account/onboarding state, downloaded tafsirs, content caches. See §2.

---

## 2. Data safety form — answers

**Does your app collect or share any of the required user data types?** → **Yes**

[Google's rule](https://support.google.com/googleplay/android-developer/answer/10787469):
one form covers every version still distributed on Google Play. So the changes
come in two stages.

### Stage 1: with version 30's production release

Keep everything declared now, including the voice and purchase answers below,
because older builds are still out. Add or check:

| Data type | Collected | Shared | Ephemeral | Optional | Purpose |
|---|---|---|---|---|---|
| Name; Email address | Yes | No | No | Yes | Account management |
| User IDs | Yes | No | No | Yes | Account management, App functionality |
| **Political or religious beliefs** (new) | Yes | No | No | Yes | App functionality |
| **Approximate location** (new) | Yes | No | No | Yes | App functionality |
| App interactions | Yes | No | No | Yes | App functionality |
| **In-app search history** (new) | Yes | No | No | Yes | App functionality |
| Other user-generated content (notes) | Yes | No | No | Yes | App functionality |

Why the new ones:

- **Religious beliefs:** sync copies the prayers and fasts people record. The
  privacy policy already treats that as sensitive religious data.
- **Search history:** recent searches are part of the synced settings.
- **Approximate location:** to show the town's name, the coordinates go to
  Android's geocoder, which on most phones is Google's. Rafeeq's servers never
  get them. "Not ephemeral" is the careful answer, since we can't vouch for how
  long Google keeps a lookup. "Not shared" rests on it being the phone's own
  service answering something the user asked for; answer Yes if in doubt.

"Not shared" for the rest holds because Supabase stores the data for us, as a
service provider. Synced data is collected only after the user signs in and
agrees.

**Older builds (up to 29), keep until stage 2:**

- Voice or sound recordings: collected Yes, shared Yes (Soniox), ephemeral Yes,
  optional, App functionality. On 24 Dec 2026 the live page said "No data shared
  with third parties", so check what was really submitted.
- Purchase history: collected Yes, shared No (RevenueCat as service provider),
  optional, App functionality.

### Stage 2: once no older version is distributed

Version 30 is at 100% in production, and no testing track offers an older one.

- Remove **Voice or sound recordings**: audio handled only on the phone isn't
  "collected".
- Remove **Purchase history**.
- Leave the rest as in stage 1.

### Not collected
No precise location, contacts, photos, files, health data or advertising
identifiers. No analytics or ad SDKs. Downloads and content caches are never
synced.

### Security practices
- Data encrypted in transit: **Yes** (all endpoints HTTPS/WSS)
- Users can request data deletion: **Yes** — in the app (Account → Delete
  account) and on the web at the deletion URL in §4. Uninstalling or clearing
  storage removes the on-device data. Deleting the account removes the account,
  the synced data (`sync_items`) and the RevenueCat record.
- **Delete-account URL** (Play Console → App content → Data safety → "Add a
  link that users can use to request account and data deletion"):
  `<LEGAL_BASE_URL>/delete-account.html`.

### App access (App content → App access)
Everything except sync works without signing in, but keep "All or some
functionality is restricted" with the reviewer's Google account, so sync and
account deletion can be reviewed. Instructions to paste:

```
Rafeeq is free and works without an account. Signing in is optional and only turns on sync. To review it: More → Account → Sign in with Google, use the account above, then choose "Turn on sync". To delete an account: More → Account → Delete account. Recite Mode: open the Quran tab, press and hold the play button to switch to recite mode, then recite. It needs the microphone, and no audio leaves the phone.
```

Keep that account's password out of the repo. Keep its promotional Pro in
RevenueCat until version 30 is live, in case an older build is reviewed.

### Content rating
Digital purchases stays **Yes** until stage 2, then becomes **No**. All other
answers are in `PLAY-LISTING-COPY.md`.

---

## 3. Foreground service declaration

Required because the app declares `FOREGROUND_SERVICE_MEDIA_PLAYBACK`.

- **Type:** Media playback
- **Justification (as submitted):**
  > Rafeeq plays Quran recitation audio. The foreground service keeps playback
  > running when the screen is off or the app is backgrounded, and powers the
  > Android Auto media browser so users can listen while driving. Playback is always
  > started by the user and is controllable from the notification, the lock screen,
  > and the car's head unit.
- **Demo video** (unlisted on YouTube, linked in the declaration): start
  playback → background the app → playback continues with a visible
  notification → pause/skip from the notification.

---

## 4. Account deletion

Play requires an in-app deletion path and a public deletion URL because
signing in creates a Rafeeq account (Supabase); Apple's Guideline 5.1.1(v)
requires the same on iOS, including revoking the Sign in with Apple grant.
(Offering Google also obliges offering Sign in with Apple on iOS — Guideline
4.8 — which the app does.)

**In-app path:** Account page → Account section (shows name + email) →
**Delete account** → "Delete your account?" sheet listing what is removed →
**Delete account** to confirm (**Keep account** cancels) → "Account deleted".

**Public URL (in the Data safety form):**
`<LEGAL_BASE_URL>/delete-account.html`, Arabic at `delete-account-ar.html`.
`LEGAL_BASE_URL` is the constant in `src/app/features/account/Account.tsx`
(`https://omokhtarr.github.io/Rafeeq-Cross-Platform`). The page lives on the
`gh-pages` branch alongside `privacy.html` and `terms.html`. It describes the
in-app steps, the email route (`rafeeq.quranquiz@gmail.com`), what is deleted and
that the store subscription must be cancelled separately.

**What the `delete-account` Edge Function deletes, in order**
(`supabase/functions/delete-account/handler.ts`):
1. **Apple revoke**: if `apple_tokens` holds a refresh token for the user, it
   is revoked with Apple. Uses `APPLE_TEAM_ID`, `APPLE_KEY_ID`,
   `APPLE_PRIVATE_KEY`; without them a stored token makes the call fail
   (502) rather than delete the account with Apple's grant left live.
2. **RevenueCat**: `DELETE /v1/subscribers/<account id>` using
   `REVENUECAT_SECRET_KEY` (an already-missing customer counts as success).
3. **The auth user** (Supabase `auth.admin.deleteUser`). Foreign keys cascade
   to every per-user table, including `apple_tokens` and `sync_items`.

The auth user goes last and any failing step returns 502 with nothing after it
run, so a retry still finds the account and can finish the job.

**Email-request runbook.** A user who cannot open the app emails
`rafeeq.quranquiz@gmail.com`. Reply to the sender and ask them to confirm from the
email address registered on the account (or otherwise confirm the account is
theirs) **before** running anything. Complete the deletion within 30 days of the
request, then:

```bash
SUPABASE_URL=https://<project-ref>.supabase.co \
ADMIN_DELETE_SECRET=<the Edge Function secret of the same name> \
  scripts/delete-account.sh <user-id | email>
```

The script posts to the same function with an `x-admin-secret` header (the
function's gateway JWT check is off; the function authenticates both paths
itself), prints the HTTP status and body, and exits non-zero unless 2xx.
Respond within 30 days (the privacy policy's promise). Look the user up in
Supabase → Authentication → Users if you only have the email and want the id.

> **Known limit — Apple accounts created through the Android web flow.**
> Apple token revocation covers iOS sign-ins only. On iOS the app sends Apple's
> authorization code to the `apple-token` edge function, which stores the
> refresh token (with the client id it was issued to) in `apple_tokens`;
> `delete-account` revokes it. On Android, Sign in with Apple runs through
> Supabase's web flow in a browser tab, which never gives the app a code, so
> those accounts have no stored token and deletion skips the revoke for them.
> The account is still deleted; Apple's grant stays until the user removes it
> in their Apple ID settings. The hosted deletion page tells users so.

**Data deletion (as distinct from account deletion):** on-device data
(notes, bookmarks, streaks, settings) is removed by uninstalling or clearing
storage, which the privacy policy states in section 13. The
synced copy is not removed by uninstalling; only Delete account removes it.

Design: `docs/superpowers/specs/2026-10-29-accounts-and-pro-sync-design.md`.

---

## 5. Privacy policy, terms and licensing

**Hosted on GitHub Pages** from an orphan `gh-pages` branch that holds only the
legal pages, so serving them does not publish the source tree. The Account
page opens these hosted pages (via `LEGAL_BASE_URL`); they are the only copy.

- <https://omokhtarr.github.io/Rafeeq-Cross-Platform/privacy.html> (+ `privacy-ar.html`)
- <https://omokhtarr.github.io/Rafeeq-Cross-Platform/terms.html> (+ `terms-ar.html`)
- <https://omokhtarr.github.io/Rafeeq-Cross-Platform/delete-account.html> (+ `delete-account-ar.html`)
- <https://omokhtarr.github.io/Rafeeq-Cross-Platform/support.html> (+ `support-ar.html`): the App Store's Support URL

The pages link to each other with **relative** hrefs, so they must stay in the
same directory. Whenever the policy is edited, re-check that every processor
link resolves (Deepgram, Soniox, Cloudflare, jsDelivr, RevenueCat, Supabase,
QF — the QF end-user policy is <https://quran.com/privacy>, not the
developer-privacy packet).

**Commitments the policy makes** (keep the app true to them): recite audio is
opt-in, kept only on the phone, and only if the person saves it (at most 10
recordings, not in backups or sync); religious information is treated as
sensitive data; no AI training on user content and no ad profiling;
API-related breaches reported to Quran Foundation **within 24 hours**;
deletion requests answered within 30 days. `terms.html` carries the QF
Developer Terms obligations: no modification of the Quran text, no
extraction/redistribution/resale of QF content, personal use only.

### QF 7-day caching rule — how it is met

QF's Developer Terms forbid storing QF content beyond a week unless expressly
permitted or kept fresh through Content Sync. Rafeeq caches indefinitely, so:

1. **Tafsirs and recitations — Content Sync.** `GET /resources/sync` with
   `sync_token` checkpoints, run on app resume at most once per 24 h (well
   inside 7 days). Only downloaded resources are tracked; eviction is
   explicit-only (user removes it, or the API sends `RESOURCE_DELETE`).
   Follow-ups: `docs/superpowers/specs/2026-08-22-content-sync-followups.md`.
2. **The Quran script — express written permission** from Quran Foundation
   under **Section 3.1(3)(a)**, recorded in **`docs/licensing-decisions.md`**.
   Two conditions ride with it:
   - Use inside Rafeeq only. No modification, sale, sublicensing, export, or
     redistribution.
   - It lasts **until** Content Sync supports the Quran script. Check the
     Content Sync docs roughly weekly; once support appears, this data must
     migrate onto Content Sync.

> ⚠️ **Known gap.** Android recitation eviction is still a stub:
> `evictRecitation` clears the web's IndexedDB store and the iPhone's files, but on Android
> the blobs are files under `quran-audio/` and that branch does nothing, so a
> `RESOURCE_INVALIDATE` for a recitation evicts nothing on Android. This
> affects freshness, not the retention rule.

### Surah-header ornament — risk accepted

`src/app/shared/components/mushaf-page/surah-banner.art.ts` draws the band
around each surah title, **traced from a KFGQPC Madani page render**. QF said
it cannot grant permission on KFGQPC's behalf; KFGQPC was not contacted. The
trace ships as a **decision to publish without an answer**, not a finding that
it is permitted. The surah name itself comes from the openly distributed
`sura_names` font and the band carries no Quran text. Replacement is one
exported constant (`SURAH_BANNER_PATH`) in one file. Reasoning:
`docs/licensing-decisions.md` §2.

---

## 6. Rafeeq Pro subscription (builds 26 to 29 only)

> Dropped in version 30. Kept while those builds are still in use.

Recite mode was a paid "Rafeeq Pro" feature (spec
`docs/superpowers/specs/2026-10-20-subscription-pro-design.md`). The paywall
only appears when the app is built with `REACT_APP_PRO_GATE=on`, and the broker
only refuses non-subscribers when `REQUIRE_PRO = "true"` in
`token-broker/wrangler.toml`. RevenueCat entitlement:
**`com_rafeeq_quranquiz_pro`** (the app and the broker both check this id).

For debug-build testing, a RevenueCat **Test Store** key (`test_…`) in
`.env.local` works; release builds refuse it. CRA lets `.env.local` override
`.env.production`, so make sure no `test_` key is active before building for
Play.

### Before turning the gate on (device tests — also in `TODO.md`)

- **Real purchase** with the `goog_` key and the license-tester account: buy,
  renew, expire, reinstall + Restore, Customer Center.
- **Retention:** a brand-new buyer sees the full price and the free trial on
  the paywall, never a save offer (a RevenueCat community thread reports
  tagged offers leaking to new buyers on Android). Customer Center → Cancel →
  "Too expensive" shows the save offer, and accepting it completes in Play.
  For the test, set the offer's eligibility to 0 days, then put it back. Play
  offer changes can take up to 24 hours to reach a device; clearing the Play
  Store app's cache can speed it up.

### Release order for the gate

1. Ship a build with `REACT_APP_PRO_GATE=on` in `.env.production`.
2. Then set `REQUIRE_PRO = "true"` in `wrangler.toml` and `npx wrangler deploy`.
3. `PRO_TOKEN=<access token of a signed-in Pro account> bash token-broker/verify-deploy.sh`
   — expect "PASS (enforcement on)" and every route PASS. `PRO_TOKEN` is a real
   Supabase access token for a Pro account (for example the reviewer account),
   not a user id; it expires in about an hour, so use a fresh one.

### Retention offers (Android, live in Play)

| Base plan | Offer id | What it is |
|---|---|---|
| `rafeeq_pro:monthly` | `free-trial-7d` | 7-day free trial, new subscribers only |
| `rafeeq_pro:yearly` | `yearly-trial-7d` | 7-day free trial, new subscribers only |
| `rafeeq_pro:monthly` | `cancel-save-50-3m` | Save offer: 50% off for the next 3 months |
| `rafeeq_pro:yearly` | `cancel-save-30-1y` | Save offer: 30% off the next year |

The two save offers are "developer determined" and tagged `rc-customer-center`
and `rc-ignore-offer`: the paywall ignores them; only the Customer Center shows
them. "Refunds Retention Discount" and the refund request path are iOS only.

**Refunds on Android:** Google Play owns refunds. In the first 48 hours a
buyer can get one from Play without ever opening the app. After that they have
to ask you: Customer Center → Contact support (in-app ticket to
`rafeeq.quranquiz@gmail.com`). Runbook: reply first. If the reason is price,
offer the save offer — they accept it themselves from Customer Center →
Cancel, or you grant a free month with Customers → Grant promotional
entitlement. If they still want the money back, refund from the customer's
page in RevenueCat (Refund revokes Pro).

### Accounts

- **RevenueCat transfer behaviour:** confirm it is set so a purchase stays
  with the account that bought it — "Keep with original App User ID", or
  whatever the dashboard calls it today (Project settings → Restore
  behavior) — instead of moving to whichever account restores.
- **Supabase plan:** move the project from Free to **Pro** before real
  subscribers' data accumulates — Free has no backups, and `sync_items` holds
  subscribers' notes and progress.

### iPhone (later, needs a Mac)

See also `APPLE-TODO.md`.

`npx cap add ios`; add `NSMicrophoneUsageDescription` (Arabic + English) to
`Info.plist`; create the subscription products in App Store Connect and link
them in RevenueCat; set `REACT_APP_REVENUECAT_IOS_KEY`.

- **Apple sign-in setup:** an Apple **Services ID** and a Sign in with Apple
  **key**. In Supabase's Apple provider set the Services ID and add the **iOS
  bundle id** among the client ids; add `rafeeq://auth/callback` to Supabase's
  redirect allow-list (URL Configuration). Set the Edge Function secrets
  `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY`, `APPLE_BUNDLE_ID`. Set
  `REACT_APP_APPLE_SIGNIN=on` to show Apple on Android (iOS always shows it).
- **Google sign-in on iOS** needs an iOS OAuth client in Google Cloud, its id
  in `REACT_APP_GOOGLE_IOS_CLIENT_ID`, and that id among the Supabase Google
  provider's client ids. The code already passes it (see `APPLE-TODO.md` §3).
- **Apple button:** done; `SignInSheet` uses Apple's official logo file.
