# Search by voice

Approved by the owner on 2026-12-24.

**Goal:** in Search, tap a mic, recite any part of a verse, and get that verse. Offline, with the
Tasmee engine the phone apps already ship.

## Behaviour

- A mic button sits in the search box in the Android and iPhone apps. The web has no on-device
  engine, so the button is hidden there.
- Tapping it pauses any playing recitation and shows a listening panel in place of the recents.
- When Tasmee finds the place, the mic closes and the verse shows as one result row. Tapping the
  row opens the results page with the query `sura:aya`. It never opens the mushaf by itself.
- After 30 seconds without a place it stops and offers to try again.
- Leaving the page, sending the app to the background, typing or tapping Stop closes the mic.

## Openings

The isti'adhah is also the end of 16:98, and the basmala is 1:1. A place there is held, not shown:

- a place anywhere else replaces it;
- three correct words of the next verse confirm it (1:2 alone is not enough sooner, because
  "الحمد لله" also opens surahs 6, 18, 34 and 35);
- when listening ends, a held basmala is shown as 1:1. A held isti'adhah is not shown.

## Limits

- Recitation only: a spoken surah name finds nothing.
- Tasmee does not say which verses a shared phrase fits, only that it has no single place yet, and
  the app does not hear about that. The "keep reciting" hint is therefore on a timer (10 seconds).

## Approaches

- **Chosen: use the place Tasmee reports.** No native change.
- Fill the search box with the words heard: Tasmee gives no words before it has the place.
- List every possible verse: needs our own matcher in Kotlin and Swift.

## Parts

- `ondevice.adapter.ts`: events also carry `places`, the ayah and word of each engine word.
- `voice-search-place.ts`: the rules above, as a pure function of those places.
- `useVoiceSearch.ts`: the session (mic, 30-second limit, errors).
- `VoiceSearchPanel.tsx`: the panel. `Search.tsx` wires the button and the result.
