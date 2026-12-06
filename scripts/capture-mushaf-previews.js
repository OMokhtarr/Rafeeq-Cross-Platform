// Captures page 597 of each mushaf (theme x tajweed) from a running dev server
// (`npm start`) into public/images/mushaf-preview/*.webp, for the Mushaf type
// screen. Usage: node scripts/capture-mushaf-previews.js <repoRoot> [port] [pngDir]
// Needs a Playwright Chromium (CHROME_PATH overrides the one it looks for).
// The broker only allows the app's origin, so its calls are fetched outside
// the page and given a CORS header for localhost; the reachability HEAD probe
// is answered locally.
const path = require("path");
const root = process.argv[2];
const port = process.argv[3] || "3123";
const { chromium } = require(path.join(root, "node_modules", "playwright"));
const sharp = require(path.join(root, "node_modules", "sharp"));

const OUT = path.join(root, "public", "images", "mushaf-preview");
const TOURS = ["home","viewer","viewer.verseSheet","viewer.playbackSheet","viewer.playbackBar","viewer.reciteBar","viewer.reciteReveal","viewer.reveal","viewer.listen","viewer.listenSheet","viewer.landscape","viewer.similar","viewer.similarSheet","settings","settings.mushaf","settings.fasting","mushafType"];
const RELEASES = ["prayerAlarms","feelings","accountSync","hijriCalendar","playbackRepeat","landscapeReading","similarVerses","mushaf1405","hifzStreakCare","fastingReminders","quizCrossSurah","mushafType"];

const combos = [];
for (const [kind, layout] of [["madani_1405_tajweed", "1405"], ["qpc_v4_tajweed", "1421"]])
  for (const theme of ["night", "day"])
    for (const tajweed of [true, false]) combos.push({ kind, layout, theme, tajweed });

(async () => {
  require("fs").mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || process.env.LOCALAPPDATA + "/ms-playwright/chromium-1234/chrome-win64/chrome.exe" });
  for (const c of combos) {
    const ctx = await browser.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2 });
    await ctx.addInitScript((c) => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("rafiq_settings_v1", JSON.stringify({ mushaf: c.kind, showTajweedColors: c.tajweed }));
      localStorage.setItem("rafiq_theme_v1", c.theme);
      localStorage.setItem("rafiq_lang_v1", "ar");
      localStorage.setItem("rafiq_onboarding_v1", JSON.stringify({ welcomeDone: true, seenTours: c.tours, seenReleases: c.releases }));
    }, { ...c, tours: TOURS, releases: RELEASES });
    const page = await ctx.newPage();
    const ORIGIN = `http://localhost:${port}`;
    const cors = { "access-control-allow-origin": ORIGIN, "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,HEAD,OPTIONS", "access-control-allow-credentials": "true" };
    await page.route("**/*", async (r) => {
      const req = r.request();
      const url = req.url();
      if (url.startsWith(ORIGIN)) return r.continue();
      if (req.method() === "HEAD" || req.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
      try {
        const res = await r.fetch();
        return r.fulfill({ response: res, headers: { ...res.headers(), ...cors } });
      } catch (e) { return r.abort(); }
    });
    await page.goto(`http://localhost:${port}/viewer?page=597`);
    const lines = page.locator(".mushaf-line");
    await lines.first().waitFor({ timeout: 90000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(2500);
    // The page body: the nearest ancestor holding every line.
    const handle = await page.evaluateHandle(() => {
      const first = document.querySelector(".mushaf-line");
      let el = first.parentElement;
      const n = document.querySelectorAll(".mushaf-line").length;
      while (el && el.querySelectorAll(".mushaf-line").length < n) el = el.parentElement;
      // Climb to the element that also holds the surah banners.
      while (el && !el.querySelector(".mushaf-surah-header")) el = el.parentElement;
      return el;
    });
    const png = await handle.asElement().screenshot();
    const name = `${c.layout}-${c.theme}-${c.tajweed ? "tajweed" : "plain"}`;
    await sharp(png).resize({ width: 600 }).webp({ quality: 80 }).toFile(path.join(OUT, name + ".webp"));
    if (process.argv[4]) await sharp(png).resize({ width: 600 }).png().toFile(path.join(process.argv[4], name + ".png"));
    const first = await lines.first().innerText().catch(() => "");
    console.log(name, (await lines.count()) + " lines", "first line:", first.length);
    await ctx.close();
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
