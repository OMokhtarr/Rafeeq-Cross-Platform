# Mushaf Type Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the mushaf dropdown in Settings with a row that opens a new "Mushaf type" screen of swipeable preview cards (1405 first), with tajweed switch and rules.

**Architecture:** Settings persistence (`rafiq_settings_v1`) moves out of `Settings.tsx` into `settings-store.ts` so both screens read/write it the same way; `TajweedInfoModal` moves to its own file for the same reason. The new screen is its own Ionic route like `/tafsir-settings`. Previews are 8 static WebP files picked by `(kind, night, tajweed)`.

**Tech Stack:** React 18 + Ionic 8, react-router 5, Jest via react-scripts.

**Spec:** `docs/superpowers/specs/2026-12-06-mushaf-type-screen-design.md`

## Global Constraints

- Page width: `max-width: var(--max-width-mobile, 600px)`, `margin: 0 auto`; never a literal px.
- Scrolling container: `padding-bottom: calc(var(--bottom-nav-height) + var(--space-6))`; `BottomNavBar active="more" fixed`.
- No visible scrollbars (the carousel included); no eslint-disable comments.
- Green only as fills (selected frame / tick badge fill is fine), gold for text/borders (project_unified_controls).
- Existing users keep their mushaf; `DEFAULT_MUSHAF` stays `madani_1405_tajweed`; 1405 listed first.
- Tests: `CI=true npx react-scripts test --watchAll=false <pattern>`.

## Review Focus

1. Settings stays mounted under the new screen: on return its in-memory copy is stale, and its next toggle would write the old mushaf back. Settings must re-read the store on view enter (Task 4 test).
2. Selecting a mushaf must reach `reconcileMushafSelection()` after the write, or the viewer/Android Auto keep the old layout (Task 3 test).
3. Saving from the new screen must only change the edited key, not stamp defaults over cloud-synced values (Task 1 test: `updateSettings` keeps other keys).
4. A stored retired kind (e.g. `qpc_v1`) must still show 1405 selected, not nothing (covered by `loadSettings` migration, Task 1 test).
5. English (LTR) vs Arabic (RTL): carousel order starts with 1405 at the reading start edge in both (Task 3: first card in DOM is 1405).

---

### Task 1: Settings store + shared TajweedInfoModal

**Files:**
- Create: `src/app/features/settings/settings-store.ts`
- Create: `src/app/features/settings/TajweedInfoModal.tsx` (moved as-is, with `TAJWEED_RULES`)
- Modify: `src/app/features/settings/Settings.tsx` (import both; delete local copies)
- Test: `src/app/features/settings/__tests__/settings-store.test.ts`

**Interfaces — Produces:**
- `export interface AppSettings` (unchanged fields), `export const DEFAULTS`, `export const STORAGE_KEY = "rafiq_settings_v1"`
- `export const MUSHAF_OPTIONS = [MUSHAFS.madani_1405_tajweed, MUSHAFS.qpc_v4_tajweed]`
- `export function loadSettings(): AppSettings`, `export function saveSettings(s: AppSettings): void`
- `export function updateSettings(patch: Partial<AppSettings>): AppSettings` — load, merge, save, return.
- `export default TajweedInfoModal` with the existing props `{ open, onClose, isNight, lang, isRTL }`.

- [ ] Step 1: tests — `updateSettings({ mushaf: "qpc_v4_tajweed" })` keeps a previously stored `azkarVibration: false`; dispatches `rafiq-settings-changed`; `loadSettings()` with stored `mushaf: "qpc_v1"` returns `madani_1405_tajweed`; `MUSHAF_OPTIONS[0].kind === "madani_1405_tajweed"`.
- [ ] Step 2: run, expect fail (module missing).
- [ ] Step 3: move code; implement `updateSettings`.
- [ ] Step 4: run new test + `Settings.` tests, expect pass.
- [ ] Step 5: commit `refactor(settings): settings store + shared tajweed modal`.

### Task 2: Preview images + picker

