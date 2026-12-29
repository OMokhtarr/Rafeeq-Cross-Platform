# Recite Mode: recordings, separate counters, pill bars

Date: 2026-12-29. Status: **approved by the owner 2026-12-29**, except
"Leaving the app", which was added after and approved the same day. Built.

## Intent

The reciter wants to hear themselves again and find out what they said wrong,
with word mistakes and tajweed slips told apart, both while reciting and later.

Decided by the owner (2026-12-29):

- Recite Mode records the session, and it can be played again.
- **Mistake** = letters or words not recited, or extra. **Tajweed** = a wrong or
  missing harakah, madd, ghunnah, qalqalah. Each has its own icon and counter.
- The review shows a list **and** the mushaf.
- The app asks whether to save. The number of saved sessions has a limit.
- The normal top and bottom bars keep their look. The one swap: while Recite Mode
  is on, a saved recitations button takes the bookmark's place. When reciting
  starts, the bars give way to pill bars.
- Saved recitations open from that button, and have nothing to do with the Hifz
  page.
- Nothing opens on top of the ayahs in the mushaf view.
- While reciting, the page keeps its details: surah, juz and hizb on top, the
  page number at the bottom in its own corner (right on odd pages, left on even).

Items marked *(our call)* were chosen while writing this and can be changed.

## Goals

- Every session can be replayed right after stopping, ayah by ayah.
- From any slip: hear yourself, then hear the reciter.
- The page number is always visible while reciting, also after tapping the page.
- Same behaviour on Android and iPhone, offline.

## Non-goals

- Uploading, syncing, sharing or exporting recordings.
- Recording in quizzes or voice search.
- Recording on the web, where Tasmee does not run.
- Jumping to the exact word in the sound. The engine's timing is good for an
  ayah, not for one word.
- Changing how the normal bars look, or any other page's bars.

## Anti-goals

- The Quran text moving or shrinking when reciting starts, stops, or on a tap.
- A recording leaving the phone, including through the phone's own backup.
- Recording trouble interrupting a recitation.
- A recording deleted without the reciter knowing.

## Approaches considered

1. **List and mushaf together** (*picked by the owner*). The review opens as a
   list by ayah; one tap shows the same slips on the page. Most to build.
2. **List only.** Quickest, but loses where the slip sits on the page.
3. **Mushaf only.** Keeps the place, but slips must be found by turning pages.

How to record *(our call)*: through `TasmeeRecording`, which the engine already
offers on both platforms. A second microphone reader would compete with the
engine for the microphone.

## Screens

The mockups are the reference for layout: open
`2026-12-29-recite-recordings-screens.html` (beside this file) in a browser. Eleven
screens, night theme. Icons and slips there are drafts and made-up examples.

### Bars while reciting

"Reciting" here means `status === "recording"`, including while listening is
paused. Before that, with Recite Mode on (`armed`, after pressing and holding the button),
the bars look as they do today, except that the saved recitations button replaces
`.bookmark-button`. It is the same size, in the same place, and stays on narrow
phones where the bookmark is hidden. The bookmark returns when Recite Mode ends.
Where recording is not possible (the web), the bookmark stays.

```
 آل عمران                    جزء ٣ • حزب ٦     page strip
(mic 0:38  أيامًا معدودات      eye  <  << )     top pill
              ... page ...
 ٥٣  ( x ٢   ~ ٢ | كلمة خاطئة، الآية ٢٤  > )    odd page
 ( x ٢   ~ ٢ | كلمة خاطئة، الآية ٢٤  > )  ٥٤    even page
```

(The last two lines are drawn right to left: 53 is at the right edge, 54 at the
left.)

- **They fit in space the page already keeps free.** Above the first line there
  are 80px: the 64px band of `.mushaf-content` and 16px of `.mushaf-page`
  padding. The strip takes the first 24px, moved up about 10px from today, and
  the top pill 44px below it. No padding may change.
