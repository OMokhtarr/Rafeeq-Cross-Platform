# Apple TODO

What is still left before Rafeeq ships on iPhone. Nothing here blocks the
Android release. The `ios/` project (iPhone only, iOS 15.4+) is complete and
compiles on GitHub's Mac runners, but has never been run on a phone. Store
copy (name, description, keywords, review notes, age rating) is in
`APP-STORE-LISTING.md`.

Already in place, for reference: the `ios/` project with every Info.plist key,
entitlement and the privacy manifest's required-reason APIs; the Google iOS
OAuth client "Rafeeq iOS" (project `rafeeq-sign-in`) and its id in Supabase,
both `.env` files and Codemagic; `rafeeq://auth/callback` on Supabase's
redirect list; the Codemagic app and its `rafeeq_env` group; `ionic://localhost`
in the token broker's `ALLOWED_ORIGIN` (the full list is
`https://rafeeqapp.netlify.app,https://localhost,http://localhost:3000,ionic://localhost`;
`wrangler secret put` replaces the whole list, so keep all four); the Support
URL page `support.html` (+ `support-ar.html`) on `gh-pages`, with the contact
address `rafeeq.quranquiz@gmail.com` like every legal page.

## Next steps

Apple Developer Program joined 2026-12-20, as an individual; Team ID
`SBQKL7Q398`. Done the same day:

- CarPlay audio entitlement requested (Request ID `J8FLK5S379`). It went
  with the app type only: on that form the terms' Agree button sends the
  request, so the description boxes never appeared. If Apple asks about
  the app, describe the CarPlay screens in §5.
- App Group `group.com.rafeeq.quranquiz` and App IDs `com.rafeeq.quranquiz`
  (App Groups, Sign In with Apple, Time Sensitive Notifications) and
  `com.rafeeq.quranquiz.widgets` (App Groups), both linked to the group.
- App Store Connect app record: name **Rafeeq - رفيق** (plain "Rafeeq" is
  taken; the name under the icon stays "Rafeeq"), SKU `rafeeq-ios`, Apple ID
  `6849807442`, now in `codemagic.yaml`.

Done 2026-12-22:

- App Store Connect API key `Rafeeq ASC Key` (role App Manager), added to
  Codemagic. In Codemagic's code signing identities: the distribution
  certificate `rafeeq_distribution` and the App Store profiles
  `rafeeq_app_store` and `rafeeq_widgets_app_store`. **All three expire
  2027-12-22**; renew them before then or iOS builds stop signing.
- TestFlight group `Internal testers` with automatic distribution, and two
  testers in it.
- Apple sign-in: Supabase's Apple provider is on with the bundle id as its
  client id, and the four `APPLE_*` Edge Function secrets are saved.
- First build made from `main` at `ios-v1.1.0-1`, uploaded and processed by
  Apple. Codemagic's log ends with "Builds cannot be assigned to this internal
  group": harmless, and `codemagic.yaml` no longer asks for it.
- GitHub webhook for Codemagic (tag creation and pushes), added after that tag.
  The next `ios-v*` tag should start a build by itself; if it doesn't, start
  one by hand and look at Codemagic → the app → Webhooks.

**Next, in this order:**

1. Install the first build from TestFlight and work through the device checks
   in §5.
2. Test Apple sign-in and account deletion with a test account (§3).
3. The store page: privacy answers, listing text, screenshots (§6).

