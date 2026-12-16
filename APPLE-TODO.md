# Apple TODO

Everything needed to ship Rafeeq on iPhone. Nothing here blocks the Android
release. The `ios/` project exists (iPhone only, iOS 15.4+) and compiles on
GitHub's Mac runners, but has never been run on a phone. Store
detail lives in `PLAY-CONSOLE-PREP.md` §6 ("iPhone").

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

What this means in practice:

- **Every native fix is a full cloud build.** Get the web side right on
  Android/desktop first; keep iOS-only changes few and batched.
- **No Xcode UI.** Capabilities, Info.plist keys and entitlements are edited
  as text in `ios/App/App/Info.plist`, `App.entitlements` and
  `project.pbxproj`. Adding a *new file* to the Xcode project (a localized
  `InfoPlist.strings`, a privacy manifest) means a `project.pbxproj` entry
  too; Ionic's `@trapezedev/configure` can script these edits from Windows.
  If a change gets too fiddly, rent a cloud Mac (MacinCloud etc.) for an hour
  rather than hand-editing the pbxproj.
- **Debugging the WebView.** Safari Web Inspector needs a Mac. TestFlight
  builds are Release builds, so the WebView isn't inspectable unless
  `ios.webContentsDebuggingEnabled: true` is set in `capacitor.config.ts`
  (test builds only, never the store build). From Windows, inspect.dev can
  attach to it; otherwise rely on on-screen or remote logging.
- **Codemagic free tier** is limited in macOS build minutes a month; one
  build is roughly 10–20 min.

## 1. Accounts and project

Start these first; they have waiting times.

- [ ] **Apple Developer Program** membership ($99/year). Enrolling as an
      organisation needs a D-U-N-S number first (can take days to weeks);
      as an individual it is usually quick.
- [ ] **Paid Apps agreement + banking + tax** in App Store Connect →
      Business. Subscriptions, even sandbox ones, don't load until this is
      active.
- [ ] **App Store Small Business Program**: apply, so Apple's cut of Pro is
      15% rather than 30%.
- [ ] **App Store Connect app record** for bundle id `com.rafeeq.quranquiz`
      (register the App ID in Certificates, Identifiers & Profiles first,
      with the **Sign in with Apple** capability ticked). Note the app's
      **Apple ID** (App Information) for `APP_STORE_APPLE_ID` in
      `codemagic.yaml`.
- [ ] **Widgets' App ID and App Group**: register the App Group
      `group.com.rafeeq.quranquiz` and a second App ID,
      `com.rafeeq.quranquiz.widgets`, and switch the App Groups capability on
      with that group for **both** App IDs. The app hands the widgets their
      data through the group, and signing fails without it.
- [ ] **Time Sensitive Notifications**: tick this capability on the App ID
      `com.rafeeq.quranquiz`. Prayer alarms on iPhones before iOS 26 need it
      to get through Focus, and signing fails without it. No approval needed.
- [ ] **CarPlay audio entitlement**: request it at
      <https://developer.apple.com/contact/carplay/> (category: Audio) for
      `com.rafeeq.quranquiz`. Apple answers by email and may take weeks, so ask
      early. Once granted, tick it on the App ID and set `CARPLAY: "on"` in
      `codemagic.yaml`. Until then leave it `"off"`: builds work, without CarPlay.
- [ ] **TestFlight internal group** named exactly `Internal testers`, with
      your Apple ID as a tester. Install TestFlight on the iPhone.
- [x] **Create the iOS project on Windows** (done 2026-12-13; SPM, 13 plugins): `npm run build:prod`, then
      `npx cap add ios`, then `npx cap sync ios`. This works on Windows: Capacitor 8
      makes a Swift Package Manager project (all of Rafeeq's plugins ship a
      `Package.swift`), and the CLI only skips the CocoaPods and
      `xcodebuild clean` steps with a warning. Commit `ios/` (its own
      `.gitignore` keeps out the copied web build).
