# Tajweed Notes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In recite mode, mark wrong harakat red and madd, ghunnah and qalqalah slips orange as the reciter pauses, and list every slip after stopping.

**Architecture:** Tasmee's reason per word travels beside the words, on finals only, as a list of changes. The recite driver hands it to the recite hook, which keeps a map of notes for the session; the aligner and the reveal never see it. A new `finish()` on the stream lets the last phrase be graded after the mic closes.

**Tech Stack:** Kotlin, Swift, Capacitor 8, React 18 + TypeScript, Jest 27.

**Spec:** `docs/superpowers/specs/2026-12-27-tajweed-notes-design.md`, Parts 2 to 5

**Starts after:** `docs/superpowers/plans/2026-12-27-tasmee-0.8.1-upgrade.md` is merged and device-tested.

## Global Constraints

- Work in the main directory on branch `feat/tajweed-notes`. No worktrees. Run `git status` first; check the branch in the same command as each commit.
- Never show a tajweed tick, a score, or "no tajweed mistakes".
- A note never moves the reveal, changes the place, or starts a search.
- Quizzes, voice search and the other engines behave exactly as before.
- Kotlin and Swift rules are twins: change both in the same task.
- Colours: word slips and wrong harakat `#d32f2f` day / `#ff6b6b` night, dotted; tajweed `#b45309` day / `#ffb74d` night, solid. Glyphs keep their colour.
- UI work: use the frontend-design skill. Page width `var(--max-width-mobile, 600px)`; no visible scrollbars; Arabic numerals through `toHindiNumbers` in Arabic; both languages and themes.
- No ESLint disable comments. Jest resets mocks between tests (`resetMocks`): set mock behaviour in `beforeEach`.
- JS tests: `CI=true npx react-scripts test --watchAll=false <path>`.
- Do not run Gradle without asking the owner; check Kotlin with Android Studio's bundled compiler, as in the upgrade plan. Swift compiles only on GitHub; pushing needs the owner's OK.

## Review Focus

1. Stop, then start again within a second: no note from the first recording appears in the second (Task 4, `drops late notes of an earlier recording`).
2. Stop twice, or leave recite mode while the last phrase is being graded: nothing hangs and no review appears (Task 4, `leaving while finishing shows no review`).
3. A word noted for ghunnah, then marked missed: only the red mark and one review row (Task 4, `a marked word hides its note`).
4. 2:181, 8:6, 13:37 and 37:130, where the bundled text has one word more than the page: the review shows the right word (Task 7, `names a word after a joined pair`).
5. "Hear the ayah" in the review: plays, never turns the mic on, never chimes (Task 7, `hearing from the review leaves the mic off`).

## File Structure

| File | Role |
|---|---|
| `recite/TasmeeNotes.kt`, `RafeeqRecite/TasmeeNotes.swift` (new) | Which notes changed since the last final |
| `TasmeeWindow.kt/.swift`, `TasmeeBackend.kt`, `TasmeeTracker.swift`, `TasmeeReciter.swift`, both plugins | Carry reasons, `finish` |
| `stt/types.ts`, `ondevice.plugin.ts`, `ondevice.adapter.ts` | The JS contract |
| `hooks/recite/shared/tajweedNotes.ts` (new) | Pure rules: apply, what is visible, page keys |
| `hooks/recite/shared/reciteReview.ts` (new) | Pure: the review list |
| `deepgramDriver.ts`, `reciteCore.ts`, `useLatestMistake.ts`, `useReciteMode.ts` | Session state |
| `MushafPage.tsx/.css`, `PageViewer.tsx`, `ReciteMistakeBar.tsx` | Marks and bar |
| `viewer/ReciteReviewBar.tsx`, `viewer/ReciteReviewSheet.tsx` + CSS (new) | Review |
| `settings-store.ts`, `Settings.tsx`, `strings.ts` | Switch and texts |

---

### Task 1: Native reasons on finals

**Files:** Create `TasmeeNotes.kt`, `TasmeeNotes.swift`. Modify `TasmeeWindow.kt/.swift`, `TasmeeBackend.kt`, `TasmeeTracker.swift`, `TasmeeReciter.swift`, `ReciteBackend.kt`, `RafeeqRecitePlugin.kt/.swift`. Test `TasmeeNotesTest.kt`, `TasmeeNotesTests.swift`, `TasmeeTrackerTests.swift`.

