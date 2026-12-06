# Play Update Prompt Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When Google Play offers this user a newer Rafeeq, show a one-time card with Update (→ Play Store page) and Later.

**Architecture:** An in-project Capacitor plugin (`RafeeqUpdate`) asks Play's In-App Updates library whether an update is available and opens the store page. A JS service wraps it (no-op off Android) and owns the once-per-version rule. An `UpdateNote` card, modelled on `ProNote`, is mounted inside `TourProvider` and waits while onboarding shows anything.

**Tech Stack:** Kotlin + `com.google.android.play:app-update:2.1.0`, React 18 + Ionic 8, Jest (react-scripts).

**Spec:** `docs/superpowers/specs/2026-12-06-play-update-prompt-design.md`

## Global Constraints

- Android only; web and iOS never show the card and never throw.
- Any Play failure (sideloaded, no Play, offline) = "no update", silently.
- Once per version: the offered `availableVersionCode` is stored when the user taps Update or Later (Back / backdrop count as Later); the card shows only when Play offers a higher code than the stored one.
- Never on screen together with the welcome slides, What's new, or a spotlight tour.
- Check on cold start and on every return to the foreground.
- Green only as a fill (Update button); gold for text/borders (unified controls rule).
- No ESLint disable comments; no visible scrollbars; widths via `var(--max-width-mobile, 600px)`; card clears `--bottom-nav-height`.
- Don't run gradle / cap sync (owner builds).

## Review Focus

1. Play's check never resolves or rejects → no card, no error logged as a crash (Task 1 test `checkForUpdate returns null when the plugin rejects`).
2. Check resolves while What's new / a tour is up → card appears only after it closes (Task 2 test `waits until onboarding is idle`).
3. Resume fires again while the card is open or a check is in flight → one card, one check at a time (Task 2 test `a resume while open does not stack a second check`).
4. Stored value is garbage (`"abc"`) → treated as nothing dismissed (Task 1 test `ignores a corrupt stored value`).
5. Android Back while the card is open → closes it and records Later, does not exit the app (Task 2 test `Back closes the card and records the version`).

---

### Task 1: Update service (plugin wrapper + once-per-version rule)

**Files:**
- Create: `src/app/core/services/native/app-update.service.ts`
- Test: `src/app/core/services/native/__tests__/app-update.service.test.ts`

**Interfaces:**
- Produces:
  - `export const DISMISSED_KEY = "rafiq_update_dismissed_v1"` (localStorage)
  - `checkForUpdate(): Promise<number | null>` — offered versionCode, or null (not Android, no update, any error)
  - `openStore(): Promise<void>` — swallows errors
  - `shouldOffer(offered: number | null): boolean` — true iff offered is a number greater than the stored dismissed code (or nothing stored)
  - `markOffered(code: number): void` — stores the code
- Plugin JS contract: `registerPlugin("RafeeqUpdate")` with `check(): Promise<{ available: boolean; availableVersionCode?: number }>` and `openStore(): Promise<void>`. Gate on `Capacitor.getPlatform() === "android"`.

- [ ] **Step 1: Write failing tests** (mock `@capacitor/core`: `Capacitor.getPlatform`, `registerPlugin` returning `{ check, openStore }` jest fns)
  - `checkForUpdate returns the offered code on Android` — check resolves `{available:true, availableVersionCode:28}` → `28`
  - `checkForUpdate returns null when no update` — `{available:false}` → `null`
  - `checkForUpdate returns null when the plugin rejects` → `null`
  - `checkForUpdate returns null off Android without calling the plugin` — platform `"web"` → `null`, `check` not called
  - `shouldOffer` table: nothing stored + 28 → true; stored 28 + 28 → false; stored 28 + 29 → true; `null` → false
  - `ignores a corrupt stored value` — stored `"abc"` + 28 → true
  - `markOffered stores the code` — `localStorage.getItem(DISMISSED_KEY) === "28"`
  - `openStore swallows a rejection`

- [ ] **Step 2: Run, expect FAIL (module missing)**
  Run: `CI=true npx react-scripts test --watchAll=false --testMatch "**/.claude/worktrees/play-update-prompt/src/app/core/services/native/__tests__/app-update.service.test.ts"`

- [ ] **Step 3: Implement `app-update.service.ts`** per Interfaces.

- [ ] **Step 4: Run, expect PASS**

- [ ] **Step 5: Commit** `feat(update): Play update check service with once-per-version rule`

---

### Task 2: UpdateNote card + onboarding-idle gate

**Files:**
- Modify: `src/app/core/i18n/strings.ts` — `update: { noteTitle; noteLine; noteCta; noteDismiss }` in `AppStrings`, `ar`, `en`
- Modify: `src/app/features/onboarding/TourProvider.tsx` — `export const useOnboardingIdle(): boolean` (context, true when `deck === null && active === null`; default `true` outside the provider)
- Create: `src/app/features/update/UpdateNote.tsx`, `src/app/features/update/UpdateNote.css`
- Modify: `src/App.tsx` — render `<UpdateNote />` after `<MainRouterOutlet />` inside `<TourProvider>`
- Test: `src/app/features/update/__tests__/UpdateNote.test.tsx`

