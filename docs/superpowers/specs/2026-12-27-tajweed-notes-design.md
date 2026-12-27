# Tajweed notes in recite mode: design

Date: 2026-12-27. Status: **approved by the owner 2026-12-27**. Not built yet.

## Intent

In recite mode the reciter should see whether each word was right **and** which
tajweed slips were heard: madd, ghunnah, qalqalah. Tasmee already reports these
with a reason per word; the app throws the reason away.

Decided by the owner (2026-12-27): tajweed is shown as **hints that will miss
some slips**, **live** on the page and in a **review after stopping**.

Items marked *(our call)* were chosen while writing this and can be changed.

## What the engine can and cannot tell

Reasons: `VOWEL`, `MADD`, `GHUNNAH`, `QALQALAH`.

| Slip | 0.4.9 (now) | 0.8.1 |
|---|---|---|
| Long madd read short | 61.5% caught | 61.5% |
| Ghunnah left out | 19.5% | 63.4% |
| Ikhfa left out (reported as GHUNNAH) | 0% | 52.1% |
| Qalqalah left out at a stop | about 1 in 3 | 37.9%; 3% on an ayah left out of the tuning |
| Natural madd cut short | not listed | 0% of 13 |

Source: Tasmee's README and changelog. Mostly one ayah (5:109), so these are not
general rates. On Al-Ikhlas, correct stops marked for qalqalah fell from 29.0% to
2.6%.

Not checked at all: exact madd length, qalqalah inside a word, idgham, iqlab,
ikhfa shafawi, heavy and light ر and ل. Hafs only.

**So the app never shows a tajweed tick, a score, or "no tajweed mistakes".**

## Goals

- A wrong harakah is shown as a mistake. Today it counts as correct.
- A madd, ghunnah or qalqalah note appears on its word at the end of its ayah, or
  sooner when the reciter pauses.
- After stopping, all slips are listed, and each leads to its ayah.
- Same behaviour on Android and iPhone, offline.

## Non-goals

- Quizzes: they stay word-only, and pass/fail does not change.
- Saving slips between sessions, statistics, or syncing them.
- Grading rules the engine does not grade.
- Notes from Soniox, Tilawa or TajweedFormer.

## Anti-goals

- A careful reciter seeing many false notes.
- A note stopping the reveal, moving the place, or triggering a new search.

## Approaches considered

1. **Live notes plus a review** (*picked by the owner*). Feedback at the pause
   and a summary at the end. Needs a channel of its own beside word mistakes.
2. **Review only.** Calmer and simpler, but the feedback comes late.
3. **TajweedFormer.** Reports sounds, not verdicts, so we would write the rules
   ourselves. Licence, always-on analytics and a 57 MB download count against it.

How the reason travels *(our call)*: beside the words, not through the aligner.
The aligner compares letters without harakat, so it cannot carry a reason, and
keeping it out means a note can never affect the reveal.

## Part 1: upgrade Tasmee to 0.8.1

Ships and is device-tested on its own, before Part 2. Android and iPhone move
together: `android/app/build.gradle` and `ios/App/RafeeqCore/Package.swift`.

The upgrade is not only a version number, because `TasmeeBackend.kt` and
`TasmeeTracker.swift` replace the SDK's own `TasmeeChecker`:

- **Tell the engine the ayah.** Since 0.6.0 the app must call
  `expect(sura, ayah)` before starting and whenever the current ayah changes,
  and `expect(0, 0)` while the place is unknown.
  - `track()` succeeds: expect its first ayah.
  - After a grade: expect the session's current ayah, only if it changed.
  - `untrack()`, a relocation, or a start with no hint: expect nothing.
  - `TasmeeTracker` gets an `expect` closure, like its `resetStream`.
- **Signs in a final must not be counted as letters.** A final may begin with
  U+06DF (since 0.7.0: "this take began in quiet") and carry U+06E1 (no ghunnah)
  and U+06E0 (no qalqalah); partials have none. A final also writes a madd by its
  measured length. Our code drops leading characters by count (`dropPrefix`,
  `detectorSkip`), so either would shift the cut. Rule: ignore the signs and
  count runs of the same letter, not characters; with nothing to drop, the text
  goes to the engine untouched.
- **`RELOCATE_AFTER = 3` stays**, but 0.7.0 marks more words wrong, so repeating
  an ayah and jumping must be retested.
- The AAR still asks for compileSdk 37, so the metadata-check workaround stays.
  Update its comment and the version in it.

## Part 2: carry the reason to the app

### Native event

`reciteEvent` gains an optional field, sent **on finals only** by Tasmee:

```ts
/** Words whose verdict changed since the last final. */
tajweed?: { surah: number; ayah: number; word: number; reason: TajweedReason | null }[];
type TajweedReason = "vowel" | "madd" | "ghunnah" | "qalqalah";
```

- Built from the graded session, not from the window: the window never re-sends
  a settled word, but the engine re-grades an ayah that is read again from its
  start, and a corrected word must clear its note.
- `reason` is set for a HARAKAT word. It is `null` for a word now judged correct
  or wrong, which clears an earlier note.
- After a relocation the new session's words are all new, so re-reading a passage
  properly clears its notes too.
- A final that relocates leaves out the wrong run and every word after it, as the
  window does.
- Finals only, because madd, ghunnah and qalqalah are measured there. Wrong
  harakat could show sooner but would flicker *(our call)*.
- `ok` and `words` are unchanged, so voice search and the quizzes are unaffected.