**Interfaces — Produces:**
- `enum class TReason { NONE, VOWEL, MADD, GHUNNAH, QALQALAH }`; `TWord` gains `val reason: TReason = TReason.NONE` (last).
- `data class OutNote(val surah: Int, val ayah: Int, val word: Int, val reason: String?)`; Swift `public struct ReciteNote: Equatable, Sendable` with the same fields. `reason` is `"vowel"`, `"madd"`, `"ghunnah"`, `"qalqalah"` or null.
- `TasmeeWindow.Update` gains `cutAt: Pair<Int, Int>?` (Swift `(ayah: Int, index: Int)?` as a small Equatable struct): the first word left out by a relocation, else null.
- `class TasmeeNotes(surah: Int) { fun update(words: List<TWord>, cutAt: Pair<Int, Int>?): List<OutNote> }`, called on finals only.
- `ReciteSink.words(words, isFinal, tajweed: List<OutNote> = emptyList())`; Swift `onWords: ([ReciteWord], Bool, [ReciteNote]) -> Void`.
- `reciteEvent` gains `tajweed: [{surah, ayah, word, reason}]`, present only when not empty. A cleared note has `reason: null` (Kotlin `JSONObject.NULL`, Swift `NSNull()`).

Rules: consider judged words before `cutAt`. A HARAKAT word has its reason; CORRECT and WRONG have null. Emit a word when it is new to this session or its value changed. New words with null **are** emitted: that is how a re-read passage clears notes from an earlier session.

- [ ] **Step 1: Write the failing tests** (Kotlin; the same cases in Swift)

```kotlin
class TasmeeNotesTest {
    private fun w(ayah: Int, i: Int, s: TStatus, r: TReason = TReason.NONE) = TWord(ayah, i, s, "", r)
    private fun List<OutNote>.short() = map { "${it.ayah}:${it.word}=${it.reason}" }

    @Test fun reportsJudgedWordsOnce() {
        val notes = TasmeeNotes(2)
        val words = listOf(w(5, 0, TStatus.CORRECT), w(5, 1, TStatus.HARAKAT, TReason.GHUNNAH), w(5, 2, TStatus.PENDING))
        assertEquals(listOf("5:0=null", "5:1=ghunnah"), notes.update(words, null).short())
        assertEquals(emptyList<String>(), notes.update(words, null).short())
    }

    @Test fun aWordReadAgainProperlyClearsItsNote() {
        val notes = TasmeeNotes(2)
        notes.update(listOf(w(5, 0, TStatus.HARAKAT, TReason.MADD)), null)
        assertEquals(listOf("5:0=null"), notes.update(listOf(w(5, 0, TStatus.CORRECT)), null).short())
    }

    @Test fun aWrongWordHasNoNote() =
        assertEquals(listOf("5:0=null"), TasmeeNotes(2).update(listOf(w(5, 0, TStatus.WRONG)), null).short())

    @Test fun leavesOutWhatARelocationLeavesOut() =
        assertEquals(
            listOf("5:0=vowel"),
            TasmeeNotes(2).update(
                listOf(w(5, 0, TStatus.HARAKAT, TReason.VOWEL), w(5, 1, TStatus.WRONG), w(5, 2, TStatus.HARAKAT, TReason.MADD)),
                cutAt = 5 to 1,
            ).short(),
        )
}
```

  Add to the window tests of both platforms: three WRONG words from 3:1 give `cutAt == (3, 1)`; no relocation gives null.
- [ ] **Step 2: Run the Kotlin tests; expect FAIL.**
- [ ] **Step 3: Implement** `TasmeeNotes`, `cutAt` and the mapping from `MistakeReason`. The backend and tracker make a new `TasmeeNotes` in `track()`, beside the window, and call it in `send()` when the update is final (a relocation is).
- [ ] **Step 4: Put `tajweed` in both plugins' events.** Update the event comment in `RafeeqRecitePlugin.kt:35`.
- [ ] **Step 5: Extend `testFollowsARealRecitation`:** Husary's Al-Ikhlas has no note with a reason. Every ayah there ends on د, so if a qalqalah note appears, do not loosen the test: report it to the owner as a reason to take qalqalah out of `SHOWN_REASONS`.
- [ ] **Step 6: Run the Kotlin tests; expect PASS.** Type-check the Android files.
- [ ] **Step 7: Commit:** `feat(recite): Tasmee's reasons for a word reach the app`