- [x] **Minimum iOS 15.4** (done 2026-12-13): set `IPHONEOS_DEPLOYMENT_TARGET = 15.4` in the
      pbxproj (Capacitor's floor is 15.0). The mushaf switches the tajweed
      font's palettes with CSS `font-palette`, which Safari has from 15.4;
      below it the night mushaf would draw its black ink on the black page.
- [x] **Version** (done 2026-12-13): set `MARKETING_VERSION` in `ios/App/App.xcodeproj/project.pbxproj`
      to the Android `versionName` (currently 1.1.0). The build number is
      set by Codemagic on each upload.
- [x] **iPhone only** (done 2026-12-15): `TARGETED_DEVICE_FAMILY = 1`, so no iPad
      layout or iPad screenshots are needed. iPads can still install the app
      and run it as an iPhone app. Adding iPad later is easy; Apple doesn't
      let an app drop it once released.
- [x] **Icons and splash** (done 2026-12-13): generate the iOS set with `@capacitor/assets`
      (runs on Windows). The App Store icon must have no transparency.
      Made from `assets/icon.png` with the same defaults as Android (white
      splash, `#111111` in dark mode): `npx @capacitor/assets generate --ios`.

## 2. Info.plist and capabilities

All as text edits (see §0). All done 2026-12-13.

- [x] `NSMicrophoneUsageDescription` (English + Arabic) for recite mode.
- [x] `NSLocationWhenInUseUsageDescription` (English + Arabic) for prayer
      times and Qibla (`@capacitor/geolocation`). The plugin also needs
      `NSLocationAlwaysAndWhenInUseUsageDescription`, with the same text (never
      shown; its location library can run in the background).
- [x] Arabic versions of those two go in `ar.lproj/InfoPlist.strings`
      (needs a pbxproj entry); add `ar` to `CFBundleLocalizations` so iOS
      treats the app as Arabic-capable.
- [x] **Background audio**: `UIBackgroundModes` → `audio`, so recitation keeps
      playing with the screen locked.
- [x] **Sign in with Apple**: `com.apple.developer.applesignin` in
      `App.entitlements`, and `CODE_SIGN_ENTITLEMENTS` pointing at it in
      the pbxproj.
- [x] **Backups in the Files app**: `UIFileSharingEnabled` and
      `LSSupportsOpeningDocumentsInPlace`, both `YES`. "Export My Data" saves
      into the app's Documents folder, which Files shows (On My iPhone ›
      Rafeeq) only with these keys; the app's message already points there.
- [x] **Export compliance**: `ITSAppUsesNonExemptEncryption` = `NO` (HTTPS
      only), or every TestFlight build waits on the encryption question.
- [x] **Privacy manifest** (`PrivacyInfo.xcprivacy`) covering the
      required-reason APIs the plugins use. None of the npm plugins ships
      one, so the app's declares UserDefaults (`CA92.1`: Preferences,
      social login) and file timestamps (`C617.1`: Filesystem stat/readdir).
      Capacitor, RevenueCat and Google Sign-In bring their own. A plugin
      update that adds a required-reason API needs a line here too.

## 3. Sign-in

- [ ] **Apple sign-in setup**: a Services ID and a Sign in with Apple key. In
      Supabase's Apple provider set the Services ID and add the iOS bundle id
      among the client ids; add `rafeeq://auth/callback` to Supabase's redirect
      allow-list (URL Configuration).
- [ ] **Edge Function secrets** for Apple: `APPLE_TEAM_ID`, `APPLE_KEY_ID`,
      `APPLE_PRIVATE_KEY`, `APPLE_BUNDLE_ID`. Without them, deleting an
      account that holds an Apple token fails (502) rather than leave Apple's
      grant live.