- **Top pill:** the same controls as today's recording bar.
- **Bottom pill:** the mistake counter, the tajweed counter, the latest slip with
  its ayah, and the green button that plays that ayah by the reciter. Without a
  slip it says "ابدأ التلاوة" / "Start reciting" until the place is found, then
  "لا أخطاء حتى الآن" / "No slips noticed so far", and has no button.
- **Page number:** today's `.page-edge-bottom`, in its corner by page parity. The
  pill leaves 56px free on that side, using physical left and right. When the
  page turns, both switch sides.
- **Bottom nav:** hidden until reciting stops.
- **Tapping the page** hides only the top pill. The strip, page number and
  counters stay.
- Pills: fully round ends, thin gold border, the toolbar's own background colour
  slightly raised, in both themes. Bars cross-fade in 0.2s, or switch at once
  with reduced motion.
- Landscape: the pills stay pinned to the screen. The strip and page number
  scroll with the page as today, so the bottom pill uses the full width there.
- The close button of today's mistake bar goes away: the pill stays, and a new
  slip replaces the old one *(our call)*.

### Counters

- They count the slips that stand now, the same ones the review will list, one
  per word. Reading a word again correctly lowers the count, as its underline
  also clears.
- A word mistake is counted once it has stood for 600 ms, the rule
  `useLatestMistake` already uses, so the number does not flicker.
- A word that is both counts as a mistake only.
- At zero a counter is dimmed. No tick and no score: the app cannot check
  everything.
- Both have a spoken label, such as "٢ أخطاء" and "٢ ملاحظات تجويد". Icon shape
  differs as well as colour.

### After stopping

- The review opens by itself, replacing today's "3 notes" bar *(our call)*. It
  opens when at least one ayah was placed. Otherwise the recording is deleted
  and nothing opens.
- That goes for every stop, the silence auto-stop too. The exception is a stop
  because something else opened, such as Search: then the "Not saved" pill below
  waits on the page instead.
- **Top pill:** back, the range ("آل عمران ٢٣–٢٥"; across surahs, first and last),
  both counts, and a book icon for the mushaf.
- **Player:** play, a bar with a mark per slip in its colour, and the length.
- **List:** slips by ayah in mushaf order. Each ayah has "استمع لتلاوتي" / "Hear
  me" and "استمع للقارئ" / "Hear the reciter". Only one sound plays at a time.
- With no slips it says "لم يلاحظ التطبيق أخطاء" / "The app noticed no slips".
  The existing line about what the app does not check always stays at the end.
- **"حفظ التسميع؟" / "Save this recitation?"** with لا / No and حفظ / Save:
  - Save: the pill says "حُفظ" / "Saved" with a link to the saved list.
  - No: the pill goes. The sound still plays until the review is closed, and is
    then deleted.
  - Back without answering: the review can be reopened from a pill on the page.
    The recording is deleted when a new recording starts or Recite Mode ends
    *(our call)*. That pill says "لم يُحفظ" / "Not saved".
- **The limit is 10** *(our call)*. Saving an eleventh names the oldest one and
  asks: go back, or delete the oldest and save.

### On the mushaf

- The book icon shows the page with every slip underlined, the strip and the page
  number, plus a player pill at the bottom. The ayah being heard is lit and pages
  turn with it.
- Tapping a word in the list, or an underlined word on the page, outlines it. The
  bottom pill then shows that slip in place of the player: its icon, what was
  wrong, its ayah, "تلاوتي" / "Me" and "القارئ" / "Reciter". It stays in the band
  beside the page number, so **no ayah is covered**.
- Tapping the word again, or an empty part of the page, brings the player back.
- Back returns to the list where it was.

### Saved recitations

- A normal page (`/saved-recitations`) with the normal bottom nav on the Quran tab.
  It opens from the button that replaces the bookmark in Recite Mode, and from the
  link after saving. Back returns to the mushaf page, with Recite Mode still on.
