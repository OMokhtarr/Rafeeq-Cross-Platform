# Recite Recordings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Recite Mode records the session, counts word mistakes and tajweed slips apart, shows pill bars while reciting, and lets the reciter replay, save and revisit a session.

**Architecture:** The native plugins put Tasmee's own `TasmeeRecording` on the engine and stamp each event with its time in the recording. Pure TypeScript turns those times into one span per ayah. When a recording ends, `useReciteMode` hands the viewer a finished session, which one review component shows as a list or on the mushaf, for unsaved and saved sessions alike. Sound and details are stored natively, outside phone backups.

**Tech Stack:** Kotlin (MediaCodec, MediaMuxer), Swift (AVAudioFile), Tasmee SDK 0.8.1, Capacitor 8, Ionic 8, React 18 + TypeScript, Jest 27.

**Spec:** `docs/superpowers/specs/2026-12-29-recite-recordings-design.md`, with the screens in `2026-12-29-recite-recordings-screens.html` beside it (numbers below, such as "screen 5", refer to it).

## Global Constraints

- Work in the main directory on `feat/recite-recordings`. No worktrees. Run `git status` first; check the branch in the same command as each commit.
- The normal top bar and bottom nav keep their look. One swap: in Recite Mode the saved recitations button replaces the bookmark.
- The Quran text never moves or changes size when reciting starts, stops, or on a tap. Do not change the padding of `.mushaf-content` or `.mushaf-page`.
- Nothing opens on top of the ayahs in the mushaf view.
- Page number: right on odd pages, left on even pages, by physical sides, in both languages.
- Mistake = `missed` or `wrong`. Tajweed = `vowel`, `madd`, `ghunnah`, `qalqalah`. Never a tick, a score, or "no mistakes".
- Colours: mistake `#d32f2f` / `#ff6b6b` night; tajweed `#b45309` / `#ffb74d` night. Green only as a fill, gold for text and borders.
- Recordings never leave the phone: not in sync, the backup file, Android backup or iCloud. Quizzes and voice search never record.
- Recording trouble never stops a recitation.
- At most 10 saved sessions.
- UI work: use the frontend-design skill. Page width `var(--max-width-mobile, 600px)`; bottom padding clears the nav; no visible scrollbars; `toHindiNumbers` in Arabic; both languages and themes; touch targets `var(--touch-target)`.
- No ESLint disable comments. Jest has `resetMocks`: set mock behaviour in `beforeEach`.
- JS tests: `CI=true npx react-scripts test --watchAll=false <path>`. Types: `npx tsc --noEmit`.
- Kotlin and Swift are twins: same rules, names and test cases.
- Do not run Gradle without asking the owner. Check Kotlin with Android Studio's bundled compiler, as in `2026-12-27-tasmee-0.8.1-upgrade.md`. Swift compiles only on GitHub (`ios-compile.yml`). Pushing needs the owner's OK.
- Recording (Tasks 4 to 11) must not reach users before the legal pages of Task 12 are live.

## Review Focus

1. The mic is tapped and nothing is recited: no review opens and the recording is deleted (Task 7, `a session with no ayah found leaves nothing`).
2. A new recording starts while the last one is still being prepared: the old sound never shows up in the new session (Task 7, `a late recording is dropped`).
3. Saving an eleventh session fails, for example on a full disk: the oldest one is still there (Task 7, `keeps the oldest when saving fails`).
4. "Hear me" and "Hear the reciter" tapped quickly one after the other: only the last one sounds (Task 9, `only one sound plays`).
5. A slip in 2:181, 8:6, 13:37 or 37:130, where page and text count words differently: tapping it names and outlines the right word (Task 11, `outlines the word the slip is on`).

## File Structure

New web files are in `src/app/features/viewer/recite/` unless a path is given.

| File | Role |
|---|---|
| `src/app/core/hooks/recite/shared/slipCounts.ts` | Pure: how many of each kind |
| `src/app/core/hooks/recite/shared/useSettledMarks.ts` | Marks that have stood 600 ms |
| `src/app/core/hooks/recite/shared/ayahTimeline.ts` | Pure: event times → one span per ayah |
| `src/app/core/services/audio/recitations.service.ts` | Finish, save, list, delete, load sound |
| `ReciteCountersPill.tsx/.css` | Bottom pill while reciting (replaces `ReciteMistakeBar`) |
| `reviewSession.ts` | Pure: one shape for an unsaved or saved session |
| `useRecitationPlayer.ts` | Plays the recording, whole or one range |
| `ReciteReview.tsx/.css` | The review list, player and save question (replaces `ReciteReviewBar` and `ReciteReviewSheet`) |
| `ReviewMushafPills.tsx` | Top pill, player pill and slip pill on the mushaf |
| `../pages/SavedRecitations.tsx/.css` | The saved list |
| `RecitationStore.kt/.swift` | Files on disk: save, list, delete, clean up |
| `RecitationSound.kt/.swift` | PCM → AAC, or WAV if that fails |
| `SessionRecorder.kt/.swift` | The recording of the current session |

