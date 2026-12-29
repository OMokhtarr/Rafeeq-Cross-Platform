# Can added words be heard? Test of 29 December 2026

**Answer: yes, in a quiet place.** Every added word was in what the engine heard,
and careful pages gave no false one. The bar in the design was at most one false
"extra" on a careful page. A word said twice cannot be told from going back, so it
must not count.

## How it was tested

Tasmee 0.8.1 built on a computer from its C sources, run as the app runs it (a
session over known ayahs, told which ayah to expect). The sound came from
everyayah.com: five reciters, one page each (2:6-16, 3:1-9, 36:1-12, 67:1-12,
18:5-15), joined with no gap. Words were cut from the same reciter's voice and put
between two words, or after the last word of an ayah, with an ayah before and after.

What the engine wrote was compared with the text of those ayahs. A stretch that no
part of the text explains, of at least two consonants and four sounds, counted as extra.

## Numbers

| Recitation | Count | Extra words heard |
|---|---|---|
| A word from another ayah, in the middle | 7 | 7 of 7 |
| A word from another ayah, at the end | 6 | 6 of 6 |
| A word said twice | 7 | 7 of 7, 6 of them recognised as a repeat |
| Going back three words after a pause | 6 | 6 of 6, all recognised as a repeat |
| Careful page, studio sound | 5 pages (610 words) | 0 false |
| The same pages with noise (15 dB below the voice) | 5 pages | 0 false |
| The same pages with room echo | 5 pages | 0 false |
| The same pages with another reciter behind (18 dB below) | 5 pages | 0, 0, 2, 8, 12 or so false |

- In 1 of the 13 words from another ayah, the added word resembled its neighbour and
  was taken for a repeat, so it would not be counted: 12 of 13 remain.
- The place is right to the word, but the text heard is often a sound or two off
  (كلاك for ولاك). Show "كلمة زائدة" / "Extra word", never what was heard.
- With another reciter behind, the engine also marks many correct words red today,
  so this is not a new kind of failure.

## What this does not show

- These are professional reciters. A learner's hesitations, "umm", a cough and a
  phone's own microphone were not tested.
- The words were cut and joined, not said by one person in one breath.
- The app's own handling around the engine (finding the place, cutting between
  ayahs) was not part of the test.

The scripts were throwaway and are not in the repository.
