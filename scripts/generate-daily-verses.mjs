/**
 * Build step for the "Verse of the day" widget: copies the Uthmani text of
 * every verse in src/data/dailyVerses.ts out of a Tanzil dump into an asset
 * the widget reads natively (the launcher process has no WebView).
 *
 * Usage:
 *   node scripts/generate-daily-verses.mjs <path-to-quran-uthmani.txt>
 *
 * Input: the same Tanzil file scripts/generate-feeling-verses.mjs takes. Its
 * doc comment has the download link and the options to tick. Use the same
 * file for both, so a verse reads the same on the widget and the Feelings
 * page.
 *
 * Output:
 *   android/app/src/main/assets/daily_verses.json
 *     { notice: [...Tanzil copyright lines], verses: [{ surah, from, to, text }] }
 *
 * `text` joins a range's ayat, each followed by its number in Arabic-Indic
 * digits, the way the Feelings cards show them. Verses are stored in a fixed
 * shuffled order: the widget shows verses[epochDay % length], so neighbours
 * in the list are neighbours in time, and shuffling stops a run of days from
 * walking through one surah.
 *
 * Tanzil's licence allows verbatim copies if its notice stays with the
 * text, so the text is copied byte for byte and the notice goes in the file.
 * The Feelings page already credits Tanzil with a link.
 *
 * Any problem (bad ref, missing verse, ayah 1, which Tanzil prefixes with the
 * basmala) aborts before anything is written.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const INPUT = resolve(ROOT, "src/data/dailyVerses.ts");
const OUTPUT = resolve(ROOT, "android/app/src/main/assets/daily_verses.json");

/** Fixed, so re-running the script on the same list gives the same order. */
const SHUFFLE_SEED = 0x5eed;

function fail(message) {
  console.error(`Aborted, nothing written — ${message}`);
  process.exit(1);
}

const tanzilPath = process.argv[2];
if (!tanzilPath) {
  console.error("Usage: node scripts/generate-daily-verses.mjs <quran-uthmani.txt>");
  process.exit(1);
}

// Tanzil dumps can start with a BOM; strip it so line 1 parses.
const tanzilLines = readFileSync(tanzilPath, "utf8").replace(/^﻿/, "").split(/\r?\n/);
const notice = tanzilLines.filter((l) => l.startsWith("#"));
if (!notice.some((l) => l.includes("Tanzil Quran Text (Uthmani"))) {
  fail(`${tanzilPath} has no Tanzil Uthmani copyright block — wrong file?`);
}
const tanzil = new Map();
for (const line of tanzilLines) {
  const m = /^(\d+)\|(\d+)\|(.+)$/.exec(line);
  if (m) tanzil.set(`${m[1]}:${m[2]}`, m[3]);
}
if (tanzil.size !== 6236) fail(`expected 6236 verses in ${tanzilPath}, found ${tanzil.size}`);

const arabicIndic = (n) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);

const source = readFileSync(INPUT, "utf8");
const list = /DAILY_VERSE_REFS[^=]*=\s*\[([\s\S]*?)\];/.exec(source);
if (!list) fail(`no DAILY_VERSE_REFS array in ${INPUT}`);
// Comments may mention refs in quotes too; strip them before collecting.
const body = list[1].replace(/\/\/.*$/gm, "");
const refs = [...body.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
if (refs.length === 0) fail("DAILY_VERSE_REFS is empty");
if (new Set(refs).size !== refs.length) fail("DAILY_VERSE_REFS has a duplicate ref");

const verses = refs.map((ref) => {
  const m = /^(\d+):(\d+)(?:-(\d+))?$/.exec(ref);
  if (!m) fail(`bad verse ref: ${ref}`);
  const surah = Number(m[1]);
  const from = Number(m[2]);
  const to = m[3] ? Number(m[3]) : from;
  if (to < from) fail(`${ref}: range runs backwards`);
  if (from === 1 && surah !== 1) fail(`${ref}: ayah 1 carries the basmala in Tanzil's text`);
  const parts = [];
  for (let ayah = from; ayah <= to; ayah++) {
    const text = tanzil.get(`${surah}:${ayah}`);
    if (!text?.trim()) fail(`${surah}:${ayah}: not in ${tanzilPath}`);
    parts.push(`${text} (${arabicIndic(ayah)})`);
  }
  return { surah, from, to, text: parts.join(" ") };
});

// mulberry32: tiny, seedable, and stable across Node versions.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = rng(SHUFFLE_SEED);
for (let i = verses.length - 1; i > 0; i--) {
  const j = Math.floor(random() * (i + 1));
  [verses[i], verses[j]] = [verses[j], verses[i]];
}

// One verse per line, so a list change shows up as a readable diff.
const out =
  "{\n" +
  '  "generatedBy": "scripts/generate-daily-verses.mjs from src/data/dailyVerses.ts and the Tanzil Uthmani text. Do not edit.",\n' +
  `  "notice": [\n${notice.map((l) => `    ${JSON.stringify(l)}`).join(",\n")}\n  ],\n` +
  `  "verses": [\n${verses.map((v) => `    ${JSON.stringify(v)}`).join(",\n")}\n  ]\n` +
  "}\n";
JSON.parse(out); // never write a file the widget cannot parse
mkdirSync(dirname(OUTPUT), { recursive: true });
writeFileSync(OUTPUT, out, "utf8");
console.log(`Wrote ${verses.length} verses to ${OUTPUT}`);