Kotlin goes in `android/app/src/main/java/com/rafeeq/quranquiz/recite/`, Swift in `ios/App/RafeeqCore/Sources/RafeeqRecite/`.

---

### Task 1: A wrong harakah counts as tajweed

**Files:** Modify `src/app/core/hooks/recite/shared/tajweedNotes.ts`, `src/app/features/viewer/slipLabel.ts`, `PageViewer.tsx:844-853`, `strings.ts`. Test `tajweedNotes.test.ts`, `useReciteMode.tajweed.test.tsx`, `ReciteMistakeBar.test.tsx`, `ReciteReview.test.tsx`.

**Interfaces — Produces:**
- `isTajweed(kind: SlipKind): boolean` in `tajweedNotes.ts`, true for all four reasons. `slipLabel.ts` uses it; `isTajweedNote` goes.
- `visibleNotes(notes, marks, tajweedOn)`: empty when `tajweedOn` is false.
- `notePositionKeys(notes, verses): Set<string>`: every note is tajweed now, so one set.

- [ ] **Step 1: Change the tests to the new rule**

```ts
expect([...visibleNotes(notes, new Map(), false)]).toEqual([]);
expect((["vowel", "madd", "ghunnah", "qalqalah"] as const).every(isTajweed)).toBe(true);
expect((["missed", "wrong"] as const).some(isTajweed)).toBe(false);
```

  In `ReciteMistakeBar.test.tsx` the `["vowel", false]` row becomes `["vowel", true]`. In `useReciteMode.tajweed.test.tsx`, "shows only wrong harakat with tajweed notes off" becomes "shows no notes with tajweed notes off" and expects `[]`.
- [ ] **Step 2: Run those four files; expect FAIL.**
- [ ] **Step 3: Implement.** In `PageViewer`, `mistakes` is `recite.reciteMistakes` alone and `tajweedNotes` is the note set. Remove `mistakeWords`.
- [ ] **Step 4: Texts.** `tajweedNotesDesc`: "تُظهر أخطاء الحركات والمد والغنة والقلقلة أثناء التسميع" / "Shows harakah, madd, ghunnah and qalqalah slips while you recite".
- [ ] **Step 5: Run the tests and `tsc`; expect PASS. Commit:** `feat(recite): a wrong harakah counts as tajweed`

---

### Task 2: The two counts

**Files:** Create `slipCounts.ts`, `useSettledMarks.ts` and their tests in `shared/__tests__/`. Modify `useReciteMode.ts`.

**Interfaces — Produces:**
- `countSlips(marks: Marks, notes: TajweedNotes): SlipCounts`, with `interface SlipCounts { mistakes: number; tajweed: number }`. Same rule as `buildReview`: a word in both counts as a mistake only.
- `useSettledMarks(marks: Marks): Marks`: adds a mark once it has stood `MISTAKE_SETTLE_MS`, drops it at once.
- `UseReciteModeResult.counts: SlipCounts`, from settled marks and visible notes.

- [ ] **Step 1: Write the failing tests**

```ts
it("counts each word once", () => {
  const marks: Marks = new Map([["2:3:1", { kind: "missed" }], ["2:3:2", { kind: "wrong" }]] as never);
  const notes: TajweedNotes = new Map([["2:3:2", "madd"], ["2:3:4", "vowel"]]);
  expect(countSlips(marks, notes)).toEqual({ mistakes: 2, tajweed: 1 });
});
it("a mark that clears within 600 ms is never counted", …); // 0 at 599 ms, cleared, still 0 at 1200 ms
it("a corrected word lowers the count at once", …);          // 1 after 600 ms, then 0 without waiting
```

  Drive the hook tests with fake timers, as `useLatestMistake.test.tsx` does.
- [ ] **Step 2: Run; expect FAIL. Step 3: Implement. Step 4: Run; expect PASS.**
- [ ] **Step 5: Commit:** `feat(recite): count mistakes and tajweed slips apart`

---

### Task 3: Pill bars while reciting

Screens 2 to 6.

**Files:** Create `ReciteCountersPill.tsx/.css` and its test. Modify `PageViewer.tsx`, `PageViewer.css`, `strings.ts`. Delete `ReciteMistakeBar.tsx/.css` and its test, moving the cases that still apply.

