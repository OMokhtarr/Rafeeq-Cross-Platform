# On-device Recite Engines Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the owner pick Soniox, Tasmee, Tilawa or TajweedFormer for recite mode on Android through a debug-only switch, with the three on-device engines feeding Arabic words into the existing `openSttStream` pipeline.

**Architecture:** One Capacitor plugin, `RafeeqRecite` (Kotlin), owns the mic and runs one engine backend at a time. It emits `reciteEvent` with either engine word positions (Tasmee, Tilawa) or letter text (TajweedFormer). A JS adapter, `ondevice.adapter.ts`, turns positions into Quran words from the bundled corpus `public/data/quran-text.json`, and emits the existing `SttStreamEvent`. Everything downstream (identify, aligner, glow, quiz) is untouched, apart from the quiz's place hint and offline check.

**Tech Stack:** TypeScript/React 18 (CRA, Jest 27), Capacitor 8, Kotlin (Android minSdk 26, compileSdk 36), `org.goldenquran:tasmee-engine:0.4.9`, `dev.tilawa:tilawa-android:2.5.1`, `ai.quranlab:tajweedformer:4.1.2`.

**Spec:** `docs/superpowers/specs/2026-12-22-on-device-recite-engines-design.md`

## Global Constraints

- Android only. On iOS and web, `openSttStream` always uses Soniox, and the switch row is not shown.
- The switch row shows only when `Capacitor.DEBUG === true || process.env.NODE_ENV !== "production"`, the same test as `SHOW_CONTENT_SYNC` in `Settings.tsx`. The default engine is `soniox`.
- The setting is device-local, stored in localStorage key `rafiq_recite_engine_v1`, and never synced.
- Tilawa: `TilawaOptions(tier = "lite", telemetry = false)`. Telemetry must never be on.
- TajweedFormer: the key comes only from the gitignored Gradle property `quranlabKey` → `BuildConfig.QURANLAB_KEY`. With no key the engine reports unavailable. Never bundle or extract its model.
- On-device engines never call the token broker.
- Do not change behaviour when the engine is `soniox`.
- Repo rules: no `eslint-disable` comments, no visible scrollbars, no `prettier --write` on whole files. Don't run `npm run build`, `npx cap sync` or Gradle; the owner builds.
- JS tests: `CI=true npx react-scripts test --watchAll=false <path>`. Kotlin pure helpers are checked without Gradle using Android Studio's bundled `kotlin-compiler.jar` plus junit from `~/.gradle/caches`. Kotlin that uses Android or SDK classes is only type-checked by the owner's build.
- Word numbering, verified 2026-12-22 against the SDK data:
  - **Tilawa:** `WordRef.word` is 1-based. Its segmentation equals the corpus words of `quran-text.json` split on whitespace, after dropping the 4-word basmala the corpus prefixes to ayah 1 of every surah except 1 and 9. The first basmala word is `بِسْمِ`, or `بِّسْمِ` in 95:1 and 97:1.
  - **Tasmee:** word index is 0-based, with the same segmentation except in 4 ayahs where it joins two corpus words. These are corpus 0-based indices: 2:181 → 2+3, 8:6 → 3+4, 13:37 → 7+8, 37:130 → 2+3.

## Review Focus

1. **A repeated ayah or a jump back with Tasmee.** The plugin must return to detection after 3 `WRONG` in a row, not keep grading forward. Test: Task 4, `TasmeeWindowTest.threeWrongInARowAsksToRelocate`.
2. **A quiz question where only 1–3 words are hidden.** The hint must start the engine there. The adapter must drop any word before the hinted word, so earlier verse words aren't sent as mistakes. Test: Task 2, `drops words before the hint`.
3. **A Tasmee merged-word ayah (2:181 "بعد ما").** It must give both corpus words, or the aligner marks a false omission. Test: Task 1, `expands Tasmee's joined words`.
4. **Stopping during Tilawa's 3–8 s `create`, or opening a second session before the first stops.** Only one backend may run, and a late event from an old session must not reach JS. Test: Task 2, `ignores events after stop`. Kotlin: Task 4, the run id check.
5. **Mic permission denied, or a model still downloading.** The user must get a mic error, not a silent hang. Test: Task 2, `rejects when start rejects`. Kotlin: Task 4, permission flow.