---

### Task 2: Native `finish()`

**Files:** Modify `ReciteBackend.kt`, `TasmeeBackend.kt`, `RafeeqRecitePlugin.kt`, `TasmeeReciter.swift`, `RafeeqRecitePlugin.swift`. Test: `TasmeeTrackerTests.swift`.

**Interfaces — Produces:**
- `ReciteBackend.finish(done: () -> Unit)`, default `{ stop(); done() }`.
- `TasmeeReciter.finish(_ done: @escaping () -> Void)`.
- Plugin method `finish()` on both platforms, resolving with nothing once the run has ended. iOS: add it to `pluginMethods`.

Rules:
- No engine, or the place is unknown, or surah 114 is complete: stop at once, then `done`.
- Otherwise call the engine's `stop()`, which closes the mic and lets it send its last finals. End 300 ms after the latest final (a queued one can come before the last), and at most 1,500 ms after `finish`. A relocation ends it at once.
- Ending calls the normal `stop()`. `stop()` runs a waiting `done` exactly once, last, so a new start, a hard stop, an engine error or an iOS interruption all release the waiting call.
- While finishing, words and notes are still sent as usual; JS ignores the words.
- In the Android plugin, `done` must not call `stopActive()` again: it clears `active` only if the run is still its own, then resolves.

- [ ] **Step 1: Write the failing Swift tests**, with `listen: { $0.feedTestWav(url) }` and `XCTSkip` without `RECITATION`:
  - `testFinishGradesTheLastPhrase`: once the first word is settled, `finish`; `done` is called once, within 2 s, and at least one final arrived after the call or before `done`.
  - `testStopReleasesAWaitingFinish`: `finish`, then `stop()` → `done` was called once and no words arrive afterwards.
  - `testFinishWithNothingRunning` (no recording needed): `done` is called at once.
- [ ] **Step 2: Implement on both platforms.**
- [ ] **Step 3: Type-check the Android files:** no errors. 
- [ ] **Step 4: Commit:** `feat(recite): finish grades the last phrase before the engine closes`
- [ ] **Step 5: Ask the owner to approve pushing the branch now.** This is the first time the Swift of Tasks 1 and 2 compiles. The iOS compile run must pass before Task 3 builds on it.

---

### Task 3: The JS contract

**Files:** Modify `src/app/core/services/audio/stt/types.ts`, `ondevice.plugin.ts`, `ondevice.adapter.ts`, `speech-to-text-stream.service.ts` (re-export). Test `src/app/core/services/audio/__tests__/ondevice.adapter.test.ts`.

**Interfaces — Produces** (in `types.ts`):

```ts
export type TajweedReason = "vowel" | "madd" | "ghunnah" | "qalqalah";
/** A word whose verdict changed. `word` is the page's 0-based word index;
 *  `reason` null clears an earlier note. */
export interface TajweedChange { surah: number; ayah: number; word: number; reason: TajweedReason | null }
// SttStreamEvent gains:  tajweed?: TajweedChange[];
// SttStreamHandle gains:
/** Closes the mic, then delivers what the last phrase still changes in
 *  `tajweed` and nothing else. Resolves when nothing more will come. */
finish?: () => Promise<void>;
```

`NativeReciteEvent.tajweed?: TajweedChange[]`; `RafeeqRecitePlugin.finish(): Promise<void>`.

- [ ] **Step 1: Write the failing tests** (add `finish: jest.fn()` to the plugin mock, resolving in `beforeEach`)
  - `passes tajweed changes through with the engine's own word number`: a Tasmee final for 2:181 with `tajweed: [{surah:2, ayah:181, word:5, reason:"madd"}]` → the event's `tajweed` equals it unchanged.
  - `an event without tajweed has no tajweed key`.
  - `finish delivers only tajweed`: call `finish()`; while the native promise is pending, a final with words and tajweed arrives → `onEvent` gets `{ text: "", isFinal: true, tajweed: [...] }`; a final without tajweed gives no event.
  - `finish removes the listeners and does not call native stop`.
  - `stop during finish calls native stop once and ends the delivery`.
  - `an error while finishing is not reported`.
  - `finish resolves when native finish rejects`.
