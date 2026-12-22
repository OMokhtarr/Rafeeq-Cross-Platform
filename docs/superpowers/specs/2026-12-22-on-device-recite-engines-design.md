# On-device recite engines (Tasmee, Tilawa, TajweedFormer) — design

Date: 2026-12-22 · Branch: `feat/on-device-recite-engines` · Status: draft for owner approval

## Why

Recite mode streams the microphone to Soniox (`stt-rt-v5`), which costs money per minute. The owner wants recitation checking that is **offline and free**. If any on-device model works well enough, the owner will make the **whole app free** (the Rafeeq Pro paywall goes; that is a separate, later change).

The candidates come from a LinkedIn post that listed four ready-made, Hafs-only Quran recitation models. One of them, Muaalem (obadx, 0.6B parameters), was dropped: it needs a GPU server, is not streaming, and so is neither offline nor free. The other three run on the phone:

| | Tasmee (Golden Quran) | Tilawa (yazinsai) | TajweedFormer V4 (Quran Lab) |
|---|---|---|---|
| Android artifact | `org.goldenquran:tasmee-engine:0.4.9` | `dev.tilawa:tilawa-android:2.5.1` (experimental) | `ai.quranlab:tajweedformer:4.1.2` |
| Model | 24.6 MB, inside the AAR | lite 24.7 MB + Quran reference 8.5 MB, downloaded from tilawa.dev on first `create` | 55.5 MB encrypted, downloaded from Quran Lab's CDN on first use |
| Runtime added | ~0.1 MB own C engine | ~38 MB per ABI (QuickJS + ONNX Runtime) | LiteRT 2.2.0 + closed `libqlcore.so` |
| Key / account | none | none | app key `qlk_v1_…` tied to package name + signing-cert SHA-256 |
| Network | none | telemetry (off via `telemetry = false`), model download | model download, background updates, analytics always on |
| Finds the place in the whole Quran | yes (`TasmeeAyahLocator`, ~4–5 words) | yes (`startFreeRecitation`) | no |
| What it reports | phoneme text with **no word gaps**; its own grader marks each Quran word correct / harakat / wrong, with readable Arabic of what was heard | `Position` events with `WordRef(surah, ayah, word)`; `Checker` mistake events (phonemes) | sound tokens grouped into words (`chunk.decoded.words`), with times and confidence |
| Licence | code Unlicense; weights CC BY-SA 4.0 (credit) | MIT (weights confirmed in NOTICE.md) | NPL-1.3: no charging for the app or any feature it powers; model only through the SDK |

All three are Hafs only. Accuracy figures are each project's own claims; this work exists so the owner can judge them on a real phone.

## Goals

- The owner can recite on an Android phone with each engine in turn, in the page viewer and in the recite quiz, and compare them against Soniox on equal terms.
- Tasmee works with no network at all. Tilawa works with no network after its one-time download. TajweedFormer works offline after its one-time download (its licence forbids bundling).
- Nothing downstream of the speech stream changes: verse identification, the aligner, the green glow, red mistakes, page advance, quiz grading. The one addition is the quiz's place hint (below).

**"Offline" means the recite engine only** (owner, 2026-12-22). The Quran page and word data recite runs on stays as today: fetched from Quran Foundation and cached, so a page must have been opened once online. Offline page data is out of scope.

## Non-goals

- iOS. No Swift in this round; the winner gets the iOS port later. On iOS and web the engine switch shows Soniox only.
- Using the engines' own tajweed verdicts (ghunnah, madd, qalqalah …) on screen. That is the "engine drives the screen" option, kept for the winner later.
- Making the app free, removing the Pro gate, or removing Soniox. Separate owner decisions.
- Shrinking the APK (reduced-operator ONNX build, dropping losers). After the winner is picked.

## Anti-goals

- An engine that silently reaches the network when the owner believes it is offline (Tilawa telemetry must be off).
- Changing recite behaviour for Soniox users while testing.
- Bundling TajweedFormer's model or extracting it from the SDK (licence).