**Interfaces:**
- Consumes: `recite.counts`, `recite.latestMistake`, `recite.identifying`, `useHearAyah`.
- Produces:
```ts
interface ReciteCountersPillProps {
  counts: SlipCounts;
  latest: ReciteMistake | null;
  identifying: boolean;
  page: number;            // odd: free space on the right; even: on the left
  hearing: boolean; loading: boolean;
  onHear: () => void; onStop: () => void;
}
```
- CSS classes `rec-pill`, `rec-pill--top`, `rec-pill--bottom`, `rec-pill--odd`, `rec-pill--even`, reused by Tasks 9 and 11.
- `SlipIcon({ kind: "mistake" | "tajweed" })`, exported from the pill file: a crossed circle, and a madd wave over a curve, as drawn in the screens.

Texts:

| Key | Arabic | English |
|---|---|---|
| `reciteBegin` | ابدأ التلاوة | Start reciting |
| `noSlipsYet` | لا أخطاء حتى الآن | No slips noticed so far |
| `mistakesCount(n)` | خطأ واحد / خطآن / ٣ أخطاء / ١١ خطأً | 1 mistake / 2 mistakes |
| `tajweedCount(n)` | ملاحظة تجويد / ملاحظتا تجويد / ٣ ملاحظات تجويد / ١١ ملاحظة تجويد | 1 tajweed note / 2 tajweed notes |

- [ ] **Step 1: Write the failing tests**
  - Arabic, `{mistakes: 2, tajweed: 1}`: shows "٢" and "١", with the labels "خطآن" and "ملاحظة تجويد".
  - Identifying: "ابدأ التلاوة" and no button. Placed with no slip: "لا أخطاء حتى الآن" and no button.
  - With a latest slip: its label, "في الآية ٢٤", and a button that calls `onHear`, or `onStop` while hearing.
  - Page 53 has `rec-pill--odd`, page 54 `rec-pill--even`, in both languages.
- [ ] **Step 2: Run; expect FAIL. Step 3: Implement the pill.** The spoken `role="status"` part is the latest slip only, so the counters do not interrupt a screen reader.
- [ ] **Step 4: The bars.** While `isRecording`, `.mushaf-container` has the class `reciting`:
  - `.top-toolbar` becomes the top pill: 44px high, side margins 11px, 30px from the container's top; `.page-edge-top` gets a top padding of 4px and is no longer covered. Both end above 80px.
  - `BottomNavBar` is hidden with CSS (`visibility: hidden` after the fade), so nothing remounts. `ReciteCountersPill` sits in the same band above the safe area, with 56px free on the page number's side.
  - `.immersive` hides only the top pill.
  - Fade 0.2s; none with `prefers-reduced-motion`.
  - Landscape (the existing `max-height: 560px` query): the bottom pill uses the full width.
- [ ] **Step 5: Look at it** with the run skill in a browser, both themes and languages, at 360×640, 393×851 and 851×393. The web build can recite with Soniox only; if that is not available, set `isRecording` by hand and undo it. Measure the first `.mushaf-line`'s `top` and font size before, during and after reciting, and after a tap: all equal. At 360px wide the free space is smaller: if the pill covers the first line where today's bar does not, keep the 80px on those phones while in Recite Mode.
- [ ] **Step 6: Run the viewer tests and `tsc`; expect PASS. Commit:** `feat(recite): pill bars with two counters, page number in view`

---

### Task 4: The time of each ayah

**Files:** Create `ayahTimeline.ts` and its test. Modify `stt/types.ts`, `ondevice.plugin.ts`, `ondevice.adapter.ts`, `deepgramDriver.ts`, `reciteCore.ts`, `useReciteMode.ts`. Test `ondevice.adapter` and `useReciteMode` tests.

**Interfaces — Produces:**
- `OpenStreamOptions.record?: "new" | "continue"`; the adapter passes it to `RafeeqRecite.start` for Tasmee only.
- `NativeReciteEvent.at?: number` and `SttStreamEvent.at?: number`, milliseconds into the recording.
- `ReciteDriverDeps.notePlaces: (places: SttPlace[], at: number, isFinal: boolean) => void`, called for every event of the current stream that has both, before anything else.
- The driver's `start` opens with `record: "new"`, `resume` with `record: "continue"`.
- In `ayahTimeline.ts`:
```ts
export interface AyahSpan { sura: number; aya: number; startMs: number; endMs: number }
export interface AyahTimeline {
  add(places: SttPlace[], at: number, isFinal: boolean): void;
  /** Mushaf order. The ayah recited last ends at `durationMs`. */
  spans(durationMs: number): AyahSpan[];
}
export function createAyahTimeline(): AyahTimeline;
export const LEAD_MS = 500;
export const TAIL_MS = 1000;
/** Null for an ayah that was not recited. */
export function playRange(spans: AyahSpan[], sura: number, aya: number, durationMs: number): { from: number; to: number } | null;
```