- [ ] **Step 2: Run; expect FAIL:** `CI=true npx react-scripts test --watchAll=false src/app/core/services/audio`
- [ ] **Step 3: Implement.** `finish` waits for the native call, then for the event chain, before removing listeners. It must not call native `stop()` afterwards: a new run may have begun. A second `finish()`, or one after `stop()`, resolves at once.
- [ ] **Step 4: Run; expect PASS**, existing tests unchanged.
- [ ] **Step 5: Commit:** `feat(recite): tajweed changes and finish in the stream contract`

---

### Task 4: Notes in the recite session

**Files:** Create `src/app/core/hooks/recite/shared/tajweedNotes.ts`. Modify `reciteCore.ts`, `deepgram/deepgramDriver.ts`, `shared/useLatestMistake.ts`, `useReciteMode.ts`. Test `shared/__tests__/tajweedNotes.test.ts`, `shared/__tests__/useLatestMistake.test.tsx`, new `hooks/__tests__/useReciteMode.tajweed.test.tsx`.

**Interfaces:**
- Consumes: `TajweedChange`, `TajweedReason`, `handle.finish?` (Task 3); `Marks`, `MarkKind`.
- Produces, in `tajweedNotes.ts`:

```ts
/** `sura:aya:wordIndex` → reason. The same keys as Marks. */
export type TajweedNotes = ReadonlyMap<string, TajweedReason>;
export type SlipKind = MarkKind | TajweedReason;
/** Reasons people see. Take one out if the device test shows it is unreliable. */
export const SHOWN_REASONS: ReadonlySet<TajweedReason>; // all four
/** The same map when nothing changed. */
export function applyChanges(notes: TajweedNotes, changes: TajweedChange[]): TajweedNotes;
/** Shown reasons only, none on a marked word; with `tajweedOn` false only "vowel". */
export function visibleNotes(notes: TajweedNotes, marks: Marks, tajweedOn: boolean): TajweedNotes;
/** Keys `sura:aya:position` for MushafPage, for the words of `verses`. */
export function notePositionKeys(notes: TajweedNotes, verses: Verse[]): { mistakes: Set<string>; tajweed: Set<string> };
```

- Produces: `ReciteDriverDeps.noteTajweed(changes: TajweedChange[]): void`; `ReciteDriver.finish(): Promise<void>`.
- Produces: `ReciteMistake.kind: SlipKind`; `useLatestMistake().observeNotes(notes: TajweedNotes)`.
- Produces: `useReciteMode(onAdvancePage, onNavigateToPage, options?: { tajweedNotes?: boolean })` (default true); its result gains `marks: Marks`, `notes: TajweedNotes` (visible ones), `reviewReady: boolean`, `dismissReview: () => void`; `stopRecording: (opts?: { atOnce?: boolean }) => void`.