---

## File Structure

**JS (new)**
- `src/app/core/services/audio/stt/recite-engine.setting.ts`: engine id type, read/write of the setting, and the `isOnDeviceEngine` check.
- `src/app/core/services/audio/stt/ondevice-words.ts`: pure mapping from engine word positions to corpus words, plus `MISMATCH_WORD`.
- `src/app/core/services/audio/stt/ondevice.plugin.ts`: `registerPlugin<RafeeqRecitePlugin>("RafeeqRecite")` and the payload types.
- `src/app/core/services/audio/stt/ondevice.adapter.ts`: `openOnDeviceStream(engine)`, which returns an `OpenStream`.
- Tests in `src/app/core/services/audio/__tests__/` (the folder the stt tests already use).

**JS (modify)**
- `src/app/core/services/audio/stt/types.ts`: adds `OpenStreamOptions`.
- `src/app/core/services/audio/speech-to-text-stream.service.ts`: picks the engine.
- `src/app/core/services/data/quran.service.ts`: adds `getCorpusAyahWords`.
- `src/app/features/quiz/hooks/useQuizRecite.ts`: hint, and the offline check.
- `src/app/features/settings/Settings.tsx` and `src/app/core/i18n/strings.ts`: the switch row and attributions.

**Android (new)**, in `android/app/src/main/java/com/rafeeq/quranquiz/recite/`:
- `RafeeqRecitePlugin.kt`: the plugin, permission, one backend at a time, events.
- `ReciteBackend.kt`: the backend interface and the event payload builder.
- `ReciteMic.kt`: 16 kHz mono `AudioRecord` → `FloatArray` frames, for Tilawa and TajweedFormer.
- `TasmeeWindow.kt` (pure) and `TasmeeBackend.kt`.
- `TilawaWindow.kt` (pure) and `TilawaBackend.kt`.
- `TajweedLetters.kt` (pure) and `TajweedFormerBackend.kt`.
- Tests in `android/app/src/test/java/com/rafeeq/quranquiz/recite/`.

**Android (modify):** `MainActivity.kt` (register the plugin), `android/app/build.gradle` (dependencies, `buildConfigField`, `noCompress "tsm"`).

---

### Task 1: Engine setting and word mapping (JS, pure)

**Files:**
- Create: `src/app/core/services/audio/stt/recite-engine.setting.ts`, `src/app/core/services/audio/stt/ondevice-words.ts`
- Modify: `src/app/core/services/data/quran.service.ts` (new export next to `seedTextCorpus`)
- Test: `src/app/core/services/audio/__tests__/ondevice-words.test.ts`, `src/app/core/services/audio/__tests__/recite-engine.setting.test.ts`

**Interfaces:**
- Produces:
  - `type ReciteEngine = "soniox" | "tasmee" | "tilawa" | "tajweedformer"`
  - `readReciteEngine(): ReciteEngine` (unknown or missing value → `"soniox"`)
  - `writeReciteEngine(e: ReciteEngine): void`
  - `isOnDeviceEngine(e: ReciteEngine): boolean`
  - `const MISMATCH_WORD = "ظظظظظ"`
  - `stripCorpusBasmala(sura: number, aya: number, words: string[]): string[]`
  - `corpusWordsFor(engine: "tasmee" | "tilawa", ref: { surah: number; ayah: number; word: number }, ayahWords: string[]): string[]`: returns 1 word, 2 words for a Tasmee join, or `[]` if out of range.
  - `corpusIndexToEngine(engine: "tasmee" | "tilawa", surah: number, ayah: number, corpusIndex0: number): number`: used for the hint.
  - `getCorpusAyahWords(sura: number, aya: number): Promise<string[]>` in `quran.service.ts`: seeds the corpus, reads the `verses` IDB row `${sura}:${aya}`, splits on whitespace, and applies `stripCorpusBasmala`.