Rules for `add`: a window re-sends its words until a final, so keep the words seen since the last final and look only at new ones. Keep `previous`, the time of the last new word (0 at first).
  - A word of another ayah than the last one, or word 0 of the same ayah again after a final: that ayah's span is replaced by one that starts at `previous`.
  - Any other word of the same ayah: the span's `endMs` becomes `at`.

- [ ] **Step 1: Write the failing tests**

```ts
const p = (ayah: number, word: number) => ({ surah: 3, ayah, word, ok: true });
it("starts an ayah where the one before ended", () => {
  const t = createAyahTimeline();
  t.add([p(23, 0), p(23, 1)], 2000, false);
  t.add([p(23, 0), p(23, 1), p(23, 2)], 3000, true);
  t.add([p(24, 0)], 5000, false);
  expect(t.spans(9000)).toEqual([
    { sura: 3, aya: 23, startMs: 0, endMs: 3000 },
    { sura: 3, aya: 24, startMs: 3000, endMs: 9000 },
  ]);
});
it("a word an interim drops and sends again changes nothing", …); // word 0 again before the final keeps startMs
it("an ayah read again keeps its newest reading", …);              // 23, 24, then 23 at 12000 → startMs is 24's last time
it("a jump leaves the skipped ayah without a span", …);            // 23 then 25: playRange(…, 24, …) is null
it("adds the margins inside the recording", …);                    // 0–3000 of 3500 → { from: 0, to: 3500 }
```

  Adapter: `record: "new"` reaches `start` for Tasmee and not for Tilawa; `at` reaches the event. `useReciteMode.pause.test.tsx`: the first stream opens with `"new"`, the one after `resumeListening` with `"continue"`. `useVoiceSearch` and `useQuizRecite` tests: `record` is undefined.
- [ ] **Step 2: Run; expect FAIL. Step 3: Implement.** `useReciteMode` keeps one timeline in a ref, new on `startRecording`.
- [ ] **Step 4: Run; expect PASS. Commit:** `feat(recite): know when each ayah was recited`

---

### Task 5: Recording on Android

**Files:** Create `RecitationStore.kt`, `RecitationSound.kt`, `SessionRecorder.kt`, test `RecitationStoreTest.kt`. Modify `ReciteBackend.kt`, `TasmeeBackend.kt`, `RafeeqRecitePlugin.kt`, `ondevice.plugin.ts`.

**Interfaces — Produces** (`ondevice.plugin.ts`, the same on iPhone):
```ts
start(args: NativeEngineArgs & { hint?: …; record?: "new" | "continue" }): Promise<void>;
/** Closes the recording and makes its sound file. Null when nothing was recorded. */
finishRecording(): Promise<{ recording: { id: string; durationMs: number } | null }>;
/** Keeps the unsaved recording `id`, with its details. */
saveRecording(args: { id: string; details: string }): Promise<void>;   // details: JSON
listRecordings(): Promise<{ details: string[] }>;
deleteRecording(args: { id: string }): Promise<void>;
/** Deletes whatever was not saved. */
discardRecording(): Promise<void>;
/** The sound file of an unsaved or saved recording; rejects when it is gone. */
recordingPath(args: { id: string }): Promise<{ path: string }>;
```
- Kotlin: `ReciteBackend.start(hint: Hint?, sink: ReciteSink, recording: TasmeeRecording? = null)`; other engines ignore it.
- `class RecitationStore(unsaved: File, saved: File)`: `fun save(id: String, details: String)`, `fun list(): List<String>`, `fun delete(id: String)`, `fun sound(id: String): File?`, `fun clearUnsaved()`.
- `object RecitationSound { fun make(pcm: File, folder: File, id: String): File }`: `<id>.m4a`, or `<id>.wav` when encoding throws.
- `class SessionRecorder`: `fun begin(): TasmeeRecording?`, `fun current(): TasmeeRecording?`, `fun eventMs(): Long?`, `fun finish(done: (id: String?, durationMs: Long) -> Unit)`, `fun discard()`.

Details that matter:
- Folders: `cacheDir/recitations` and `noBackupFilesDir/recitations`. `id` is a UUID; reject any id that is not one, since it becomes a file name.
- `save` writes `<id>.json`, then moves the sound, copying when a rename fails. If anything fails, it removes both from the saved folder, leaves the unsaved sound, and throws.
- `list` leaves out and deletes a sound without details, and details without a sound.
- `engine.recording` is set before `engine.start()`. The retry after a busy microphone uses the same engine, so nothing to do there.
- `at` is added in the plugin's `sinkFor(id).words`, from `eventSample * 1000 / TasmeeRecording.RATE`. The sink runs inside the engine's callback, which is where the SDK allows reading it.
- `begin()` first discards the last unsaved recording. If the file cannot be made, it returns null and the run goes on.
- `make` runs on a background thread and streams: a 20-minute file never sits in memory. AAC-LC, mono, 16 kHz, 32 kbps. Delete the PCM after.
- `clearUnsaved()` runs when the plugin loads.