**Interfaces:**
- Consumes: Task 1's `checkForUpdate`, `shouldOffer`, `markOffered`, `openStore`; `App.addListener("appStateChange", ({isActive}) => …)` from `@capacitor/app`; `registerOverlay` from `core/utils/overlay-registry`; `useLang().t.update`.
- Produces: `export default UpdateNote: React.FC` (no props).

Copy (fixed):
- ar: noteTitle `"يتوفر إصدار جديد من رفيق"`, noteLine `"حدّث التطبيق لتحصل على أحدث الإصلاحات والميزات"`, noteCta `"تحديث"`, noteDismiss `"لاحقًا"`
- en: noteTitle `"A new version of Rafeeq is ready"`, noteLine `"Update for the latest fixes and features."`, noteCta `"Update"`, noteDismiss `"Later"`

Behaviour: on mount and on each `isActive: true`, if no check is in flight and no card is open, `checkForUpdate()`; if `shouldOffer(code)`, hold `offered = code`. Render the card when `offered !== null && idle`. Update → `markOffered`, close, `openStore()`. Later / backdrop / Back (via `registerOverlay` while shown) → `markOffered`, close. Layout and look copy `ProNote.css` (bottom-centre card above the nav, gold title, green-filled CTA, plain dismiss, rise animation, reduced-motion off) under `update-note-*` class names; no star icon.

- [ ] **Step 1: Write failing tests** (mock the Task 1 service module and `@capacitor/app`; wrap in a test provider for idle; pattern from `subscription/__tests__/ProNote.test.tsx`)
  - `renders nothing when no update is offered`
  - `shows the Arabic card when an update is offered` — contains `"يتوفر إصدار جديد من رفيق"` and `"تحديث"`
  - `Update records the version and opens the store` — `markOffered(28)`, `openStore` called, card gone
  - `Later records the version and closes`
  - `Back closes the card and records the version` — `closeTopOverlay()` → card gone, `markOffered(28)`
  - `waits until onboarding is idle` — idle false → nothing; flip idle true → card shown
  - `checks again when the app returns to the foreground` — fire the `appStateChange` listener with `{isActive:true}` → `checkForUpdate` called twice
  - `a resume while open does not stack a second check` — card open, resume → `checkForUpdate` still called once
  - `does not show when shouldOffer is false`

- [ ] **Step 2: Run, expect FAIL**

- [ ] **Step 3: Add strings, `useOnboardingIdle`, `UpdateNote` + CSS, mount in `App.tsx`.**

- [ ] **Step 4: Run the new test plus `src/app/features/onboarding` and `src/app/core/i18n` suites, expect PASS; `npx tsc --noEmit -p .` clean.**

- [ ] **Step 5: Commit** `feat(update): one-time "new version" card on launch and resume`

---

### Task 3: Native `RafeeqUpdate` plugin

**Files:**
- Modify: `android/variables.gradle` — `playAppUpdateVersion = '2.1.0'` (comment: Play In-App Updates, detection only)
- Modify: `android/app/build.gradle` — `implementation "com.google.android.play:app-update:$rootProject.ext.playAppUpdateVersion"`
- Create: `android/app/src/main/java/com/rafeeq/quranquiz/update/RafeeqUpdatePlugin.kt`
- Modify: `android/app/src/main/java/com/rafeeq/quranquiz/MainActivity.kt` — `registerPlugin(RafeeqUpdatePlugin::class.java)` beside the other two
- Modify: spec — add "Device test steps" section

**Interfaces:**
- Produces: `@CapacitorPlugin(name = "RafeeqUpdate")`
  - `check`: `AppUpdateManagerFactory.create(context).appUpdateInfo`; success → `{ available: info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE, availableVersionCode: info.availableVersionCode() }`; failure → `{ available: false }` (resolve, never reject)
  - `openStore`: `ACTION_VIEW market://details?id=<packageName>` with `FLAG_ACTIVITY_NEW_TASK`; on `ActivityNotFoundException` the `https://play.google.com/store/apps/details?id=<packageName>` URL; resolve

- [ ] **Step 1: Add dependency, plugin, registration.**
- [ ] **Step 2: Static check** — imports resolve to `com.google.android.play.core.appupdate.AppUpdateManagerFactory` and `com.google.android.play.core.install.model.UpdateAvailability`; plugin name matches the JS `registerPlugin("RafeeqUpdate")`. Gradle not run (owner builds).
- [ ] **Step 3: Write device test steps in the spec** (internal testing track: install versionCode N from Play, publish N+1 to the same track, reopen app → card; Later → reopen → no card).
- [ ] **Step 4: Commit** `feat(update): native RafeeqUpdate plugin over Play In-App Updates`