- [ ] **Step 1: Write the failing tests.**
  - `ondevice-words.test.ts`:
    - `strips the basmala prefix`: `stripCorpusBasmala(2, 1, ["بِسْمِ","ٱللَّهِ","ٱلرَّحْمَٰنِ","ٱلرَّحِيمِ","الٓمٓ"])` → `["الٓمٓ"]`. Also `stripCorpusBasmala(97, 1, ["بِّسْمِ", …4 basmala + 5 words])` keeps 5 words. `stripCorpusBasmala(1, 1, w)` and `stripCorpusBasmala(9, 1, w)` return `w` unchanged.
    - `maps Tilawa 1-based refs`: `corpusWordsFor("tilawa", {surah:1, ayah:2, word:1}, ["ٱلْحَمْدُ","لِلَّهِ","رَبِّ","ٱلْعَٰلَمِينَ"])` → `["ٱلْحَمْدُ"]`.
    - `maps Tasmee 0-based refs`: word 0 → first word.
    - `expands Tasmee's joined words`: for 2:181 (14 corpus words), Tasmee word 2 → corpus words [2,3], and Tasmee word 3 → corpus word 4. Same check for 37:130: Tasmee word 2 → corpus [2,3].
    - `returns nothing out of range`.
    - `corpusIndexToEngine round-trips`: for 2:181, corpus index 4 → Tasmee 3; for Tilawa, corpus index 0 → 1.
    - `the mismatch word never matches`: build a `createReciteTracker` over a one-verse fixture and feed `["ٱلْحَمْدُ", MISMATCH_WORD]` against `ٱلْحَمْدُ لِلَّهِ`. Assert word 2 is marked a mistake. Use the aligner's existing test fixtures as the pattern.
  - `recite-engine.setting.test.ts`: defaults to `soniox`; round-trips each value; a garbage stored value → `soniox`; `isOnDeviceEngine("soniox") === false`, and true for the other three.
- [ ] **Step 2: Run them; expect FAIL** (modules missing): `CI=true npx react-scripts test --watchAll=false src/app/core/services/audio/__tests__/ondevice-words.test.ts src/app/core/services/audio/__tests__/recite-engine.setting.test.ts`
- [ ] **Step 3: Implement both modules and `getCorpusAyahWords`.** The Tasmee joins are a constant `TASMEE_JOINS: Record<string, number>` = `{ "2:181": 2, "8:6": 3, "13:37": 7, "37:130": 2 }` (the corpus index of the first joined word). Shift Tasmee indices at or after the join by one.
- [ ] **Step 4: Run them; expect PASS.**
- [ ] **Step 5: Commit:** `feat(recite): engine setting and on-device word mapping`

### Task 2: On-device adapter and engine dispatch (JS)

**Files:**
- Create: `src/app/core/services/audio/stt/ondevice.plugin.ts`, `src/app/core/services/audio/stt/ondevice.adapter.ts`
- Modify: `src/app/core/services/audio/stt/types.ts`, `src/app/core/services/audio/speech-to-text-stream.service.ts`
- Test: `src/app/core/services/audio/__tests__/ondevice.adapter.test.ts`. Mock `@capacitor/core` `registerPlugin` the way `src/app/core/services/native/__tests__/app-update.service.test.ts` does.

**Interfaces:**
- Consumes: everything from Task 1.
- Produces:
  - `types.ts`:
    - `interface OpenStreamOptions { hint?: { surah: number; ayah: number; word: number } }`. `word` is the corpus index, 0-based, where recitation is expected to start.
    - `OpenStream` becomes `(onEvent, onError, options?: OpenStreamOptions) => Promise<SttStreamHandle>`. The Soniox adapter ignores the third argument.
  - `ondevice.plugin.ts`:
    - `interface NativeWord { surah: number; ayah: number; word: number; ok: boolean; heard?: string }` (engine-native index)
    - `interface NativeReciteEvent { isFinal: boolean; words?: NativeWord[]; text?: string }`
    - `interface NativeReciteError { code: "mic-denied" | "mic-unavailable" | "model-missing" | "model-load-failed" | "engine-crashed" | "no-key"; message: string }`
    - `RafeeqRecitePlugin` methods:
      - `isAvailable({ engine }): Promise<{ available: boolean; reason?: "no-key" | "needs-download" }>`
      - `prepare({ engine }): Promise<void>`
      - `start({ engine, hint?: { surah, ayah, word } }): Promise<void>` (`hint.word` is engine-native)
      - `stop(): Promise<void>`
      - `addListener("reciteEvent" | "reciteError" | "reciteProgress", cb)`
    - `reciteProgress` payload: `{ loaded: number; total: number }`.
  - `ondevice.adapter.ts`: `openOnDeviceStream(engine: Exclude<ReciteEngine, "soniox">): OpenStream`.
  - `speech-to-text-stream.service.ts`: `openSttStream` reads `readReciteEngine()` on every call. It uses `openOnDeviceStream` only when `Capacitor.getPlatform() === "android"` and the engine is on-device; otherwise it uses `openSonioxStream`.