- [ ] **Step 1: Write the failing store tests** with a `TemporaryFolder`: save then list gives the details back and the sound is in the saved folder; delete leaves both folders empty; a saved folder that is not writable throws and leaves the unsaved sound; an orphan of either kind is not listed and is removed; `clearUnsaved` leaves saved ones; `"../x"` as an id throws.
- [ ] **Step 2: Run; expect FAIL. Step 3: Implement the three classes, the backend and the plugin**, with the header comment of `RafeeqRecitePlugin.kt` updated.
- [ ] **Step 4: Run the Kotlin tests; expect PASS. Type-check the Android files.**
- [ ] **Step 5: Commit:** `feat(recite): record the session on Android`

---

### Task 6: Recording on iPhone

**Files:** Create `RecitationStore.swift`, `RecitationSound.swift`, `SessionRecorder.swift`, tests `RecitationStoreTests.swift`, `RecitationSoundTests.swift`. Modify `TasmeeReciter.swift`, `RafeeqRecitePlugin.swift` (add the new names to `pluginMethods`), `Info.plist`.

**Interfaces:** Consumes the contract of Task 5. Produces the Swift twins, `public`, with the same names; `TasmeeReciter.start` gains `recording: TasmeeRecording? = nil`.

Differences from Android:
- Folders: Caches and Application Support, `recitations` in each. Set `isExcludedFromBackup` on the saved folder.
- `make` reads the PCM in chunks into an `AVAudioPCMBuffer` and writes an `AVAudioFile` with `kAudioFormatMPEG4AAC`, 16 kHz, mono, 32 kbps.
- `reopenMicrophone` stops and starts the same engine, so the recording goes on.
- `NSMicrophoneUsageDescription`: "Rafeeq listens in Recite mode to follow your recitation and mark mistakes, and records it on your phone so you can hear it again." Change any localised copy too (`grep -r NSMicrophoneUsageDescription ios`).

- [ ] **Step 1: Write the store tests** (the cases of Task 5) and the sound test: 3 seconds of a 440 Hz tone gives an `.m4a` that opens with `AVAudioFile`, is 3 s long within 0.2 s, and is smaller than the PCM.
- [ ] **Step 2: Extend `testFollowsARealRecitation`:** with a recording set, the file's length matches the clip within 0.5 s, and every event's time is not below the one before.
- [ ] **Step 3: Implement. Step 4: Commit:** `feat(recite): record the session on iPhone`
- [ ] **Step 5: Ask the owner before pushing, then check the `ios-compile.yml` run is green.** It is the first proof that Tasks 5 and 6 work with the real engine.

---

### Task 7: A finished session

**Files:** Create `recitations.service.ts`, `reviewSession.ts` and tests. Modify `useReciteMode.ts`. Test `useReciteMode.recording.test.tsx` (new).

**Interfaces — Produces:**
```ts
// recitations.service.ts
export const MAX_SAVED = 10;
export interface SavedRecitation { … }                        // exactly as in the spec
export function recordingSupported(): boolean;                 // activeReciteEngine() === "tasmee"
export function finishRecording(): Promise<{ id: string; durationMs: number } | null>;
export function discardRecording(): Promise<void>;
/** Newest first; entries of an unknown version or that cannot be read are left out. */
export function listRecitations(): Promise<SavedRecitation[]>;
/** Saves, and only then deletes `replaceId`. */
export function saveRecitation(details: SavedRecitation, replaceId?: string): Promise<void>;
export function deleteRecitation(id: string): Promise<void>;
/** An object URL to play; the caller revokes it. */
export function loadSound(id: string): Promise<string>;        // recordingPath → convertFileSrc → fetch → blob

// useReciteMode.ts
export interface FinishedRecitation {
  slipsOnly: boolean;                                          // the web: no sound, no saving
  sound: "preparing" | { id: string; durationMs: number } | null;
  spans: AyahSpan[];
  /** Something else took over, such as Search: do not open the review. */
  quiet: boolean;
}
UseReciteModeResult.finished: FinishedRecitation | null;       // replaces reviewReady
UseReciteModeResult.dismissFinished: () => void;               // replaces dismissReview; discards the sound

// reviewSession.ts
export interface ReviewSession {
  id: string | null; saved: boolean; recordedAt: string; durationMs: number;
  sound: "preparing" | "ready" | "none";
  from: AyahRef; to: AyahRef; slips: ReviewItem[]; spans: AyahSpan[];
}
export function fromFinished(f: FinishedRecitation, items: ReviewItem[], recordedAt: string): ReviewSession | null;
export function fromSaved(s: SavedRecitation): ReviewSession;
export function toSaved(s: ReviewSession): SavedRecitation;
```
`from` and `to` are the first and last ayah in mushaf order among spans and slips. `fromFinished` is null when there are neither.