- Newest first: range, date, length, both counts, and a bin that asks first. The
  title shows "٤ من ١٠" / "4 of 10".
- Tapping one opens the same review, without the save question.
- Empty: "بعد التسميع يمكنك حفظ تلاوتك لتجدها هنا." / "After reciting, you can save
  your recitation and find it here."

## Recording

### Native, both platforms

- `start` gains `record?: "new" | "continue"`, used only by Recite Mode with
  Tasmee. `"new"` creates one `TasmeeRecording` in the cache folder; it is set on the
  engine **before** `engine.start()`.
- "Hear the ayah" stops the run and starts another, with a new engine. The same
  `TasmeeRecording` object is set on it, so one session is one file. That is
  `"continue"`. The reciter's voice is not
  recorded, as the microphone is off then.
- `reciteEvent` gains `at?: number`, the milliseconds into the recording, from
  `eventSample`, read inside the engine's own callback. A stalled session, a
  relocation and the retry after a busy microphone keep the same file.
- `finishRecording()` closes the file after the last final and turns it into AAC
  (`.m4a`, mono, about 32 kbps, about 0.24 MB a minute) off the main thread. It
  returns `{ id, durationMs }`. If encoding fails, a WAV file is used instead.
- `saveRecording(id, details)`, `listRecordings()`, `deleteRecording(id)`,
  `discardRecording()` and `recordingPath(id)`. File handling is native so that
  sound and details are always written and deleted together.
- If the file cannot be created or the disk is full, the recitation goes on. The
  review opens with what was recorded, or says "لم يُسجَّل الصوت" / "The sound was
  not recorded" and offers no save.
- An engine error ends the session as today. What was recorded until then is reviewed.
  A call pauses it, see "Leaving the app".
- Files left by a crash are deleted when the plugin next loads.

### Leaving the app

Reciting cannot go on outside the app. Before this, iPhone ended the session at
once, and Android gives an app out of sight only silence, so the session ended
after 20 seconds without a voice.

- Leaving the app or locking the phone **pauses** the session. Coming back turns
  the microphone on again with the start sound, in the same session and file.
- After more than 10 minutes away, coming back ends the session and opens the
  review.
- On iPhone a call pauses it too, also with the app in sight, and it goes on when
  the call is over. On Android a call puts the app out of sight.
- An ayah of the reciter that plays when the app is left plays to its end. The
  microphone turns on again only on return.
- If the phone closes the app meanwhile, the unsaved recording is lost.

Listening on while the app is out of sight is not part of this. Android would need
a microphone service with a permanent notification, a new permission, and a Play
Console declaration with a video. On iPhone the page's own code may be suspended
out of sight, so following the ayahs would have to move into Swift.

### Where it is kept

| | Before saving | Saved |
|---|---|---|
| Android | cache folder | `noBackupFilesDir/recitations/` |
| iPhone | caches folder | Application Support, excluded from backup |

This matters: Android backs up app files to Google Drive (`allowBackup` is on),
so the normal files folder would send recordings off the phone.

They are also left out of the app's backup file and sync. Deleting the account
does not touch them. Uninstalling the app does.

### What is saved with the sound

```ts
interface SavedRecitation {
  version: 1;
  id: string;
  recordedAt: string;            // ISO
  durationMs: number;
  from: { sura: number; aya: number };
  to: { sura: number; aya: number };
  slips: { key: string; kind: SlipKind }[];   // key = "sura:aya:wordIndex"
  ayahs: { sura: number; aya: number; startMs: number; endMs: number }[];
}
```

Word keys do not depend on the mushaf type, so changing it later is safe.

### Finding an ayah in the sound

- An ayah starts when the previous ayah's last word was placed, or at the first
  sound for the first ayah, and ends when its own last word was placed. Add about
  half a second before and one second after. Words are placed a little after they
  are said, so tune both numbers on a phone.
- An ayah read again keeps its newest reading, because re-reading also clears its
  slips.