- [ ] **Step 1: Write the failing tests.** Each assertion is exact:
  - `forwards words as text`: a native event `{isFinal:false, words:[{surah:1,ayah:2,word:1,ok:true},{surah:1,ayah:2,word:2,ok:true}]}` with engine `tilawa` → `onEvent({ text: "ٱلْحَمْدُ لِلَّهِ", isFinal: false, words: [{word:"ٱلْحَمْدُ",confidence:1},{word:"لِلَّهِ",confidence:1}] })`. Stub `getCorpusAyahWords`.
  - `sends heard text for a wrong word`: `ok:false, heard:"لله"` → that word is `"لله"`. `ok:false` with no `heard` → `MISMATCH_WORD`.
  - `forwards TajweedFormer text`: `{isFinal:true, text:"الحمد لله"}` → `{ text:"الحمد لله", isFinal:true }` (no `words`).
  - `drops words before the hint`: hint `{surah:1, ayah:2, word:2}`. Native words 1..3 → only corpus words at index ≥ 2 are sent.
  - `converts the hint for the engine`: for `tasmee` and hint `{2,181,4}`, `start` is called with `hint.word === 3`.
  - `reports one error`: two `reciteError` events → `onError` is called once, with the message.
  - `ignores events after stop`: after `handle.stop()`, a `reciteEvent` does not call `onEvent`. `stop()` twice calls the plugin's `stop` once and removes all listeners.
  - `rejects when start rejects`: the plugin's `start` rejects → the returned promise rejects, and no listener is left behind.
  - `dispatches by setting`: with the platform mocked as `android` and the setting `tasmee`, `openSttStream` calls the plugin. With the setting `soniox`, or the platform `web`, it calls `openSonioxStream` (mocked).
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Implement.** Register listeners before calling `start`. Per event, resolve each word's ayah words through a small `Map<"s:a", string[]>` cache filled by `getCorpusAyahWords`. Events must be emitted in arrival order: chain them on one promise. Log every event as `[recite-stream] <engine>` plus the text, using `logText` from `./log-text`.
- [ ] **Step 4: Run; expect PASS.** Also run the existing stt and recite suites to make sure nothing regressed: `CI=true npx react-scripts test --watchAll=false src/app/core/services/audio src/app/core/hooks/recite src/app/features/quiz`
- [ ] **Step 5: Commit:** `feat(recite): on-device stream adapter behind the engine setting`

### Task 3: Quiz hint, offline check, Settings row, attributions (JS/UI)

**Files:**
- Modify: `src/app/features/quiz/hooks/useQuizRecite.ts`, `src/app/features/settings/Settings.tsx`, `src/app/core/i18n/strings.ts`
- Test: `src/app/features/quiz/hooks/__tests__/useQuizRecite.engine.test.ts` (new), plus a Settings render test next to the existing Settings tests, if any; otherwise in `src/app/features/settings/__tests__/ReciteEngineRow.test.tsx`.

**Interfaces:**
- Consumes: `OpenStreamOptions` (Task 2), `readReciteEngine` / `writeReciteEngine` / `isOnDeviceEngine` (Task 1), `RafeeqRecite.isAvailable` / `prepare` (Task 2).
- Produces: nothing for later tasks.

