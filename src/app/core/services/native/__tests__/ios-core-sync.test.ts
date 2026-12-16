/**
 * The iPhone's shared Swift package (ios/App/RafeeqCore) repeats some of what
 * Android and the web code hold: the surah names, the widgets' wording, and
 * the prayer times. These hold the copies together. Its own Swift tests then
 * check the Swift engine against the fixture written here.
 *
 * After a deliberate change to prayer-engine.ts, rewrite the fixture with
 * UPDATE_IOS_FIXTURE=1.
 */
import fs from "fs";
import path from "path";
import { timesFor } from "../../prayer/prayer-engine";

const at = (file: string) => path.join(process.cwd(), file);
const read = (file: string) => fs.readFileSync(at(file), "utf8");

const SWIFT = "ios/App/RafeeqCore/Sources/RafeeqCore";
const FIXTURE = "ios/App/RafeeqCore/Tests/RafeeqCoreTests/prayer-times.json";

const quoted = (block: string) => Array.from(block.matchAll(/"([^"]*)"/g), (m) => m[1]);

it("has the app's surah names", () => {
  const web = read("src/app/core/services/data/metadata.service.ts");
  const swift = read(`${SWIFT}/SurahNames.swift`);
  for (const [ts, name] of [["SURAH_NAMES_AR", "arabic"], ["SURAH_NAMES_EN", "english"]]) {
    const expected = quoted(web.match(new RegExp(`const ${ts}[^=]*= \\[([^\\]]*)\\]`))![1]);
    expect(expected).toHaveLength(115);
    expect(quoted(swift.match(new RegExp(`let ${name}: \\[String\\] = \\[([^\\]]*)\\]`))![1])).toEqual(expected);
  }
});

it("has Android's widget wording", () => {
  const swift = read(`${SWIFT}/WidgetText.swift`);
  const cases = Array.from(swift.matchAll(/case (\w+) = "(\w+)"/g));
  expect(cases.length).toBeGreaterThan(40);
  const android = (values: string, name: string) =>
    read(`android/app/src/main/res/${values}/strings.xml`)
      .match(new RegExp(`name="${name}">([^<]*)<`))?.[1]
      .replace(/\\'/g, "'")
      .replace(/%\d\$s/g, "%@");
  for (const [, swiftName, androidName] of cases) {
    const entry = swift.match(new RegExp(`\\.${swiftName}: \\("([^"]*)", "([^"]*)"\\)`));
    expect([androidName, entry?.[1], entry?.[2]]).toEqual([
      androidName,
      android("values", androidName),
      android("values-ar", androidName),
    ]);
  }
});

it("has the web engine's prayer times in its fixture", () => {
  const cities: [string, number, number, string, string][] = [
    ["Cairo", 30.0444, 31.2357, "egyptian", "shafi"],
    ["Makkah", 21.4225, 39.8262, "umm_al_qura", "shafi"],
    ["London", 51.5074, -0.1278, "moon_sighting_committee", "hanafi"],
    ["Oslo", 59.9139, 10.7522, "egyptian", "shafi"],
    ["Istanbul", 41.0082, 28.9784, "muslim_world_league", "shafi"],
    ["New York", 40.7128, -74.006, "north_america", "shafi"],
    ["Karachi", 24.8607, 67.0011, "karachi", "hanafi"],
    ["Dubai", 25.2048, 55.2708, "dubai", "shafi"],
    ["Doha", 25.2854, 51.531, "qatar", "shafi"],
    ["Kuwait", 29.3759, 47.9774, "kuwait", "shafi"],
    ["Singapore", 1.3521, 103.8198, "singapore", "shafi"],
    ["Cape Town", -33.9249, 18.4241, "muslim_world_league", "shafi"],
  ];
  const dates = ["2026-12-16", "2027-03-20", "2027-06-21", "2027-09-23"];
  const cases = cities.flatMap(([city, lat, lng, method, madhab]) =>
    dates.map((date) => {
      const [y, m, d] = date.split("-").map(Number);
      const times = timesFor(lat, lng, new Date(y, m - 1, d, 12), method, madhab);
      return {
        city, lat, lng, method, madhab, date,
        times: Object.fromEntries(
          Object.entries(times).map(([key, time]) => [key, time.toISOString().replace(/\.\d+Z$/, "Z")]),
        ),
      };
    }),
  );
  if (process.env.UPDATE_IOS_FIXTURE) fs.writeFileSync(at(FIXTURE), `${JSON.stringify(cases, null, 1)}\n`);
  expect(JSON.parse(read(FIXTURE))).toEqual(cases);
});

it("has Android's verse counts and page starts", () => {
  const swift = read(`${SWIFT}/QuranLayout.swift`);
  const kotlin = read("android/app/src/main/java/com/rafeeq/quranquiz/auto/RafeeqAudioUrls.kt");
  const numbers = (text: string, table: RegExp) => (text.match(table)![1].match(/\d+/g) ?? []).map(Number);
  // PAGE_STARTS in Kotlin is held to the web's table by page-starts.test.ts.
  for (const [kt, name] of [["PAGE_STARTS", "pageStarts"], ["PAGE_STARTS_1405_OVERRIDES", "pageStarts1405"]]) {
    const expected = numbers(kotlin, new RegExp(`${kt}: IntArray = intArrayOf\\(([^)]*)\\)`));
    expect(numbers(swift, new RegExp(`let ${name}: \\[Int\\] = \\[([^\\]]*)\\]`))).toEqual(expected);
  }
  const counts = Array.from(
    kotlin.match(/SURAH_VERSE_COUNTS: Map<Int, Int> = mapOf\(([\s\S]*?)\n {4}\)/)![1].matchAll(/\d+ to (\d+)/g),
    (m) => Number(m[1]),
  );
  expect(counts).toHaveLength(114);
  expect(numbers(swift, /let verseCounts: \[Int\] = \[([^\]]*)\]/)).toEqual([0, ...counts]);
});