## Approaches considered

1. **One native plugin that turns each engine's output into Arabic words fed to the existing `openSttStream` pipeline** — *chosen by the owner*. Fair A/B (only the hearing differs), one seam, smallest change to the app. Cost: the engines' finer tajweed verdicts are not shown yet.
2. **Each engine drives the screen with its own verdicts.** Richer, but a separate driver per engine plus quiz rework, TajweedFormer has no verdicts to drive with, and the comparison is not equal.
3. **Web/WASM builds inside the WebView.** Rejected by the owner: mobile native libraries only.

Platform: **Android first** (owner's choice). iOS cannot be built or run on this machine.

## Design

### Shape

```
JS (WebView)                                   Android (Kotlin)
openSttStream ─► engine switch                 RafeeqRecitePlugin
                 ├─ soniox.adapter (today)     ├─ start({ engine }) / stop()
                 └─ ondevice.adapter ──────────┤  owns AudioRecord 16 kHz mono (or SDK mic)
                      listens "reciteEvent" ◄──┤  emits { text, isFinal, words[] }
                      listens "reciteError" ◄──┤  emits { code, message }
                                               ├─ TasmeeBackend
                                               ├─ TilawaBackend
                                               └─ TajweedFormerBackend
```

- A new Capacitor plugin `RafeeqRecite` in `android/app/src/main/java/com/rafeeq/quranquiz/recite/`, registered in `MainActivity` next to the existing Auto / Prayer / Update plugins. Methods: `isAvailable({ engine })`, `prepare({ engine })` (load model, report download progress), `start({ engine })`, `stop()`. Events: `reciteEvent`, `reciteError`, `reciteProgress` (model download / load).
- The plugin requests `RECORD_AUDIO` through Capacitor's permission API (already in the manifest).
- One backend interface in Kotlin: `prepare()`, `start(emit)`, `stop()`, `release()`. Only one backend runs at a time.

### The JS side

- `src/app/core/services/audio/stt/ondevice.adapter.ts` implements the existing `OpenStream` contract: it calls `start`, forwards `reciteEvent` as `SttStreamEvent`, forwards the first `reciteError` to `onError`, and `stop()` removes listeners and calls `stop`. No broker key, no `x-rafeeq-user`.
- `speech-to-text-stream.service.ts`: `openSttStream` picks the adapter from the saved engine setting (`soniox` default; `tasmee`, `tilawa`, `tajweedformer`). If the native plugin is missing (web, iOS) it falls back to Soniox.
- The contract stays as it is: interims are cumulative revisions of the current window, a final settles the window. Word confidences are optional; engine-matched words carry `confidence: 1`.
- **Place hint, quiz only** (owner, 2026-12-22). `OpenStream` gains an optional third argument `{ hint?: { surah, ayah, word } }`: where the reciter is expected to start. The quiz passes the target verse and the first hidden word, since the reciter continues that verse and the verses after it. The page viewer passes no hint and keeps searching the whole Quran. Soniox ignores the hint. Tasmee starts its `TrackedSession` at the hinted ayah, or, if it can't start mid-ayah, limits `TasmeeAyahLocator` to rows from the hinted ayah on (builder: check `TrackedSession` / `handOff` for a word offset). Tilawa uses `startMemorization(Passage)` from the hinted word instead of `startFreeRecitation()`. TajweedFormer needs no hint: the quiz already aligns against the known verse.
- **Quiz offline block** (`useQuizRecite.beginSession`): it checks `isNetworkReachable()` and shows "Recite mode requires an Internet connection" before opening the mic. It is skipped when the chosen engine is on-device. The page viewer has no such block.

### What each backend emits

The rule for all three: **send Arabic words in Uthmani-compatible spelling that our normalizer and aligner already understand.**

**Tasmee.** Its recognizer emits phoneme text without word gaps, so the plugin cannot pass it through as words. Instead it runs Tasmee's own pieces:
- One `TasmeeEngine` (owns the mic). Before a place is known, partials and finals go to `TasmeeAutoDetector` with `TasmeeAyahLocator`.
- On `Found(sura, ayah, word, heardStart)`: build `TrackedSession.of(context, sura, ayah, lastAyahOfSura)` and grade with `TasmeePhonemeLane`, starting from the detector's `handOff(heardStart)`. This is the same glue `TasmeeChecker` does (≈160 lines), rewritten so the engine and the detector share one mic.
- `TrackedWord.text` is not filled by Tasmee (it defaults to `""` and the grader never reads it). The plugin passes the Quran word text into `TrackedSession.of(..., text = ...)` from the same word table Tilawa uses.
- After each grade, emit the window's words in order: `CORRECT` and `HARAKAT` words as the Quran word text; `WRONG` words as `spokenText` (what was heard) or, when `spokenText` is empty (Tasmee also marks an omitted word `WRONG`), as the mismatch token. Words still `PENDING` are not sent. Our aligner then marks omissions and wrong words red, as today.
- A take's final in Tasmee is an `isFinal` window for us.
- At the end of a surah, open a new `TrackedSession` for the next surah from ayah 1. **Builder:** confirm a reciter can continue across a surah boundary this way.
- `GaveUp` from the detector (6 s of nothing new) → emit nothing; the app's own 10 s silence timeout ends the session as it does today.
- *Our call:* **repeats and jumps.** Tasmee grades forward and cannot be steered from JS. When it marks 3 words in a row `WRONG`, the plugin ends the window as a final, drops the `TrackedSession` and goes back to the detector, so a reader who repeats an ayah or jumps is found again rather than graded against the wrong ayah. With a quiz hint, the detector's search is limited to the hinted surah. Tilawa relocates on its own (`relocated`, `withdrawn`, `state: lost`).

**Tilawa.**
- `Tilawa.create(context, TilawaOptions(tier = lite, telemetry = false))`. Tilawa itself downloads the model and `ref-v3.json` once, checks their SHA-256, and caches them in `noBackupFilesDir/tilawa`; the plugin only relays `onProgress`. No downloader of our own. Weights confirmed MIT in Tilawa's `NOTICE.md`. `create` takes 3–8 s, so `prepare()` runs when recite mode is armed.
- `startFreeRecitation()`; push 16 kHz mono floats from our own `AudioRecord` (pushing 16 kHz avoids Tilawa's slow JS resampler).
- `Position` events give `WordRef(surah, ayah, word)`. The plugin maps each new `WordRef` to Quran word text from a bundled word table and emits the cumulative window. `Checker` events of class `wrong_word` replace that word with a token our aligner treats as a mismatch. **Builder:** pick the token so `recite-spelling` cannot accept it. Tilawa confirms a wrong word about 2.5 s later by default, after our 1.5 s final, so use its faster confirm policy (e.g. `Confirm.AfterNextWord`).
- Tilawa has no "final". The plugin emits `isFinal` after about 1.5 s with no new position (same pause Soniox uses), and on `stop()`.

**TajweedFormer.** *Changed when built (owner, 2026-12-22).* The SDK's model gives no word bars and no place, so its letters could not feed our aligner. Instead a native tracker (`TajweedQuran` + `TajweedTracker`) finds the place from the sounds, aligns them with `model.reference.units` and emits placed words like Tasmee and Tilawa (0-based, corpus numbering). The quiz hint is used. The key and the SDK are in debug builds only. The bullets below on letters-as-text and the spelling risk are the original design, kept for the record.
- `TajweedClient(context, BuildConfig.QURANLAB_KEY)`; the key comes from a gitignored Gradle property, like the RevenueCat key. If the key is missing, `isAvailable` is false and the engine is hidden in the switch.
- `model.session()` with pushed 16 kHz PCM. For each chunk, map `decoded.words` (sound tokens) to Arabic letters: consonant tokens to letters, vowels dropped or kept as harakat, long vowels to ا / و / ي. Emit as the window text; `chunk.isFinal` or `SpeechEnded` becomes `isFinal`.
- Our identify and aligner do the rest from those letters.
- **Risk:** this is phonetic spelling (no hamzat wasl, assimilated ال, tanween as ن), so our matcher may under-rate TajweedFormer. The builder writes the token-to-letter map and a small test set from TajweedFormer's reference units (`model.reference.units(surah, ayah)`). If matching is clearly broken by spelling alone, report it rather than reworking the aligner.
- Licence duties: show "feedback can be wrong" wording and never present output as a ruling (the app already frames recite this way). Data safety (analytics always on) only matters if it ships.

### The engine switch

- Settings → a "Recite engine (testing)" row with Soniox / Tasmee / Tilawa / TajweedFormer. Engines that aren't available on the device are disabled with a reason ("needs download", "no key", "Android only").
- *Our call:* show the row only in debug builds (`Capacitor.DEBUG`), so a Play build can't reach a half-tested engine. Default Soniox.
- Choosing Tilawa or TajweedFormer starts the one-time model download with progress. Choosing Tasmee needs nothing.
- The setting is device-local, not synced.
- Logging: every event goes to the existing `[recite-stream]` log with the engine name, so chrome://inspect logs from a phone can be compared engine by engine.

### Pro gate during testing

Unchanged. Starting recite still goes through `useProGate`; the owner tests with a subscribed or debug build. On-device engines simply never call the broker.

### Attribution

Settings → Attributions gains Tasmee (model CC BY-SA 4.0, Golden Quran) and Tilawa (MIT), plus TajweedFormer (Quran Lab, NPL-1.3) when its key is present.

### Build and size

- `minSdk` 26 already meets all three (24 / 24 / 26).
- The APK grows by roughly 25 MB (Tasmee model) + 38 MB per ABI (Tilawa runtime) + TajweedFormer's runtime. Play's App Bundle splits per ABI. Acceptable for the test round; losers are removed after the pick.
- Check for duplicate native libraries or Kotlin coroutines version clashes between the three AARs and Media3 / RevenueCat. Tasmee uses coroutines 1.11.0.

## Testing

- JS: unit tests for `ondevice.adapter` (event forwarding, one error, stop is idempotent, Soniox fallback when the plugin is missing) and the engine switch.
- Kotlin: unit tests for the Tasmee window builder (graded `TrackedAyah` list → window text), the Tilawa `WordRef` → text mapping, and the TajweedFormer token-to-letter map.
- Device: the owner recites the same passages per engine (Al-Fatiha, a page in Al-Baqarah, a page crossing a surah boundary, one deliberate wrong word, one skipped word, one repeated ayah, and a recite quiz question), in airplane mode for all three on-device engines (after their one-time downloads, with the test pages opened once online). Judged on the four existing criteria: hears right, matches, shows mistakes, fast and reliable.
- The owner builds the app: they run `npx cap sync android` and build. Kotlin is compile-checked as far as possible without a full Gradle run.

## Left to the builder

- Exact plugin method payloads and Kotlin backend class layout.
- Where the Quran word table (Tilawa `WordRef` → text, and Tasmee `TrackedWord.text`) comes from: an existing bundled source if one fits, else a generated asset.
- The mismatch token for wrong words.
- TajweedFormer token-to-letter map details.
- Threading: emit to JS from the main thread; engines run on their own threads.

## Build order

Tasmee, then Tilawa, then TajweedFormer: from simplest and fully offline to the most uncertain. All three are in this round (owner, 2026-12-22); TajweedFormer's backend is written once the key exists, so its API names (`TajweedClient`, `chunk.decoded.words`, `reference.units`) and its Maven repository can be checked against the real SDK.

## Open owner tasks

- The owner is getting the TajweedFormer key now at sdk.quranlab.ai: package `com.rafeeq.quranquiz`, plus the signing-certificate SHA-256 digests for the debug keystore, the upload keystore and Play's app-signing key. It goes in the gitignored Gradle properties. Until it exists the TajweedFormer engine stays hidden in the switch.