- [ ] **Step 1: Write the failing tests.**
  - Quiz: with the setting `tasmee` and `isNetworkReachable` mocked to `false`, `startVerseMode({sura:2, aya:255, page:42, displayedPortion:<first 3 words>})` calls `openSttStream` and never sets `micError` to `t.offline.recite`. With `soniox`, the existing offline behaviour stays. `openSttStream` gets the third argument `{ hint: { surah:2, ayah:255, word:<hiddenStart> } }`, where `hiddenStart` is what `snippetWordCount` returns.
  - Settings: the row renders four options. Choosing `tilawa` calls `writeReciteEngine("tilawa")` and `RafeeqRecite.prepare({engine:"tilawa"})`. An engine whose `isAvailable` says `no-key` is disabled and shows `ts.reciteEngineNoKey`. On a non-Android platform the row lists only Soniox.
- [ ] **Step 2: Run; expect FAIL.**
- [ ] **Step 3: Implement.**
  - **Quiz:** first confirm `snippetWordCount` returns a word index (pause-mark tokens not counted), which the hint needs. Then pass `{ hint: { surah: question.sura, ayah: question.aya, word: hiddenStart } }` from `startVerseMode` through `beginSession` to `openSttStream`. Skip the `isNetworkReachable` check when `isOnDeviceEngine(readReciteEngine())`.
  - **Settings:** add a section, debug-only (same condition as `SHOW_CONTENT_SYNC`). Use the `Segmented` control. Show `reciteProgress` as a percentage under the row while a download runs.
  - **Strings, ar + en:** `sectionReciteEngine` ("محرك التسميع (تجربة)" / "Recite engine (testing)"), `reciteEngineNoKey`, `reciteEngineAndroidOnly`, `reciteEngineDownloading`.
  - **Attributions:** add rows after Tanzil, with exact copy:
    - Tasmee: `attributionTasmee` "محرك التسميع Tasmee — Golden Quran" / "Tasmee recitation engine — Golden Quran", desc "النموذج مرخّص CC BY-SA 4.0" / "Model licensed CC BY-SA 4.0", link `https://github.com/Golden-Quran/tasmee-engine`.
    - Tilawa: "Tilawa — MIT", link `https://tilawa.dev`.
    - Quran Lab TajweedFormer: shown only when `isAvailable({engine:"tajweedformer"})` is true. Desc "قد تخطئ الملاحظات" / "Feedback can be wrong". Link `https://quranlab.ai`.
- [ ] **Step 4: Run; expect PASS.** Run `npx tsc --noEmit -p .` and expect no new errors.
- [ ] **Step 5: Commit:** `feat(recite): quiz place hint, offline check and engine switch`

### Task 4: Plugin shell, mic and Tasmee backend (Android)

**Files:**
- Create: `recite/RafeeqRecitePlugin.kt`, `recite/ReciteBackend.kt`, `recite/ReciteMic.kt`, `recite/TasmeeWindow.kt`, `recite/TasmeeBackend.kt`
- Modify: `MainActivity.kt` (`registerPlugin(RafeeqRecitePlugin::class.java)`), `android/app/build.gradle` (`implementation "org.goldenquran:tasmee-engine:0.4.9"`, `androidResources { noCompress += "tsm" }`)
- Test: `android/app/src/test/java/com/rafeeq/quranquiz/recite/TasmeeWindowTest.kt`