- [ ] **Google sign-in on iOS**: the code is done. `auth.service.ts` passes
      `REACT_APP_GOOGLE_IOS_CLIENT_ID` as `iOSClientId` and the Web client id
      as `iOSServerClientId`, and Codemagic adds the reversed client id to
      Info.plist as a URL scheme. Still to do by hand:
      - create an **iOS** OAuth client in Google Cloud (same project as the
        Web client), bundle id `com.rafeeq.quranquiz`;
      - put its id (`….apps.googleusercontent.com`) in `.env.production` and
        `.env.local` as `REACT_APP_GOOGLE_IOS_CLIENT_ID`, and in the
        Codemagic `rafeeq_env` group (the iOS build stops without it);
      - add it to the Supabase Google provider's client ids, next to the Web
        client id.
- [x] **Apple button** (done 2026-12-15): `SignInSheet` uses Apple's own logo file
      (the "medium" one in Sign in with Apple JS) at the button's full height,
      with the title at 43% of that height in the system font and Apple's own
      Arabic wording. Device check: both titles fit on the narrowest iPhone.
- [ ] Optional: `REACT_APP_APPLE_SIGNIN=on` shows Apple on Android too (iOS
      always shows it). Known limit: Apple accounts created through the
      Android web flow have no stored Apple token, so deletion can't revoke
      Apple's grant for them.

## 4. Rafeeq Pro on iOS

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

## 5. Android-only features: scope of the first iOS release

These are native Kotlin on Android (`android/app/src/main/java/com/rafeeq/`)
or behind `getPlatform() === "android"` checks; none of it exists on iOS.
Scope (owner, 2026-12-15): nothing is left for after the first release.