`notePositionKeys`: word `i` of an ayah is the `i`-th word with `charType === "end"` (the app's inverted model: that is a recitable word). "vowel" goes to `mistakes`, the others to `tajweed`. Words not in `verses` are skipped.

- [ ] **Step 1: Write the failing tests for `tajweedNotes.ts`**

```ts
const change = (word: number, reason: TajweedReason | null) => ({ surah: 2, ayah: 3, word, reason });

it("adds, replaces and clears notes", () => {
  const one = applyChanges(new Map(), [change(1, "madd"), change(2, null)]);
  expect([...one]).toEqual([["2:3:1", "madd"]]);
  expect([...applyChanges(one, [change(1, "vowel")])]).toEqual([["2:3:1", "vowel"]]);
  expect(applyChanges(one, [change(1, null)]).size).toBe(0);
  expect(applyChanges(one, [change(2, null)])).toBe(one);
});
it("a marked word hides its note", () => {
  const notes = applyChanges(new Map(), [change(1, "ghunnah"), change(2, "madd")]);
  const marks: Marks = new Map([["2:3:1", { kind: "missed", position: 2 }]]);
  expect([...visibleNotes(notes, marks, true).keys()]).toEqual(["2:3:2"]);
});
it("keeps only wrong harakat when tajweed notes are off", () => {
  const notes = applyChanges(new Map(), [change(1, "vowel"), change(2, "madd")]);
  expect([...visibleNotes(notes, new Map(), false).values()]).toEqual(["vowel"]);
});
```

  Also `gives page keys by word position, apart for harakat and tajweed`, with a verse whose words have positions 1, 2, 3.
- [ ] **Step 2: Write the failing tests for `useLatestMistake`:** `names a new note at once`; `withdraws a note that is cleared`; `clearing marks does not withdraw a note, nor the other way round`; `a word mistake of the same moment wins once it has settled`.
- [ ] **Step 3: Write the failing tests for the hook**, on the pattern of `useReciteMode.pause.test.tsx`. The mock stream has a `finish` whose promise the test resolves.
  - `keeps a note without moving the reveal`: a final with `tajweed` and text matching nothing → `notes` has it, `recitePartialTarget` is unchanged.
  - `stopping waits for the last phrase`: `stopRecording()` → status `"armed"`, `reviewReady` false; a `tajweed` event arrives and `finish` resolves → the note is there, `reviewReady` true.
  - `drops late notes of an earlier recording`: stop, start again, then the first stream sends `tajweed` → `notes` is empty.
  - `leaving while finishing shows no review`: stop, `disarm()`, resolve → `reviewReady` false, `notes` empty, the stream was stopped.
  - `pausing to hear an ayah keeps the notes of its phrase`: `pauseListening()` calls `finish`; a `tajweed` event arriving then is kept.
  - `uses stop for an engine without finish`: `reviewReady` turns true.
  - `stopping at once does not wait`: `stopRecording({ atOnce: true })` calls `stop`, not `finish`.
  - `notes are cleared by a new recording`.
- [ ] **Step 4: Run; expect FAIL:** `CI=true npx react-scripts test --watchAll=false src/app/core/hooks`
- [ ] **Step 5: Implement `tajweedNotes.ts` and `observeNotes`.** `observe` may withdraw only a mark kind and `observeNotes` only a reason. Of several new notes, name the first, as marks do.
- [ ] **Step 6: Implement the driver.** `tajweed` is handled first, before the recording and stream-number checks, and only if the event belongs to the current recording: count recordings in `start()` and `stop()`, not in `pause`, `resume` or `finish()`. `pause()` uses `finish` when the handle has it. `finish()` keeps the finishing handle so that `stop()` can still stop it; `openStream` lets go of it.
- [ ] **Step 7: Implement the hook.** `stopRecording` calls the driver's `finish()` unless `atOnce`, then sets `reviewReady` if no recording, disarm or unmount came in between. `startRecording` and `disarm` clear the notes, marks and `reviewReady`. `visibleNotes` feeds `observeNotes`, while recording only.
- [ ] **Step 8: Run; expect PASS**, with the pause, glow and silence tests unchanged. Then run `src/app/features/quiz/hooks` and `src/app/features/viewer`: PASS.
- [ ] **Step 9: Commit:** `feat(recite): keep tajweed notes for the session and the last phrase`

---

### Task 5: Setting, marks on the page

**Files:** Modify `settings-store.ts`, `Settings.tsx` (Quran section, under the tajweed colours), `strings.ts`, `MushafPage.tsx`, `MushafPage.css:226-239`, `PageViewer.tsx`. Test `settings/__tests__/settings-store.test.ts`, new `settings/__tests__/Settings.tajweedNotes.test.tsx`, new `mushaf-page/__tests__/MushafPage.tajweed.test.tsx`.

**Interfaces — Produces:** `AppSettings.tajweedNotes: boolean`, default `true`; `MushafPage` prop `tajweedNotes?: Set<string>` (`sura:aya:position`); class `mushaf-word-tajweed`; strings `settings.tajweedNotes`, `settings.tajweedNotesDesc`.

| Key | Arabic | English |
|---|---|---|
| `tajweedNotes` | ملاحظات التجويد | Tajweed notes |
| `tajweedNotesDesc` | تُظهر أخطاء المد والغنة والقلقلة أثناء التسميع | Shows madd, ghunnah and qalqalah slips while you recite |

- [ ] **Step 1: Write the failing tests**
  - Store: settings saved before this feature load with `tajweedNotes === true`.
  - Settings: the switch shows, and turning it off saves `tajweedNotes: false`.
  - `MushafPage` (pattern: `MushafPage.glow.test.tsx`): a noted word has `mushaf-word-tajweed`; a hidden one does not; a word in both sets has only `mushaf-word-mistake`.
- [ ] **Step 2: Run; expect FAIL:** `CI=true npx react-scripts test --watchAll=false src/app/features/settings src/app/shared/components/mushaf-page`
- [ ] **Step 3: Implement.** The CSS copies the mistake rule, with `solid` and the two orange values. If `MushafPage` is memoised with its own comparison, add the prop to it.
- [ ] **Step 4: Wire `PageViewer`.** Add `tajweedNotes` to `ReadSettings` and `readSettings`; move the `settings` state above the `useReciteMode` call and pass the option. Memoise `notePositionKeys(recite.notes, verses)`; pass its `mistakes` joined with `recite.reciteMistakes`, and its `tajweed`, both only when `recite.status !== "idle"`. The Search button calls `stopRecording({ atOnce: true })`.
- [ ] **Step 5: Run; expect PASS**, and `npx tsc --noEmit` is clean.
- [ ] **Step 6: Commit:** `feat(recite): tajweed notes on the page, with a setting`

---

### Task 6: The bottom bar names notes

**Files:** Create `src/app/features/viewer/slipLabel.ts`. Modify `ReciteMistakeBar.tsx/.css`, `strings.ts`. Test new `viewer/__tests__/ReciteMistakeBar.test.tsx`.

**Interfaces — Produces:** `slipLabel(kind: SlipKind, t: <the strings type useLang gives>): string`; `isTajweedNote(kind: SlipKind): boolean` (madd, ghunnah, qalqalah), in `slipLabel.ts`. Strings under `mushaf`:

| Key | Arabic | English |
|---|---|---|
| `slipVowel` | حركة خاطئة | Wrong harakah |
| `slipMadd` | المد قصير | Madd too short |
| `slipGhunnah` | لم تُسمع الغنة | Ghunnah not heard |
| `slipQalqalah` | لم تُسمع القلقلة | Qalqalah not heard |

- [ ] **Step 1: Write the failing tests:** each of the six kinds shows its text in both languages; in Arabic, ghunnah in ayah 5 reads "لم تُسمع الغنة في الآية ٥"; a tajweed note's label has the orange class and "wrong" does not.
- [ ] **Step 2: Run; expect FAIL:** `CI=true npx react-scripts test --watchAll=false src/app/features/viewer`
- [ ] **Step 3: Implement**, with an exhaustive map over `SlipKind`, so a new kind fails to compile without a label.
- [ ] **Step 4: Run; expect PASS. Commit:** `feat(recite): the bar names harakat and tajweed slips`

---

### Task 7: The review

**Files:** Create `src/app/core/hooks/recite/shared/reciteReview.ts`, `viewer/ReciteReviewBar.tsx/.css`, `viewer/ReciteReviewSheet.tsx/.css`. Modify `PageViewer.tsx`, `strings.ts`. Test `shared/__tests__/reciteReview.test.ts`, `viewer/__tests__/ReciteReview.test.tsx`.

**Interfaces:**
- Consumes: `recite.marks`, `recite.notes`, `recite.reviewReady`, `recite.dismissReview`, `slipLabel`, `isTajweedNote`, `corpusWordsFor("tasmee", ref, words)`, `getCorpusAyahWords(sura, aya)`, `estimatePageForVerse(sura, aya)`.
- Produces:

```ts
export interface ReviewItem { key: string; sura: number; aya: number; wordIndex: number; kind: SlipKind }
/** Every slip of the session in mushaf order, one per word. */
export function buildReview(marks: Marks, notes: TajweedNotes): ReviewItem[];
/** The word as the bundled text writes it; "" when it cannot be read. */
export function reviewWord(item: ReviewItem): Promise<string>;
```

- `ReciteReviewBar` props: `{ count: number; onOpen(): void; onClose(): void }`.
- `ReciteReviewSheet` props: `{ open: boolean; items: ReviewItem[]; hearing: string | null; loading: boolean; onHear(sura: number, aya: number): void; onStopHearing(): void; onGo(item: ReviewItem): void; onClose(): void }`; `hearing` is the `sura:aya` now playing.

| Key (`mushaf`) | Arabic | English |
|---|---|---|
| `reviewCount(n)` | 1 ملاحظة واحدة · 2 ملاحظتان · 3–10 "٣ ملاحظات" · 11+ "١١ ملاحظة" | "1 note", "3 notes" |
| `reviewOpen` | مراجعة | Review |
| `reviewTitle` | مراجعة التسميع | Recitation review |
| `reviewLimits` | لا يفحص التطبيق كل أحكام التجويد، وقد تفوته بعض الأخطاء. | The app doesn't check every tajweed rule and may miss some slips. |

- [ ] **Step 1: Write the failing tests for `reciteReview.ts`**
  - `sorts by surah, ayah and word as numbers`: keys `2:10:1`, `2:9:3`, `2:9:11` → order `2:9:3`, `2:9:11`, `2:10:1`.
  - `lists a word once, as its mark`: the same key in marks and notes gives one item with the mark's kind.
  - `names a word after a joined pair`: 2:181 with 14 words in the bundled text (`getCorpusAyahWords` mocked), `wordIndex` 5 → the text's word at index 6; `wordIndex` 2 → its words 2 and 3 joined with a space.
- [ ] **Step 2: Write the failing component tests**
  - The bar shows "٣ ملاحظات" / "3 notes"; the Arabic forms for 1, 2, 3 and 11.
  - The sheet groups rows by ayah under one heading each, shows word and label, and always ends with `reviewLimits`.
  - Tapping a row calls `onGo` with its item; the hear button calls `onHear` and not `onGo`.
- [ ] **Step 3: Run; expect FAIL:** `CI=true npx react-scripts test --watchAll=false src/app/features/viewer src/app/core/hooks/recite`
- [ ] **Step 4: Implement the list, bar and sheet.** The bar sits in `ReciteMistakeBar`'s slot. For the sheet's frame, back button and theming follow `VerseActionSheet`.
- [ ] **Step 5: Wire `PageViewer`.**
  - Show the bar when status is `"armed"`, `reviewReady` is true and there is at least one item. With none, show nothing.
  - The sheet opens only from the bar. Closing the sheet leaves the bar; closing the bar calls `dismissReview`.
  - `onGo`: close the sheet, `setCurrentPage(estimatePageForVerse(...))` if it differs, then flash the ayah for 3,000 ms, as the existing jump does (share that code).
  - Hearing: pass `recording: isRecording || reviewOpen` to `useHearAyah`, so closing the sheet silences it. `resumeWithChime` does nothing unless `recite.status === "recording"`.
- [ ] **Step 6: Test the hearing rule:** `hearing from the review leaves the mic off`. Move the chime rule into a small exported function if `PageViewer` cannot be mounted in a test; assert that with status `"armed"` neither `beep` nor `resumeListening` is called.
- [ ] **Step 7: Run; expect PASS**; `npx tsc --noEmit` is clean.
- [ ] **Step 8: Check it by eye** in the browser pane at phone size, in both languages and themes, with slips fed through a temporary stub that is not committed: marks, bar, review bar, sheet. No scrollbar, nothing under the bottom bar.
- [ ] **Step 9: Commit:** `feat(recite): review of the slips after stopping`

---

### Task 8: Whole check and hand-over

**Files:** Modify `TODO.md`, `APPLE-TODO.md` §5.

- [ ] **Step 1: Run the whole JS suite; expect PASS:** `CI=true npx react-scripts test --watchAll=false`
- [ ] **Step 2: Add the device checklist to `TODO.md`** (one line in `APPLE-TODO.md` pointing at it):
  1. In at least three different ayahs each, on purpose: a wrong harakah; a long madd read short; a ghunnah left out; an ikhfa read as a plain noon; a qalqalah left out at a stop. Write down how many were caught.
  2. Read a full page carefully, twice. Count false notes of each kind. **More than one false note of a kind on a page, or a kind never caught: take it out of `SHOWN_REASONS`.**
  3. Stop in the middle of a phrase with a slip in it: it is in the review.
  4. Go back to the start of an ayah and read it properly: its note goes.
  5. Hear an ayah from the bar, and from the review: the mic behaves.
  6. Turn the setting off: orange goes, wrong harakat stay red.
  7. A quiz with a wrong harakah: still accepted, as before.
- [ ] **Step 3: Note in `TODO.md`** that What's new (`whatsnew` in onboarding) and `RELEASE-NOTES.md` must mention tajweed notes in the build that ships them.
- [ ] **Step 4: Commit:** `docs(todo): device checks for tajweed notes`
- [ ] **Step 5: Ask the owner** to approve pushing and opening a PR (the iOS compile run must pass), and to make a debug build for the checklist. Merge after they report the result.
