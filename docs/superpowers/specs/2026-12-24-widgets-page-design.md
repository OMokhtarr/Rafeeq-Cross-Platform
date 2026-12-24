# Widgets page and customisable widgets

Approved by the owner in chat, 2026-12-24.

## Why
Only the 4x1 prayer strip can be restyled, and widgets are managed from two
places (Settings, and the Prayer times menu). The owner wants every widget
editable like the first one, from one place.

## What
- Settings has one "Widgets" row, which opens `/widgets`.
- That page lists every widget: verse, Hifz, tracker, azkar, and the prayer
  strip, list and wide forms. Each has Add / Show and, once placed, a gear that
  opens its display settings.
- The Prayer times menu no longer has a widget row.
- iPhone: the page only says how to add a widget. Web: no row.

## Display settings (Android)
- One screen for all widgets (`PrayerWidgetConfigActivity`), stored per widget
  id: background, transparency, text colour, accent colour, text size. The
  12/24-hour choice shows only for widgets that show a clock.
- Also reachable by long-press on Android 12+ (`reconfigurable`). The
  `configure` attribute lives in `xml-v31` only: on older versions it would
  force the screen open whenever a widget is placed.
- A widget nobody customised looks as it did before. Auto colours follow the
  app's theme, or the chosen background where there is one, so text stays
  readable.
- The accent replaces gold. The tracker's green "done" fill stays.
- The verse's size is a maximum: long verses still shrink to fit.
- The preview is the widget's own RemoteViews applied in the screen, so the two
  cannot drift. The strip keeps its hand-painted preview (its deck needs a
  bound service).

## Approaches considered
- One shared screen, look per widget (chosen).
- A screen per widget: the same controls maintained several times.
- One look for all widgets: loses the strip's per-widget choice.

## Not included
Typefaces, iPhone widget customisation.