it("plays every reciter Android plays, from the same address", () => {
  const kotlin = read("android/app/src/main/java/com/rafeeq/quranquiz/auto/RafeeqAudioUrls.kt");
  const android = Object.fromEntries(
    Array.from(kotlin.matchAll(/^ {8}"([\w-]+)" to "([^"]+)"/gm), ([, name, address]) => {
      const full = address.replace("$QF_BASE", "https://verses.quran.foundation");
      return [name, full.includes("SSSAAA") ? full : `${full}/SSSAAA.mp3`];
    }),
  );
  expect(Object.keys(android).length).toBeGreaterThan(20);

  const source = read(`${SWIFT}/Reciter.swift`);
  const ios: Record<string, string> = {};
  const names: Record<string, string> = {};
  const inCar: string[] = [];
  for (const [, id, name, aliases, address, rest] of Array.from(
    source.matchAll(/Reciter\("(\d+)", "([^"]+)", \[([^\]]*)\],\s*"([^"]+)"([^)]*)\)/g),
  )) {
    const full = address
      .replace("\\(host)", "https://verses.quran.foundation")
      .replace("\\(mirror)", "https://mirrors.quranicaudio.com/everyayah");
    for (const key of [id, ...quoted(aliases)]) ios[key] = full;
    names[id] = name;
    if (!rest.includes("inCar: false")) inCar.push(name);
  }
  expect(ios).toEqual(android);

  // The car lists them as Android Auto does, and cards name them as the app does.
  const defaults = read("android/app/src/main/java/com/rafeeq/quranquiz/auto/RafeeqContentDefaults.kt");
  expect(inCar).toEqual(Array.from(defaults.matchAll(/ReciterItem\("[\w-]+", "([^"]+)"\)/g), (m) => m[1]));
  const web = read("src/app/core/context/PlaybackContext.tsx");
  for (const [id, name] of Object.entries(names)) expect(web).toContain(`"${id}": "${name}"`);
});