- [ ] **Step 1: Write the failing tests**
  - `useReciteMode`, with a mocked service: stopping gives `finished.sound === "preparing"` at once after the last phrase, then the file; `stopRecording({ atOnce: true })` gives `quiet: true`; `disarm` calls `discardRecording`.
  - `a session with no ayah found leaves nothing`: `finished` stays null and `discardRecording` was called.
  - `a late recording is dropped`: stop, start again, then resolve the first `finishRecording`: `finished` stays null.
  - `finishRecording` rejecting gives `sound: null`, and the review still opens.
  - Service: `keeps the oldest when saving fails` (native save rejects → `deleteRecording` not called); order is save, then delete; a broken entry is left out of the list.
  - `reviewSession`: a round trip through `toSaved` and `fromSaved` keeps slips, spans and range; a range across surahs is first to last.
- [ ] **Step 2: Run; expect FAIL. Step 3: Implement.** Use `sessionRef` for the late case, as `reviewReady` does today. Until Task 9, `PageViewer` shows the old review bar when `finished` is set, so the app keeps working.
- [ ] **Step 4: Run; expect PASS. Commit:** `feat(recite): a finished session with its sound`

---

### Task 8: Leaving the app pauses the session

**Only if the owner says yes to "Leaving the app" in the spec.** Without it, `RafeeqRecitePlugin.swift` keeps ending the session, and this task is only Step 4.

**Files:** Create `src/app/core/hooks/recite/shared/useAwayPause.ts` and its test. Modify `PageViewer.tsx`, `TasmeeReciter.swift`, `RafeeqRecitePlugin.swift`, `ondevice.plugin.ts`, `ondevice.adapter.ts`, `strings.ts`.

**Interfaces — Produces:**
- `useAwayPause({ recording, paused, pause, resume, stop })`, on `visibilitychange` as `useVoiceSearch` does. `AWAY_LIMIT_MS = 10 * 60_000`.
- Native error code `"left"` on iPhone for `didEnterBackground`; `"interrupted"` stays for calls. The adapter does not report `"left"`: the page pauses by itself, whichever comes first.

- [ ] **Step 1: Write the failing tests:** hidden pauses once; visible after 10 s resumes; visible after 11 minutes stops and does not resume; hidden while "Hear the ayah" plays does not resume the mic on return, since `useHearAyah` does that; not recording does nothing. Adapter: `"left"` calls no `onError`, `"interrupted"` does.
- [ ] **Step 2: Run; expect FAIL. Step 3: Implement.** `resume` is `resumeWithChime`. The microphone prompt also hides the page on some phones, so ignore `hidden` until the stream has opened.
- [ ] **Step 4: Without the owner's yes:** on `hidden` while recording, call `stopRecording()`, so Android ends like iPhone instead of recording up to 20 s of silence.
- [ ] **Step 5: Run; expect PASS. Commit:** `feat(recite): leaving the app pauses the session`

---

### Task 9: The review

Screen 7. Saving comes in Task 10.

**Files:** Create `useRecitationPlayer.ts`, `ReciteReview.tsx/.css` and tests. Modify `PageViewer.tsx`, `strings.ts`, `settings` storage for the first-time note. Delete `ReciteReviewBar.tsx`, `ReciteReviewSheet.tsx/.css`, moving their tests.

**Interfaces — Produces:**
```ts
export interface RecitationPlayer {
  playing: boolean; timeMs: number;
  /** The `sura:aya` being heard, from the spans. */
  ayah: string | null;
  play(range?: { from: number; to: number }): void;   // no range: from timeMs to the end
  seek(ms: number): void;
  stop(): void;
}
export function useRecitationPlayer(session: ReviewSession | null): RecitationPlayer;

interface ReciteReviewProps {
  session: ReviewSession;
  player: RecitationPlayer;
  hearing: string | null; loadingReciter: boolean;
  onHearReciter(sura: number, aya: number): void; onStopReciter(): void;
  onShowPage(item?: ReviewItem): void;               // the book icon, or a tapped word
  onBack(): void;
  footer?: React.ReactNode;                          // Task 10's save question
}
```

Texts: `hearMe` استمع لتلاوتي / Hear me; `hearReciter` استمع للقارئ / Hear the reciter; `noSlipsNoticed` لم يلاحظ التطبيق أخطاء / The app noticed no slips; `soundMissing` لم يُسجَّل الصوت / The sound was not recorded; `soundPreparing` جاري تجهيز الصوت… / Preparing the sound…; `notSaved` لم يُحفظ / Not saved; `recordingNote`, the note in the spec's Privacy part, with one button حسنًا / OK.