**Dropped 2026-12-23:** everything paid (the Paid Apps agreement, the Small
Business Program, the subscriptions and RevenueCat's iOS key). The app is free,
and recite runs on the iPhone with Tasmee.

**Can be done at any time:**

- [ ] Decide the **App Privacy** answer for the place-name lookup, then fill
      `NSPrivacyCollectedDataTypes` in `PrivacyInfo.xcprivacy` (§6).
- [ ] Optional: run the web build in Playwright's WebKit (it runs on Windows)
      at iPhone size to catch layout, font and tajweed-colour problems before
      spending Codemagic minutes. Not a stand-in for the device checks:
      microphone, alarms, widgets and audio still need the iPhone.

## 0. How iOS gets built here (no Mac)

There is no Mac, only Windows and an iPhone. The loop is:

1. Edit code and the `ios/` project files as text on Windows, and commit.
2. Push a tag starting with `ios-v` (e.g. `ios-v1.1.0-1`). Codemagic builds
   on a cloud Mac, signs, and uploads to App Store Connect
   (`codemagic.yaml`).
3. After Apple processes the build (usually 5–30 min), it installs on the
   iPhone through the **TestFlight** app.

Every push that touches `ios/` is also compiled, unsigned, by
`.github/workflows/ios-compile.yml`, which needs no Apple account. It runs the
tests of the shared Swift package (`ios/App/RafeeqCore`) and draws every widget
to pictures: download `widget-pictures` from the run's page to see them.
A run that "fails" after about 15 minutes with "The job was not acquired by
Runner" never compiled anything: GitHub had no free Mac. Re-run it
(`gh run rerun <id>`); it isn't a code problem.

What this means in practice:

- **Every native fix is a full cloud build.** Get the web side right on
  Android/desktop first; keep iOS-only changes few and batched.
- **No Xcode UI.** Capabilities, Info.plist keys and entitlements are edited
  as text in `ios/App/App/Info.plist`, `App.entitlements` and
  `project.pbxproj`. Adding a *new file* to the Xcode project (a localized
  `InfoPlist.strings`, a privacy manifest) means a `project.pbxproj` entry
  too; Ionic's `@trapezedev/configure` can script these edits from Windows.
  If a change gets too fiddly, rent a cloud Mac (MacinCloud etc.) for an hour
  rather than hand-editing the pbxproj. A plugin update that adds a
  required-reason API needs a line in `PrivacyInfo.xcprivacy`.
- **Debugging the WebView.** Safari Web Inspector needs a Mac. TestFlight
  builds are Release builds, so the WebView isn't inspectable unless
  `ios.webContentsDebuggingEnabled: true` is set in `capacitor.config.ts`
  (test builds only, never the store build). From Windows, inspect.dev can
  attach to it; otherwise rely on on-screen or remote logging.
- **Codemagic free tier** is limited in macOS build minutes a month; one
  build is roughly 10–20 min.

## 1. Accounts

- [ ] **CarPlay audio entitlement**: requested 2026-12-20 (Request ID
      `J8FLK5S379`); Apple answers by email and may take weeks. Once granted, tick it on the App ID and set `CARPLAY: "on"` in
      `codemagic.yaml`. Until then leave it `"off"`: builds work, without
      CarPlay. Also add the CarPlay line to the listing then
      (`APP-STORE-LISTING.md`).

## 3. Sign-in

- [ ] **Test it on the iPhone**: sign in with Apple using a test account, then
      delete that account in the app. This is the first real use of the
      `APPLE_*` secrets; a 502 on deletion means one of them is wrong.
- [ ] Optional: add the Apple **Team ID** to the "Rafeeq iOS" OAuth client in
      Google Cloud (project `rafeeq-sign-in`, the fourth Google account in
      Chrome).
- [ ] Optional: `REACT_APP_APPLE_SIGNIN=on` shows Apple on Android too (iOS
      always shows it). That web flow also needs a Services ID and its secret in
      Supabase, which iOS doesn't. Known limit: Apple accounts created through the
      Android web flow have no stored Apple token, so deletion can't revoke
      Apple's grant for them.

## 4. Rafeeq Pro on iOS

**Dropped 2026-12-23:** the app is free and has no subscriptions, so skip this
section and every `REACT_APP_REVENUECAT_IOS_KEY` / `REACT_APP_PRO_GATE` step.

- [ ] Create the `monthly` and `yearly` subscriptions in App Store Connect
      (one subscription group) and link them in RevenueCat (iOS app, App
      Store Connect API key + in-app purchase key, the same entitlement
      `com_rafeeq_quranquiz_pro` and `default` offering).
- [ ] Put the `appl_…` public key in `.env.production` **and** the Codemagic
      `rafeeq_env` group as `REACT_APP_REVENUECAT_IOS_KEY`.
- [ ] Retention offers: Play's Nov 14 retention offers have no automatic iOS
      twin; set up promotional/win-back offers in App Store Connect if
      wanted.
- [ ] Sandbox purchase test on the iPhone via TestFlight (TestFlight
      purchases are free and renew fast): buy, renew, expire, reinstall +
      Restore, Customer Center.

## 5. Device checks

All of this is written and merged, but none of it has run on an iPhone.

| Feature | How it works on iOS | What to check on the iPhone |
|---|---|---|
| CarPlay (`CarPlaySceneDelegate.swift`) | Nine reciters › surahs › now playing, with speed, previous/next page and repeat-page buttons; starts without the app being opened first. Hidden until the entitlement is granted and `CARPLAY` is `"on"` (§1) | In a car: play with the app closed, change reciter and surah, the steering-wheel buttons, then open the app on the phone and see the same verse |
| Prayer alarms | iOS 26+: real alarms through AlarmKit, which ring until stopped, in silent mode and Focus, with Snooze. Earlier iPhones: a notification with a 30 s sound and Snooze/Stop buttons, silent in silent mode; the Alarms sheet says so. The next 40 rings (20 as notifications) are booked ahead and topped up when the app opens or an alarm is stopped (`AlarmBooker.swift`; rules in `RafeeqCore/AlarmRules.swift`). Not on iOS: the phone's own sounds (a file can be picked), the vibration switch, the missed-alarm notice | The permission prompt, a ring with the app closed and the phone locked, Snooze and its countdown, Stop, a picked sound, Arabic |
| Prayer-time, azkar, Sunnah fasting and Hifz streak reminders | `ios-reminders.ts` books local notifications with the Android timing and wording, the next 64 at most (about a week with everything on), re-booked on launch, return to the app, and change of setting, location or language. Someone who doesn't open the app for that long stops getting reminders until they do | Permission prompt, delivery with the app closed, tap routing, Arabic text |
| Home-screen widgets | Swift (`ios/App/RafeeqWidgets`, `ios/App/RafeeqCore`) over the App Group; same content and colours as Android. Ticking a prayer on the widget needs iOS 17+. No appearance screen and no prayer arrows | All five, day and night, a tick reaching the tracker, the times staying right for a day with the app closed |
| App icon shortcuts | `UIApplicationShortcutItems`, opened by `SceneDelegate.swift` | Each one with the app closed and open, the Arabic names |
| Recitation player | AVPlayer (`Recitation.swift`, `RecitationPlayer.swift`; rules in `RafeeqCore/RecitationSession.swift`). The page decides while on screen; locked or in the background the native side carries on and hands the session back on return | Lock-screen buttons and scrubbing, a long surah locked, verse repeat / range repeat / pause between verses while locked, returning mid-surah, a phone call, unplugging headphones, speed, a downloaded surah with the network off |
| Prayer times and Qibla | JS engine `prayer-engine.ts` (`adhan` npm, same rules as adhan-java) over `prayer-local.ts`; compass via `webkitCompassHeading` behind a "Turn on compass" button | Location prompt, times against a local timetable, the compass (the onboarding compass step shows before access is granted) |
| Place name | Apple's CLGeocoder through `@capgo/nativegeocoder` (MPL-2.0: credit it if a licences screen is ever added) | English and Arabic names, kept within 5 km |
| In-app update prompt | None: the App Store updates the app | It never shows |
| Landscape viewer (`useViewerRotation.ts`) | Rotates to a full-width page | It rotates, or lock it to portrait |
| Apple sign-in button | Apple's own logo and wording | Both titles fit on the narrowest iPhone |
| Google sign-in | Sends a nonce; Supabase checks it | Signing in works; a nonce error means the iOS Google SDK isn't putting the nonce into the token |

Checks that apply everywhere:

- [ ] **Text size**: Ionic 8 scales the root font with Dynamic Type on iOS
      (`--ion-dynamic-font`). Check it against the 130% text-size cap in
      `src/index.css`, so large accessibility sizes don't break the mushaf
      and quiz layouts.
- [ ] **Storage origin**: `capacitor.config.ts` uses `iosScheme: "ionic"`
      (Android uses `https`), so iOS has its own localStorage/IndexedDB
      origin. Check that storage and the WebView CSS floor
      (`docs/webview-compat-audit.md`) behave on the oldest supported iOS.
- [ ] **Safe areas**: notch / Dynamic Island / home indicator against the
      fixed `BottomNavBar` and the mushaf.
- [ ] **Tajweed colours**: QF's V4 "colrv1" fonts are COLR **version 0** +
      CPAL, which Safari draws, except 17.0–17.1 (WebKit bug 262223, fixed in
      17.2). Every glyph also has a plain outline, so where colour fails the
      page is black text, never blank. Check day, night, tajweed off (mono
      palette) and the recite glow.
- [ ] **Recite mode** (Tasmee, on the phone; `RafeeqRecitePlugin.swift` and
      `RafeeqCore/Sources/RafeeqRecite`). Try each in airplane mode too, on
      pages opened once before:
  - [ ] The microphone prompt. Leave the page while it is up, then allow it:
        the mic must not open (no orange dot).
  - [ ] Al-Fatiha; a page in Al-Baqarah; a page crossing into a new surah; one
        wrong word; one skipped word; one repeated ayah; a quiz question.
  - [ ] Search by voice: the same checks as in `TODO.md`, "Search by voice".
  - [ ] Lock the phone, or leave the app, while reciting: the orange dot goes
        away and the app says recitation was interrupted. The same for a call.
  - [ ] Plug in or connect headphones while reciting: it keeps listening.
  - [ ] Play a recitation right after: it is as loud as before, from the
        speaker, and the lock-screen controls work.
- [ ] **Downloads**: downloaded recitations are files in
      `Library/NoCloud/quran-audio`. Check a whole-surah download, playing it
      offline, and that the downloads screen counts and deletes it.
- [ ] **Notifications off**: turn Rafeeq's notifications off in iPhone
      Settings with a reminder on. Settings should show "Reminders can't
      show", and its button should open Rafeeq's page in the Settings app.
- [ ] **Backup**: export, then find the file in Files and import it back.
- [ ] **Copy**: copying a search result
      (`navigator.clipboard`).

## 6. Build and store

- [ ] Keep Codemagic's `rafeeq_env` in step. It holds `REACT_APP_TOKEN_BROKER_URL`,
      `REACT_APP_CONTENT_API_BASE`, `REACT_APP_QF_CLIENT_ID`,
      `REACT_APP_SUPABASE_URL`, `REACT_APP_SUPABASE_PUBLISHABLE_KEY`,
      `REACT_APP_GOOGLE_WEB_CLIENT_ID`, `REACT_APP_GOOGLE_IOS_CLIENT_ID` and
      `REACT_APP_PRO_GATE` (unused now, safe to delete). Update it whenever
      `.env.production` changes.
- [ ] **App Privacy** answers in App Store Connect (mirror Play's Data
      safety: name, email, user id, user content for sync).
      Recite audio stays on the phone, so it is not declared. Decide how to answer for the
      place-name lookup: coordinates go to Apple's geocoder (an OS service)
      when a location is set, never to Rafeeq's servers. Once decided, list the
      same data types under `NSPrivacyCollectedDataTypes` in
      `ios/App/App/PrivacyInfo.xcprivacy` (empty for now).
- [ ] **Store listing**: paste the copy, review notes and age-rating answers
      from `APP-STORE-LISTING.md` into App Store Connect, and the reviewer
      account's sign-in into App Review Information.
- [ ] **Screenshots**: 6.9" iPhone only (the app is iPhone-only).
- [ ] **Release notes**: add iOS "What's New" alongside `RELEASE-NOTES.md`
      for each App Store version.