**Interfaces:**
- Consumes: the JS payload contract from Task 2. Event names `reciteEvent` / `reciteError` / `reciteProgress`; error codes as listed in Task 2.
- Produces:
  - `interface ReciteBackend { fun prepare(onProgress: (Long, Long) -> Unit, done: (String?) -> Unit); fun start(hint: Hint?, sink: ReciteSink); fun stop(); fun release() }`
  - `data class Hint(val surah: Int, val ayah: Int, val word: Int)`
  - `interface ReciteSink { fun words(words: List<OutWord>, isFinal: Boolean); fun text(text: String, isFinal: Boolean); fun error(code: String, message: String) }`
  - `data class OutWord(val surah: Int, val ayah: Int, val word: Int, val ok: Boolean, val heard: String?)`
  - `class ReciteMic(onFrame: (FloatArray) -> Unit, onError: (String) -> Unit)` with `start()` / `stop()`. It records 16 kHz mono `ENCODING_PCM_FLOAT`, falling back to `PCM_16BIT` converted to float, in 100 ms frames.
  - Pure, in `TasmeeWindow.kt`:
    - `enum class TStatus { PENDING, CURRENT, CORRECT, HARAKAT, WRONG }`
    - `data class TWord(val ayah: Int, val index: Int, val status: TStatus, val spoken: String)`
    - `class TasmeeWindow(val surah: Int)`:
      - `fun update(words: List<TWord>, isFinal: Boolean): Update` with `data class Update(val window: List<OutWord>, val isFinal: Boolean, val relocate: Boolean)`
      - `fun reset()`

- [ ] **Step 1: Write the failing JUnit tests (`TasmeeWindowTest`)**:
  - `sendsJudgedWordsInOrder`: CORRECT, HARAKAT, WRONG("لله"), PENDING → 3 OutWords, ok = true, true, false, with heard `"لله"` on the third.
  - `finalStartsANewWindow`: after `update(…, isFinal=true)`, the next update's window holds only words judged after the last word of the previous final.
  - `threeWrongInARowAsksToRelocate`: WRONG ×3 in a row gives `relocate = true` and `isFinal = true`. WRONG, CORRECT, WRONG, WRONG gives false.
  - `wrongWithNoHeardTextHasNullHeard`.