| Android feature | iOS equivalent | First release? |
|---|---|---|
| Android Auto (`auto/`) | **Code done 2026-12-16; needs Apple's approval (§1).** CarPlay (`CarPlaySceneDelegate.swift`): nine reciters › surahs › now playing, with speed, previous/next page and repeat-page buttons, and it starts without the app being opened first. It stays hidden in the car until the entitlement is granted and `CARPLAY` is `"on"` in `codemagic.yaml`. Check in a car: play with the app closed, change reciter and surah, the steering-wheel buttons, then open the app on the phone and see the same verse | Yes; waits for Apple's approval |
| Ringing prayer alarms (`prayer/AlarmRing*`) | **Done 2026-12-16.** iOS 26+: real alarms through AlarmKit, which ring until stopped, in silent mode and Focus, with Snooze. Earlier iPhones: a notification with a 30 s sound and Snooze/Stop buttons, silent in silent mode; the Alarms sheet says so. Nothing of ours runs at ring time, so the next 40 rings (20 as notifications) are booked ahead and topped up when the app opens or an alarm is stopped (`AlarmBooker.swift`; rules in `RafeeqCore/AlarmRules.swift`). Not on iOS: the phone's own sounds (a file can be picked), the vibration switch, the missed-alarm notice. Check on the iPhone: the permission prompt, a ring with the app closed and the phone locked, Snooze and its countdown, Stop, a picked sound, Arabic | Yes; device check pending |
| Prayer-time notifications, azkar, Sunnah fasting, Hifz streak reminders (`*Scheduler.kt`) | **Done in JS:** `ios-reminders.ts` books them as local notifications (`@capacitor/local-notifications` 8.x) with the Android timing rules and wording, the next 64 at most (iOS's pending limit, about a week with everything on), re-booked on every launch, return to the app, and change of setting, location or language. Taps open the same `rafeeq://` pages. Someone who doesn't open the app for that long stops getting reminders until they do. Check on the iPhone: permission prompt, delivery with the app closed, tap routing, Arabic text | Yes; device check pending |
| Home-screen widgets: prayer (`PrayerWidget*`), verse of the day, Hifz streak, tracker, azkar (`widgets/`) | **Done 2026-12-16** in Swift (`ios/App/RafeeqWidgets`, `ios/App/RafeeqCore`), sharing data through the App Group. Same content and colours as Android. Ticking a prayer on the widget itself needs iOS 17+; before it a tap opens the tracker. Two differences: no appearance screen (colours, transparency, font size) and no arrows to step through the prayers. `ios-core-sync.test.ts` keeps the Swift prayer times, surah names and wording equal to the app's and Android's. Check on the iPhone: all five, day and night, a tick reaching the tracker, and the times staying right for a day with the app closed | Yes; device check pending |
| App icon shortcuts (`xml/shortcuts.xml`) | **Done 2026-12-15:** `UIApplicationShortcutItems` in Info.plist, opened by `SceneDelegate.swift`; `app-shortcuts.test.ts` keeps them the same as Android's. Check on the iPhone: each one with the app closed and with it open, and the Arabic names | Yes; device check pending |
| Native audio engine + file cache (Media3) | **Done 2026-12-16** with AVPlayer (`Recitation.swift`, `RecitationPlayer.swift`; rules in `RafeeqCore/RecitationSession.swift`). The app's page decides what plays while it is on screen; with the phone locked or the app in the background the native side carries on with the same range, repeats and pauses, and hands the session back on return. Saved verses are files in the app's Library folder, out of iCloud backup. Check on the iPhone: lock-screen buttons and scrubbing, a long surah with the phone locked, verse repeat / range repeat / pause between verses while locked, returning to the app mid-surah, a phone call, unplugging headphones, speed, switching off the network with a downloaded surah | Yes; device check pending |
| In-app update prompt (`update/`) | None (App Store updates itself) | Leave out; make sure it no-ops |
| Prayer page: times, location, settings, Qibla bearing (`RafeeqPrayer` plugin: `PrayerTimesEngine.kt`, `QiblaEngine.kt`) | **Done in JS:** `prayer-engine.ts` (`adhan` npm, same rules as adhan-java; declination from `magvar`, WMM2025) over settings in `prayer-local.ts` (localStorage); `prayerBackend()` picks native on Android, JS on iOS. The Worship Tracker and azkar times follow, since they read the same service. Check on the iPhone: location prompt, times against a local timetable, compass | Yes; device check pending |
| Place name over the prayer page (`PlaceNameResolver.kt`, Android Geocoder) | **Done:** Apple's CLGeocoder through `@capgo/nativegeocoder` (loaded only on iOS), English + Arabic, kept within 5 km like Android (`prayer-times.service.ts`, `prayer-local.ts`). The plugin is MPL-2.0: fine unmodified; credit it if an open-source licences screen is ever added | Yes; device check pending |
| Qibla compass needle | `webkitCompassHeading` is read; iOS 13+ needs `DeviceOrientationEvent.requestPermission()` from a tap: done, a "Turn on compass" button under the dial (`qibla.service.ts`, `QiblaHeader.tsx`) | Yes; device check pending |
| Hifz native file copy | localStorage only | Yes as is |
| Landscape viewer (`useViewerRotation.ts`) | Check it rotates, or lock portrait | Check |

Checks that apply whatever the scope:

- [ ] **Text size**: Ionic 8 scales the root font with Dynamic Type on iOS
      (`--ion-dynamic-font`, on by default, Safari only). Check it against
      the 130% text-size cap in `src/index.css`, so large accessibility sizes
      don't break the mushaf and quiz layouts.
- [ ] **Storage origin**: `capacitor.config.ts` uses `iosScheme: "ionic"`
      (Android uses `https`), so iOS has its own localStorage/IndexedDB
      origin. Check that storage and the WebView CSS floor
      (`docs/webview-compat-audit.md`) behave on the oldest supported iOS.
- [ ] **Safe areas**: notch / Dynamic Island / home indicator against the
      fixed `BottomNavBar` and the mushaf.
- [ ] **Tajweed colours**: QF's V4 "colrv1" fonts are in fact COLR
      **version 0** + CPAL (checked with fontTools, Dec 2026), which Safari
      draws, except 17.0–17.1 (WebKit bug 262223, fixed in 17.2). Every glyph
      also has a plain outline, so where colour fails the page is black text,
      never blank. Check day, night, tajweed off (mono palette) and the recite
      glow. QF also serves OT-SVG files (`v4/ot-svg/{light,dark}/woff2`), but
      they bake the colours in, so mono and glow would not work with them.
- [ ] **Recite mode**: the mic is read at 16 kHz through the WebView
      (`pcm-capture.ts`). Check recognition works, and that recitation audio
      afterwards still comes from the speaker, not quietly from the earpiece
      (a known WKWebView audio-session behaviour once the mic has been used).
- [ ] **Downloads**: downloaded recitations are files in `Library/NoCloud/quran-audio`
      on iOS. Check a whole-surah download, playing it offline, and that the
      downloads screen counts and deletes it.
- [ ] **Notifications off**: turn Rafeeq's notifications off in iPhone
      Settings with a reminder on. Settings should show "Reminders can't
      show", and its button should open Rafeeq's page in the Settings app
      (`openAppSettings` opens `app-settings:`).
- [ ] **Backup**: export, then find the file in Files and import it back.
- [ ] **Copy**: copying the RevenueCat user id and a search result
      (`navigator.clipboard`).
- [x] **Onboarding / What's new copy**: steps, slides and What's new
      features carry `platforms` (`tourCatalog.ts`). iOS drops the widget
      settings and gets its own steps: "Turn on the compass" on the
      Qibla, and a prayer-reminders step saying to open the app weekly.
      Device check: the compass step shows before access is granted.

## 6. Build and store

- [ ] **Codemagic setup** (`codemagic.yaml` is ready; Node 22, SPM,
      tag-only trigger):
  - Connect the GitHub repo.
  - Team integrations → App Store Connect: add an API key (App Store
    Connect → Users and Access → Integrations, role App Manager) and name
    it `Rafeeq ASC Key`.
  - Code signing: let Codemagic fetch/create the distribution certificate
    and App Store profiles for `com.rafeeq.quranquiz` and
    `com.rafeeq.quranquiz.widgets` with that key (§1 first).
  - Environment variable group `rafeeq_env` with every key from
    `.env.production`: `REACT_APP_CONTENT_API_BASE`,
    `REACT_APP_GOOGLE_WEB_CLIENT_ID`, `REACT_APP_PRO_GATE`,
    `REACT_APP_QF_CLIENT_ID`, `REACT_APP_SUPABASE_PUBLISHABLE_KEY`,
    `REACT_APP_SUPABASE_URL`, `REACT_APP_TOKEN_BROKER_URL`,
    `REACT_APP_REVENUECAT_IOS_KEY`, `REACT_APP_GOOGLE_IOS_CLIENT_ID` (§3).
    Keep it in step whenever `.env.production` changes.
  - Replace `APP_STORE_APPLE_ID` in `codemagic.yaml`.
- [ ] **Token broker CORS**: the iOS WebView origin is `ionic://localhost`.
      The Worker echoes only origins listed in its `ALLOWED_ORIGIN` secret
      (`token-broker/src/index.ts`), so add `ionic://localhost` there with
      `wrangler secret put ALLOWED_ORIGIN`, or every broker call (Soniox,
      content API) fails on iOS only.
- [ ] **App Privacy** answers in App Store Connect (mirror Play's Data
      safety: name, email, user id, purchase history, user content for Pro
      sync, audio sent to Soniox for recite). Decide how to answer for the
      place-name lookup: coordinates go to Apple's geocoder (an OS service)
      when a location is set, never to Rafeeq's servers. Once decided, list the
      same data types under `NSPrivacyCollectedDataTypes` in
      `ios/App/App/PrivacyInfo.xcprivacy` (empty for now).
- [ ] **App Review notes**: reviewer account with promotional Pro (the
      RevenueCat reviewer account already has lifetime Pro); in-app account
      deletion is in Account (Guideline 5.1.1(v)); explain what the
      microphone is for.
- [ ] Screenshots (6.9" iPhone; no iPad set, the app is iPhone-only), listing text (English + Arabic), age rating.
- [ ] **Release notes**: add iOS "What's New" alongside `RELEASE-NOTES.md`
      for each App Store version.
