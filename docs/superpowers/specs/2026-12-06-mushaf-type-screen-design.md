# Mushaf Type screen — design

Date: 2026-12-06 · Size: small change

## Intent

The owner wants choosing a mushaf to feel like Tarteel's "Mushaf Type" screen:
you see a real page from each mushaf side by side before picking, instead of
reading two names in a dropdown. Madani 1405 stays the default and comes first.

## What gets built

**Settings → Quran card** (`Settings.tsx`, "القرآن الكريم" section)
- The mushaf dropdown is replaced by a "Mushaf type" row: icon, label, the
  current mushaf's name as the value, a chevron. Tapping it opens the new
  screen. **No preview image in this row** (owner's call).
- The tajweed switch row with its ⓘ (colour guide) stays as it is.

**New screen `/mushaf-settings`**, built like `/playback` and `/tafsir-settings`
(own Ionic route, back button header, `BottomNavBar active="more" fixed`, width
capped by `var(--max-width-mobile, 600px)`, bottom padding for the nav bar).
- Title "Mushaf type", one-line subtitle.
- Horizontal swipeable cards, scroll-snap, the next card peeking; 1405 first,
  then 1421. Each card: name, preview image (page 597) in a frame, a tick
  badge and green frame when selected, a short description, "15 lines · 604
  pages". Tapping a card selects it; page dots under the row.
- Below: a card with the tajweed switch and a "Tajweed rules" row that opens
  the existing `TajweedInfoModal`.
- Selecting saves through the same path Settings uses today (save settings,
  dispatch `rafiq-settings-changed`, `reconcileMushafSelection()`), so the
  viewer, Android Auto and cloud sync follow exactly as now.

**Preview images — 8 static files** (owner picked this over 4 or 2):
2 mushafs × light/dark × tajweed on/off. The preview swaps live with the theme
and with the tajweed switch on the same screen. Made by screenshotting the
app's own renderer on page 597 (shows the 1405/1421 line difference around
At-Tin and Al-Alaq), saved as WebP, roughly 300 KB total. Shipped as static
assets, so the screen works offline.

## Decisions

- **Approach:** new screen (B) chosen over cards inline in the Settings card
  (A) and a card that expands in place (C). Owner preferred a dedicated screen.
- **Existing users keep their choice.** Anyone on 1421 stays on 1421;
  `DEFAULT_MUSHAF` is already `madani_1405_tajweed` for new installs. (My
  default, stated to the owner, not objected to.)
- Only the two Madani mushafs are offered, as today (`MUSHAF_OPTIONS`).

## Non-goals

- No live rendering of pages in the picker (the page loader only fetches the
  selected mushaf; static images were chosen).
- No change to how either mushaf renders in the viewer.

## Left to the builder

- Exact Arabic/English copy for the subtitle and the two descriptions (adapt
  Tarteel's sense: 1405 = the original, widely used layout; 1421 = the newer
  edition with revised line breaks and verse positions).
- The `settings.mushaf` page tour points at the old dropdown
  (`settings.mushaf.select`); retarget it to the new row, keep its copy
  accurate. The What's new `mushaf1405` entry routes to `/settings` with that
  tour — keep that working.
- Tests: Settings row navigates; new screen selects/saves and preview src
  follows theme + tajweed.

## As built (2026-12-06)

- Selected card: a thicker **gold** border plus a green-filled tick, not a
  green frame — the app's rule is green only as a fill, never an outline.
- Preview images: 600 px wide, about 95 KB each, **about 780 KB** for all 8
  (not ~300 KB). Lower WebP quality only reached ~600 KB; narrower images
  would blur on 2× screens.
- Re-capture with `scripts/capture-mushaf-previews.js` against `npm start`.
  The token broker only allows the app's origin, so the script fetches its
  calls outside the page and adds a localhost CORS header.
- Settings re-reads the store when it comes back into view, and a saved
  change is no longer treated as pending, so values set on this screen win.
- The screen scrolls to the chosen card on `ionViewDidEnter`; before that
  the rail has no size and the scroll is ignored.
- Open: whether existing 1421 users should be moved to 1405 (they keep 1421).
- Verified in Chromium on localhost (390 px and 1024 px, Arabic and English,
  day and night), not yet on an Android build.