- [ ] **Step 2: Run without Gradle; expect FAIL** (class missing). Compile with Android Studio's `plugins/Kotlin/kotlinc/lib/kotlin-compiler.jar` (`K2JVMCompiler`), with junit 4 from `~/.gradle/caches` on the classpath, then run `org.junit.runner.JUnitCore com.rafeeq.quranquiz.recite.TasmeeWindowTest`.
- [ ] **Step 3: Implement `TasmeeWindow.kt`, then the shell and `TasmeeBackend.kt`.**
  - **Plugin:**
    - `@CapacitorPlugin(name = "RafeeqRecite", permissions = [Permission(alias = "microphone", strings = [Manifest.permission.RECORD_AUDIO])])`.
    - `start` asks for `microphone` if it isn't granted; a denial rejects with code `mic-denied`.
    - `stop()` the running backend before starting another.
    - Every sink call carries the run id it was started with. The plugin drops calls from an older run.
    - `notifyListeners` runs on the main thread.
    - `isAvailable("tasmee")` is always `{available:true}`.
  - **Tasmee backend** (follow the SDK's `TasmeeChecker` glue, which the spec describes):
    - One `TasmeeEngine(context, onPartial, onFinal, onError, onListening, onLevel)`. The SDK opens the mic, so `ReciteMic` is not used here.
    - **Without a hint:** partials and finals go to a `TasmeeAutoDetector(scope, { TasmeeAyahLocator.get(ctx) }, …)`. On `Found(hit)`:
      - build `TrackedSession.of(ctx, hit.sura, hit.ayah, lastAyah(hit.sura))`;
      - `exclude` the words before `hit.word`;
      - grade `handOff(hit.heardStart)` with `TasmeePhonemeLane.judge`;
      - from then on, route partials and finals to the lane exactly as `TasmeeChecker.onPartial` / `onFinal` / `judge` do, with the 350 ms tail settle and `engine.resetStream()` per new ayah.
    - **With a hint:** skip the detector. Build the session at `hint.ayah`, `exclude` words `0 until hint.word`, and grade from the first partial.
    - After each grade, map `TrackedAyah` → `TWord` and call `TasmeeWindow.update`. Send the window via `sink.words`.
    - On `relocate`: drop the session, `detector.reset()`, and go back to detection. With a hint, limit the detector to that surah: `TasmeeAyahLocator(rows of hint.surah)`, built from `TasmeePhonemeSpans.load`.
    - At `allComplete`: open the next surah from ayah 1 (surah 114 → stay finished).
    - Map engine errors to these codes: `mic-unavailable`, `mic-silent` → `mic-unavailable`; `model-load-failed`; `engine-crashed`.
- [ ] **Step 4: Run the JUnit tests again; expect PASS.** Note in the commit body that the plugin and backend are type-checked only by the owner's build.
- [ ] **Step 5: Commit:** `feat(android): RafeeqRecite plugin with the Tasmee backend`

### Task 5: Tilawa backend (Android)

**Files:**
- Create: `recite/TilawaWindow.kt`, `recite/TilawaBackend.kt`
- Modify: `android/app/build.gradle` (`implementation "dev.tilawa:tilawa-android:2.5.1"`), `RafeeqRecitePlugin.kt` (backend table)
- Test: `android/app/src/test/java/com/rafeeq/quranquiz/recite/TilawaWindowTest.kt`

**Interfaces:**
- Consumes: `ReciteBackend`, `ReciteSink`, `OutWord`, `Hint`, `ReciteMic` (Task 4).
- Produces, pure, in `TilawaWindow.kt`:
  - `data class TRef(val surah: Int, val ayah: Int, val word: Int)`
  - `class TilawaWindow`:
    - `fun position(observed: TRef?, withdrawn: List<TRef>): List<OutWord>?`: the new cumulative window, or null when unchanged.
    - `fun mistake(at: TRef): List<OutWord>?`: marks that word `ok = false`.
    - `fun closeWindow(): List<OutWord>?`: returns the final window and starts an empty one.

- [ ] **Step 1: Write the failing tests:**
  - `growsWithEachNewWord`: positions 1:2:1, 1:2:2 → windows of 1, then 2 words.
  - `sameWordTwiceIsUnchanged`: returns null.
  - `jumpForwardAddsOnlyTheNewWord`: 1:2:1 → 1:2:4 → the window is [1, 4]. The aligner judges the skipped 2 and 3.
  - `withdrawnWordsAreRemoved`.
  - `mistakeMarksWord`: the word is `ok = false`, with no heard text.
  - `closeWindowEmptiesIt`: after close, the next position starts a new window.
- [ ] **Step 2: Run without Gradle; expect FAIL.**
- [ ] **Step 3: Implement.**
  - `prepare`: `Tilawa.create(context, TilawaOptions(tier = "lite", telemetry = false, onProgress = …))` in a coroutine. Keep the instance for the process lifetime.
  - `isAvailable("tilawa")`: `{available:true}` once created; before that, `{available:true, reason:"needs-download"}`.
  - **Without a hint:** `start` uses `startFreeRecitation(SessionPolicy(confirm = SessionPolicy.Confirm.AfterNextWord))`.
  - **With a hint:** `startMemorization(Passage(hint.surah, hint.ayah, lastAyah(hint.surah)), sameRelaxedPolicy)`.
  - Audio: `ReciteMic` frames → `session.pushAudio(frame, 16_000)` on one sequential coroutine. Collect `session.events`.
  - On `Position`: `window.position(observed.firstOrNull()?.word, withdrawn)` → `sink.words(window, false)`.
  - On `Checker` with `state == "confirmed"` and `errorClass == "wrong_word"`: `window.mistake(location)`.
  - **Finals:** a 1500 ms timer, restarted on every new position, calls `closeWindow()` and sends it with `isFinal = true`. `stop()` also closes.
  - Map `TilawaException.name` to error codes: `MicrophoneError` → `mic-unavailable`; `TilawaLoadError` / `ModelIntegrityError` → `model-load-failed`; anything else → `engine-crashed`.
- [ ] **Step 4: Run the JUnit tests; expect PASS.**
- [ ] **Step 5: Commit:** `feat(android): Tilawa backend for recite`

### Task 6: TajweedFormer backend (Android). Start once the owner has the key.

**Superseded (2026-12-22):** Step 1 found the API differs (no word bars), and the owner chose a native tracker over letters-as-text. Built as `TajweedQuran.kt`, `TajweedTracker.kt`, `TajweedBackend.kt` and `TajweedTrackerTest.kt`; see the spec.

**Files:**
- Create: `recite/TajweedLetters.kt`, `recite/TajweedFormerBackend.kt`
- Modify: `android/app/build.gradle`:
  - the dependency `ai.quranlab:tajweedformer:4.1.2`, plus its Maven repository if it isn't on Maven Central (check sdk.quranlab.ai/docs/quickstart/android);
  - `buildConfigField "String", "QURANLAB_KEY", "\"${project.findProperty('quranlabKey') ?: ''}\""`;
  - `buildFeatures { buildConfig true }`, if it isn't already on.
  - Also `RafeeqRecitePlugin.kt` (backend table).
- Test: `android/app/src/test/java/com/rafeeq/quranquiz/recite/TajweedLettersTest.kt`

**Interfaces:**
- Consumes: Task 4's interfaces, plus `ReciteMic`.
- Produces: `object TajweedLetters { fun word(tokens: List<String>): String; fun text(words: List<List<String>>): String }`. Token names come from the SDK's 38-token set; the result is joined with single spaces.

- [ ] **Step 1: Confirm the real API before writing tests.**
  - With the key in `~/.gradle/gradle.properties` as `quranlabKey=…`, read the SDK's README / AGENTS.md / sources for the exact `TajweedClient`, `model.session(TajweedSessionOptions(sampleRate = 16000))`, `session.push`, `session.chunks`, `chunk.decoded.words` and token `name` values.
  - Write the full token inventory into a KDoc table at the top of `TajweedLetters.kt`.
  - If the API differs from the spec, stop and report.
- [ ] **Step 2: Write the failing tests** from that inventory:
  - consonant tokens map to their letter;
  - short-vowel tokens are dropped;
  - long-vowel tokens become ا / و / ي;
  - the ikhfa nasal and foreign tokens are dropped;
  - one Fatiha ayah's reference units (`model.reference.units(1, 2)`, captured once into the test as a literal list) → text whose `normalizeArabic` form matches `الحمد لله رب العالمين`, allowing the phonetic differences listed in the spec (no hamzat wasl, assimilated ال).
- [ ] **Step 3: Run without Gradle; expect FAIL. Implement. Run; expect PASS.**
- [ ] **Step 4: Implement the backend.**
  - `isAvailable("tajweedformer")`: `{available:false, reason:"no-key"}` when `BuildConfig.QURANLAB_KEY` is empty.
  - `prepare` loads the model, relaying download progress.
  - `start`: push `ReciteMic` frames, and per chunk call `sink.text(TajweedLetters.text(chunk.decoded.words), chunk.isFinal)`. `SpeechEnded` also sends a final.
  - The hint is ignored.
- [ ] **Step 5: Commit:** `feat(android): TajweedFormer backend for recite (key-gated)`

### Task 7: Owner checklist and release hygiene

**Files:**
- Modify: `TODO.md` (a new "On-device recite engines: device test" checklist), `.gitignore` (only if `gradle.properties` at the repo level would hold the key; prefer `~/.gradle/gradle.properties`)

- [ ] **Step 1: Add the device checklist to `TODO.md`:**
  - `npx cap sync android`, then a debug build. If the build reports duplicate classes or a kotlinx-coroutines clash between the engine AARs, Media3 and RevenueCat, report it before testing.
  - Per engine: Al-Fatiha; a page in Al-Baqarah; a page crossing a surah boundary; one wrong word; one skipped word; one repeated ayah; a quiz question with 1–3 hidden words. Airplane mode, with Tilawa and TajweedFormer downloaded first and the test pages opened once online.
  - Collect `chrome://inspect` logs filtered on `[recite-stream]`.
  - Judge on: hears right, matches, shows mistakes, fast and reliable.
- [ ] **Step 2: Grep check, expected to return nothing:**
  - `grep -rn "telemetry = true" android/app/src/main/java/com/rafeeq/quranquiz/recite`
  - `grep -rn "qlk_v1_" android/app/src src`
- [ ] **Step 3: Run the whole JS suite:** `CI=true npx react-scripts test --watchAll=false` → all green.
- [ ] **Step 4: Commit:** `docs(recite): device test checklist for on-device engines`
