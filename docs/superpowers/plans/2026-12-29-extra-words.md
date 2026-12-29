# Extra words: a short plan

Not started. It follows the test in
[2026-12-29-extra-words-test.md](../specs/2026-12-29-extra-words-test.md) and comes
after the recordings are live and tried on phones.

**Goal:** an added word counts as a mistake: "كلمة زائدة" / "Extra word", placed on
the word before it.

1. **Compare, in one place per platform.** `ExtraWords.kt` and `ExtraWords.swift`:
   from the text of a final and the sounds of the words placed in it, give the
   words after which something was added. A stretch counts from two consonants and
   four sounds. One that resembles the sounds just before or after it by 75% is a
   repeat, and is dropped. The same fixture file tests both.
2. **Send it.** `reciteEvent` gains `extra: { surah, ayah, word }[]`, on finals only.
3. **Show it.** `MarkKind` gains `"extra"`: a mistake in the counters, the review and
   the saved sessions. On the page the word before it is underlined red.
4. **A limit for noisy places.** With more than three on one page, show none: the
   test had this only with another voice nearby.
5. **Try it on a phone before a release:** ten careful pages by a person who is not a
   reciter, with at most one false extra word on each.