- [ ] **Step 1: Write the failing tests**
  - Player, with a fake `Audio`: a range starts at `from` and stops at `to`; `ayah` follows the spans; the object URL is revoked on unmount and when the session changes.
  - `only one sound plays`: starting the reciter stops the player, and the other way round, also when the reciter's ayah is still loading.
  - List: slips grouped by ayah in mushaf order with icon and label; "Hear me" missing for an ayah without a span; no slips shows `noSlipsNoticed` and still `reviewLimits`; `slipsOnly` shows neither player nor "Hear me"; the timeline has one tick per slip whose ayah has a span, in its colour.
  - Viewer: stopping opens the review; a `quiet` finish shows the "Not saved" pill instead, and tapping it opens the review; the system's Back closes the review, not the page (`registerOverlay`).
- [ ] **Step 2: Run; expect FAIL. Step 3: Implement.** The review covers the viewer inside `IonPage`, above the nav. Only ayah times are known, so a tick is placed inside its ayah's span by word index over the ayah's word count.
- [ ] **Step 4: The first-time note.** On the first mic tap where `recordingSupported()`, show `recordingNote` before the microphone opens; OK starts. Remember it in `localStorage` as `rafiq_recite_recording_note_v1`. Test: shown once, and the second tap records at once.
- [ ] **Step 5: Look at it** as in Task 3. **Run the viewer tests and `tsc`; expect PASS. Commit:** `feat(recite): hear yourself in the review`

---

### Task 10: Save, and the saved list

Screens 1, 7, 8 and 9.

**Files:** Create `SaveQuestion.tsx`, `../pages/SavedRecitations.tsx/.css` and tests. Modify `ReciteReview.tsx`, `PageViewer.tsx:1457-1485`, `PageViewer.css:751-765`, `src/App.tsx`, `strings.ts`.

**Interfaces — Consumes** Task 7's service and `ReviewSession`, Task 9's `footer`. **Produces** the route `/saved-recitations`, and `/viewer?recitation=<id>`, which opens that saved session in the viewer's review.

Texts: `saveQuestion` حفظ التسميع؟ / Save this recitation?; `save` حفظ / Save; `dontSave` لا / No; `saved` حُفظ / Saved; `savedRecitations` التسميعات المحفوظة / Saved recitations; `savedOf(n)` ٤ من ١٠ / 4 of 10; `fullTitle` لديك ١٠ تسميعات محفوظة / You have 10 saved recitations; `fullBody(name, date)` لحفظ هذا التسميع سيُحذف الأقدم: {name}، {date}. / To save this one, the oldest will be deleted: {name}, {date}.; `goBack` رجوع / Go back; `replaceOldest` حذف الأقدم والحفظ / Delete the oldest and save; `savedEmpty`, as in the spec; `saveFailed` تعذّر الحفظ. تأكد من وجود مساحة على الهاتف. / Couldn't save. Check that the phone has free space.; `deleteRecitation` حذف هذا التسميع؟ / Delete this recitation?

- [ ] **Step 1: Write the failing tests**
  - Save calls `saveRecitation(details)` and shows `saved` with a link to the list. A failure shows `saveFailed` and the question stays.
  - With 10 saved, Save names the oldest; "Go back" deletes nothing; the other button calls `saveRecitation(details, oldest.id)`.
  - No hides the question and the sound still plays; closing the review then calls `discardRecording`. Back without answering discards nothing, and the "Not saved" pill shows.
  - No question while the sound is preparing, when there is none, or for a saved session.
  - List: newest first, range, date, length, both counts; the bin asks, then deletes; the empty text; `/viewer?recitation=x` on tap.
  - A saved session whose sound is gone opens its list with `soundMissing`.
  - Toolbar: with Recite Mode on and `recordingSupported()`, the saved recitations button is there and the bookmark is not; after leaving Recite Mode, or without support, the other way round.
- [ ] **Step 2: Run; expect FAIL. Step 3: Implement.** The toolbar button is the bookmark's size and place, and is not hidden at 350px. The list page follows `Bookmarks.tsx` for its header, with `BottomNavBar active="quran"`. Closing a session that came from the list goes back to the list; Recite Mode stays on underneath.
- [ ] **Step 4: Check nothing leaks:** `backup.service.ts` and `sync/collections.ts` do not mention recitations, and no detail is kept in `localStorage`.
- [ ] **Step 5: Look at it; run the tests and `tsc`; expect PASS. Commit:** `feat(recite): save a recitation and find it again`

---

### Task 11: The review on the mushaf

Screens 10 and 11.

**Files:** Create `ReviewMushafPills.tsx` and its test. Modify `MushafPage.tsx/.css`, `PageViewer.tsx`, `tajweedNotes.ts`.