- An ayah that was skipped entirely has no sound: its "Hear me" is not shown.
- After a jump, an ayah starts no earlier than the last word placed before it.

## Harakah becomes tajweed

- `vowel` moves from red to orange: `isTajweedNote`, `slipClass`,
  `notePositionKeys` and `visibleNotes`, with their tests. This replaces the
  choice in `2026-12-27-tajweed-notes-design.md`.
- The "Tajweed notes" setting now covers harakat too. Off hides all tajweed marks
  and the tajweed counter *(our call)*. Its description must name harakat.
- Quizzes do not change.

## Extra words

Today an added word is dropped before the app sees it. Before building this,
test on recordings with words added on purpose, and on careful recitations,
whether it can be told apart from noise and repetition. Ship it only if a careful
page gives at most one false "extra". Otherwise the release goes out without it,
and extra words stay uncounted. If it ships, its label is "كلمة زائدة" / "Extra
word", placed on the word before it.

## Privacy

The live policy says the app does not record your voice to a file and keeps no
audio. That stops being true, so **these go live before the release does**:

- `privacy.html` and `privacy-ar.html` (branch `gh-pages`): section 2, the
  "nothing left to delete" sentence, and the list of what stays on the device.
  New meaning: the session is recorded on the phone so you can hear it; it is
  deleted unless you save it; saved ones stay on the phone until you delete them;
  none is sent anywhere.
- `PLAY-CONSOLE-PREP.md`: the "live-only and never stored" commitment.
- `Info.plist`: the microphone text must mention recording.
- The first time Recite Mode records, a short note says so: "يُسجَّل تسميعك على
  هاتفك لتستمع إليه بعد التلاوة، ولا يُرسل إلى أي مكان." / "Your recitation is
  recorded on your phone so you can hear it afterwards. It isn't sent anywhere."
  *(our call)*

"Your voice never leaves the phone" in the store listings stays true.
The iPhone version now in review (1.1.2) is not affected. This ships in a later one.

## Order of work

1. Harakah as tajweed, and the two counters.
2. Pill bars with the page strip and page number.
3. Recording on Android and iPhone, and hearing yourself in the review.
4. Saving, the limit, and the saved page.
5. The mushaf view of a review.
6. The extra words test, and the feature if it passes.
7. Legal pages, tours, What's new, release notes.

Parts 1 and 2 can ship alone. Part 3 must not ship before the legal pages.

## Testing

**Automated**
- TypeScript: what each counter counts, including corrections and words that are
  both; ayah times from events, with jumps, repeats and pauses; the save, no and
  back paths; the limit; page number side by parity; nothing recorded in quizzes
  or voice search.
- Kotlin and Swift: one file across a pause; save and delete leave nothing
  behind; a failed file never stops the engine; cleanup after a crash.
- Swift compiles only on GitHub, so `ios-compile.yml` must pass.
- The first line's position is the same before, during and after reciting.

**On a phone**
- "Hear me" on ten slips starts at or just before the right ayah.
- A 20-minute session: size, time to prepare the sound, and no slowdown.
- A call during reciting, a full disk, and closing the app during reciting.
- Leaving the app and locking the phone for 10 seconds and for 11 minutes.
- The bookmark comes back every way Recite Mode can end.
- Both themes, both languages, odd and even pages, a small phone, landscape.
- Phones 360px wide or less have less free space above the page, and today's bar
  may already cover the first line there. If the pill does, keep the normal 80px
  on those phones while reciting.

## Also to update

- Page tours: the recording bar's targets move, the `viewer.nav` target (the
  bookmark button) is missing in Recite Mode, and the counters, the review and the
  saved recitations button need steps.
- What's new and `RELEASE-NOTES.md` with the build that ships it (next is 35).

## Left to the builder

- Names, file layout, and whether the list review reuses `ReciteReviewSheet`.
- How the review and the mushaf view share one player.
- Final icons, within the "shape and colour differ" rule.
- The two tuning numbers for ayah times.