`word` is Tasmee's 0-based index, and it equals the page's word index: Tasmee
0.8.1's own word table has as many words as the page data in all 6,236 ayahs,
and both join the same four word pairs (2:181, 8:6, 13:37, 37:130). The corpus mapping in
`ondevice-words.ts` is **not** applied to these.

### The last phrase

Today, stopping releases the engine at once and drops the phrase in progress, so
its notes would be lost. The stream handle gains `finish()`:

- It closes the mic, waits for the engine's last final for at most 1.5 s, sends
  that final's `tajweed` only, then releases the engine.
- Words in that final do not move the reveal. That keeps the existing rule that
  stopping never reveals anything.
- Used when recite mode stops or pauses for "Hear the ayah". Leaving the page,
  disarming, or opening Search still stops at once.
- A new recording started during the wait cancels it.
- The silence auto-stop is a stop like any other, so it uses `finish()` too.
- Engines without `finish()` use `stop()`.

### App state

A new hook, `useTajweedNotes`, in `hooks/recite/shared/`, holds
`Map<"sura:aya:wordIndex", reason>` for the session.

- Cleared when a new recording starts and on disarm, like the red words.
- A word the aligner marks missed or wrong shows only that; its note is hidden.
- Which reasons are shown is one constant, so qalqalah can be switched off after
  the device test without touching native code.

## Part 3: on the page

| Slip | Mark | Colour (day / night) |
|---|---|---|
| Wrong or missed word (today) | dotted underline | `#d32f2f` / `#ff6b6b` |
| Wrong harakah | dotted underline | the same red |
| Madd, ghunnah, qalqalah | dotted underline (owner's choice after the phone test) | `#b45309` / `#ffb74d` |

The line style differs as well as the colour, for colour-blind readers. The
glyphs keep their own colours, since the tajweed mushaf uses orange for a madd.
Hidden words never show a mark.

`MushafPage` gets a `tajweedNotes` prop (a set of `sura:aya:position` keys).
Wrong harakat join the existing `mistakes` set.

### The bottom bar

`ReciteMistakeBar` also names notes, with the same "Hear the ayah" button. The
newest slip is shown; if a word mistake and a note arrive together, the word
mistake wins.

| Reason | Arabic | English |
|---|---|---|
| vowel | حركة خاطئة | Wrong harakah |
| madd | المد قصير | Madd too short |
| ghunnah | لم تُسمع الغنة | Ghunnah not heard |
| qalqalah | لم تُسمع القلقلة | Qalqalah not heard |

Each is followed by the existing "في الآية ٥" / "in ayah 5".

## Part 4: review after stopping

- When a recording ends with at least one slip, the bottom bar slot shows
  "٣ ملاحظات" / "3 notes" with a **مراجعة / Review** button and a close button.
  The sheet does not open by itself *(our call)*.
- It appears once `finish()` is done, so the count includes the last phrase.
- With no slips, nothing is shown: silence must not read as "all correct".
- The sheet lists slips in mushaf order, grouped by ayah: the word, what was
  wrong, and a button to hear the ayah. Word mistakes and notes are together,
  with the same colours as the page.
- "Hear the ayah" uses `useHearAyah`, which today is built around a running
  recording (it pauses and resumes the mic). In the review there is no recording,
  so it must only play and never turn the mic on.
- Tapping a row closes the sheet, goes to the page if needed, and flashes the
  ayah. The word is already underlined there.
- A line at the end says: "لا يفحص التطبيق كل أحكام التجويد، وقد تفوته بعض
  الأخطاء." / "The app doesn't check every tajweed rule and may miss some slips."
- The marks and the review last until a new recording or leaving recite mode.
- The sheet's words come from the bundled Quran text, so it works offline and
  for pages no longer loaded.
- It follows the page width cap and the no-scrollbar rule, and works in both
  languages and themes.

## Part 5: setting

`tajweedNotes: boolean` in `AppSettings`, **on** by default *(our call)*, in
Settings → Quran, under the tajweed colours: "ملاحظات التجويد" / "Tajweed notes", with "Shows
madd, ghunnah and qalqalah slips while you recite." It syncs like other settings.

Off hides madd, ghunnah and qalqalah everywhere. Wrong harakat stay: they are
word mistakes.

## Testing

**Automated**
- Kotlin and Swift: note list from graded sessions (new, unchanged, cleared,
  relocation), the rule for signs, and when `expect` is called.
- TypeScript: the adapter passes notes through; `finish()` sends notes and never
  moves the reveal; the notes hook; which mark wins; the bar; the review; the
  setting; quizzes and voice search unchanged.
- Swift only compiles on GitHub (`ios-compile.yml`), so that run must pass.

**On a phone, Part 1:** starting mid-page, repeating an ayah, jumping, crossing
into a new surah with the basmala, a quiz with 1 to 3 hidden words, voice search.

**On a phone, Part 2 onwards:** each slip made on purpose in several ayahs
(harakah, long madd, ghunnah, ikhfa, qalqalah at a stop); a full page read
carefully; stopping without a pause; re-reading an ayah to clear a note.

*(Our call)* A reason ships only if a page read carefully gives at most one false
note of that kind, and slips made on purpose are caught at least sometimes. A
reason that fails is switched off with the constant.

## Also to update

- What's new and `RELEASE-NOTES.md`, with the build that ships it.
- `TODO.md` and `APPLE-TODO.md`: the device checks above.

## Left to the builder

- Component names and file layout for the review sheet.
- How `finish()` is wired inside each native plugin, within the rules above.