**Interfaces — Produces:**
- `MushafPage` props `outlined?: string` and `onSlipTap?: (wordKey: string) => void`, both `sura:aya:position`. With `onSlipTap`, marked words have `role="button"`, so `useImmersiveMode` leaves their taps alone.
- `slipPositionKeys(items: ReviewItem[], verses: Verse[]): { mistakes: Set<string>; tajweed: Set<string>; itemAt: Map<string, ReviewItem> }` in `tajweedNotes.ts`, with the same word order as `notePositionKeys`.

- [ ] **Step 1: Write the failing tests**
  - `outlines the word the slip is on`: for 2:181 with its page words, the slip at word index 4 gives the fifth recitable word's position, `itemAt` leads back to the same item, and `MushafPage` puts `mushaf-word-outlined` on that word only.
  - Tapping a marked word calls `onSlipTap`; tapping a plain word does not.
  - Pills: no slip picked shows the player; a picked one shows its label, its ayah, "تلاوتي" / "Me" and "القارئ" / "Reciter", with "Me" missing when the ayah has no span; tapping the word again or an empty part of the page brings the player back.
- [ ] **Step 2: Run; expect FAIL. Step 3: Implement.** In this view `PageViewer` passes the session's marks, no hidden words, and `player.ayah` as `target`; the page follows `player.ayah` through `estimatePageForVerse`, as the playback highlight does. The container has the `reciting` class of Task 3, so strip, page number and text stay put. Back returns to the list at the same scroll position.
- [ ] **Step 4: Look at it** with a slip on the last line of the page: no ayah is covered. **Run the tests and `tsc`; expect PASS. Commit:** `feat(recite): the review on the mushaf`

---

### Task 12: Legal pages, tours and notes

**Files:** Modify `PLAY-CONSOLE-PREP.md`, `tourCatalog.ts`, `onboardingCopy.ts`, `TODO.md`, `APPLE-TODO.md`. On `gh-pages`: `privacy.html`, `privacy-ar.html`.

- [ ] **Step 1: The policy.** Clone the branch into the scratchpad (`git clone --branch gh-pages --single-branch`), not a worktree. In both languages change section 2, the "no audio is retained, there is nothing left to delete" sentence, the list of what stays on the device, and the date. Say: Recite Mode records your recitation on your phone so you can hear it; it is deleted unless you save it; saved ones stay on the phone until you delete them or remove the app; they are not in backups or sync, and are sent nowhere. Keep what it says about older versions.
- [ ] **Step 2: Show the owner both texts. Push only with their OK.** Then load both live pages and check the new text is there.
- [ ] **Step 3: `PLAY-CONSOLE-PREP.md`:** "live-only and never stored" becomes "opt-in, kept only on the phone, and only if the person saves it".
- [ ] **Step 4: Tours.** `viewer.reciteBar` keeps its keys on the moved elements and gains `counters`. New tours: `viewer.savedRecitations` (`button`), `viewer.review` (`hearMe`, `save`), phones only. The `viewer.nav` step waits until Recite Mode is off. Add a `RELEASES` entry with `reciteRecordings`. Copy in both languages; the tour tests pass.
- [ ] **Step 5: Add the spec's "On a phone" list to `TODO.md` and `APPLE-TODO.md`.** `RELEASE-NOTES.md` changes when the owner makes the build (versionCode 35).
- [ ] **Step 6: Commit:** `docs(recite): legal text, tours and phone checks for recordings`

---

### Task 13: Can added words be heard?

A test, not a feature. It can run at any time and changes no app code.

- [ ] **Step 1:** Build Tasmee 0.8.1 on this computer, as in the owner's note on recite stalls (C sources with `ziglang`, clips from everyayah.com joined with no gap).
- [ ] **Step 2:** Make 20 recitations with a word added (a repeated word, a word from a similar ayah, a word at the end of an ayah), and use 5 full pages read correctly. For each, record the text heard beyond the words placed.
- [ ] **Step 3:** Count how many added words can be told from the heard text, and how many false ones a correct page gives. The bar is the spec's: at most one false "extra" on a careful page.
- [ ] **Step 4:** Write the numbers in `docs/superpowers/specs/2026-12-29-extra-words-test.md` and commit. If it passes, write a short plan of its own. If not, extra words stay uncounted.

---

### Task 14: Whole check

- [ ] **Step 1:** In parallel: the full Jest suite split in two halves (`--shard` is not in Jest 27, so split by folder), `npx tsc --noEmit`, and the Kotlin tests. All pass.
- [ ] **Step 2:** `git diff main --stat`: no change to `quiz/`, `voice-search/` or the padding rules named above.
- [ ] **Step 3:** Hand the owner the phone list: "Hear me" on ten slips, a 20-minute session, a call, a full disk, leaving the app, the bookmark coming back, odd and even pages, both themes. The two margins in `ayahTimeline.ts` are tuned from the first of these.