**Files:**
- Create: `public/images/mushaf-preview/{1405,1421}-{day,night}-{tajweed,plain}.webp` (8 files)
- Create: `src/app/features/settings/mushaf-preview.ts`
- Test: `src/app/features/settings/__tests__/mushaf-preview.test.ts`

**Interfaces — Produces:** `export function mushafPreviewSrc(kind: MushafKind, night: boolean, tajweed: boolean): string` → `"/images/mushaf-preview/1405-night-tajweed.webp"` etc. (`layoutFor(kind)` gives `1405`/`1421`).

- [ ] Step 1: test the 3 axes map to the file names above; every returned path exists under `public/`.
- [ ] Step 2: run, expect fail.
- [ ] Step 3: implement; capture images: dev server + Playwright, set `rafiq_settings_v1` (mushaf, showTajweedColors) and theme in localStorage, open the viewer on page 597, screenshot the `MushafPage` element at 2× on a ~400px-wide viewport, convert to WebP (q≈80). Script stays in the scratchpad.
- [ ] Step 4: run, expect pass; eyeball all 8.
- [ ] Step 5: commit `feat(settings): mushaf preview images`.

### Task 3: Mushaf type screen + route + strings

**Files:**
- Create: `src/app/features/settings/MushafSettings.tsx`, `MushafSettings.css`
- Modify: `src/App.tsx` (`<Route exact path="/mushaf-settings" component={MushafSettings} />`)
- Modify: `src/app/core/i18n/strings.ts` (type + ar + en): `settings.mushafType`, `mushafScreen: { title, subtitle, back, lines, desc1405, desc1421, tajweedRules }`
- Test: `src/app/features/settings/__tests__/MushafSettings.test.tsx`

**Interfaces — Consumes:** Task 1 store + modal, Task 2 `mushafPreviewSrc`, `reconcileMushafSelection`.

Layout: tfs-style header (back button, title, subtitle); horizontal `scroll-snap-type: x mandatory` row of `<button role="radio" aria-checked>` cards inside `role="radiogroup"`, ~78% width so the next card peeks; dots under it follow scroll; then a settings-card with the tajweed `Switch` row and a "Tajweed rules" row opening `TajweedInfoModal`. Copy: 1405 = original widely-used layout; 1421 = newer edition with revised line breaks/verse positions; "15 lines · 604 pages".

- [ ] Step 1: tests — first radio is 1405; clicking the 1421 card sets `aria-checked`, writes `mushaf: "qpc_v4_tajweed"` to the store and calls the mocked `reconcileMushafSelection` after the write; toggling tajweed off changes every preview `src` to `-plain.webp`; tajweed rules row opens the modal.
- [ ] Step 2: run, expect fail.
- [ ] Step 3: implement.
- [ ] Step 4: run, expect pass.
- [ ] Step 5: commit `feat(settings): Mushaf type screen`.

### Task 4: Settings row, refresh on return, tour

**Files:**
- Modify: `src/app/features/settings/Settings.tsx` (replace the `SelectRow` with a nav row; drop `SelectRow` if unused; reload on `useIonViewWillEnter`)
- Modify: `src/app/features/onboarding/onboardingCopy.ts` (`settings.mushaf.select` copy, ar + en: tap to choose by preview)
- Test: `src/app/features/settings/__tests__/Settings.mushaf.test.tsx`

Row: `ICONS.book`, label `ts.mushafType`, value = current mushaf label, chevron by direction; `history.push("/mushaf-settings")`; keeps `tour="settings.mushaf.select"`. On view enter, run the same merge the `useSyncRefresh` callback does (extract it to a local `refreshFromStore()`).

- [ ] Step 1: tests — row shows "Madani 1405" by default and navigates to `/mushaf-settings`; after the store changes to 1421 and view-enter fires, the row shows "Madani 1421" and a later toggle saves `mushaf: "qpc_v4_tajweed"` (not the stale 1405).
- [ ] Step 2: run, expect fail.
- [ ] Step 3: implement.
- [ ] Step 4: run whole `settings` + `onboarding` test folders, expect pass; `npx tsc --noEmit` clean.
- [ ] Step 5: commit `feat(settings): Mushaf type row opens the new screen`.
