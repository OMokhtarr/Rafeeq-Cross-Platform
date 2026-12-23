/**
 * QPC V4 Tajweed page-font loader.
 *
 * The Madani Mushaf is rendered with one font per page (p1…p604). Each
 * font ships only the glyphs that appear on its own page, so the page n
 * text MUST be drawn with the page n font — no other font will display
 * the right glyphs.
 *
 * V4 fonts are COLRv1 color fonts that carry tajweed coloring via OpenType
 * palettes. They are served as woff2 from `verses.quran.foundation`, which
 * is the official Quran Foundation CDN.
 *
 * The bismillah strip on non-Fatihah surah starts has no V4-equivalent
 * font — V4 only ships per-page fonts. We continue to use the legacy V1
 * `QCF_BSML.TTF` from jsDelivr for that strip; it renders monochrome but
 * matches the visual fidelity of the printed Mushaf bismillah row.
 *
 * Strategy:
 *   1. If the page's woff2 is already in IDB, read it and inject @font-face.
 *   2. Otherwise fetch from the V4 CDN, store in IDB, then inject.
 *   3. Track which page fonts are already injected on the document so we
 *      don't re-add the same @font-face rule.
 *
 * IDB records carry a `cacheVersion` field — bumping `FONT_CACHE_VERSION`
 * silently evicts blobs from older formats without a DB schema change.
 */

import { idb } from "../storage/idb.service";
import { isStale } from "../sync/cache-freshness";

const V4_CDN_BASE =
  "https://verses.quran.foundation/fonts/quran/hafs/v4/colrv1/woff2";
const BISMILLAH_CDN_URL =
  "https://cdn.jsdelivr.net/gh/quran/quran.com-images@master/res/fonts/QCF_BSML.TTF";

const FONT_CACHE_VERSION = "v4-colrv1";

const injected = new Set<number>();
let bismillahInjected = false;
const inflight = new Map<number, Promise<void>>();

export function fontFamilyForPage(page: number): string {
  return `QPC_V4_P${pad3(page)}`;
}

/**
 * Named palettes for a given page, suitable for the CSS `font-palette`
 * property. V4 fonts ship two built-in palettes (0 = light, 1 = dark);
 * we additionally synthesize a "mono" palette per page that overrides
 * every ink slot to the active text color when the user disables tajweed
 * coloring in Settings. The two "glow" variants recolour every ink slot
 * green for the recite-mode glow overlay.
 */
export function paletteNameForPage(
  page: number,
  variant: "day" | "night" | "mono" | "glow-day" | "glow-night",
): string {
  const suffix =
    variant === "night"
      ? "dark"
      : variant === "mono"
      ? "mono"
      : variant === "glow-day"
      ? "glow-light"
      : variant === "glow-night"
      ? "glow-dark"
      : "light";
  return `--tw-P${pad3(page)}-${suffix}`;
}

export const BISMILLAH_FONT_FAMILY = "QPC_BSML";

interface CachedFont {
  page: number;
  blob: Blob;
  cacheVersion?: string;
  /**
   * Epoch ms of the last successful fetch.
   *
   * QF confirmed on 2026-09-14 that the V4 fonts are not carried by Content
   * Sync and stay cached under the express permission of 2026-08-21, on the
   * condition that they are re-fetched at least every 7 days
   * (docs/licensing-decisions.md §1a). Fonts cached before this shipped have
   * no timestamp and are treated as due a refresh.
   */
  fetchedAt?: number;
}

/**
 * Ensure the QPC V4 font for a given Madani page is loaded into the
 * document. Resolves once the @font-face is registered AND the FontFaceSet
 * reports the font is ready to render.
 */
export async function ensurePageFont(page: number): Promise<void> {
  if (injected.has(page)) return;
  const pending = inflight.get(page);
  if (pending) return pending;

  const work = (async () => {
    const blob = await loadOrFetchFont(page);
    const family = fontFamilyForPage(page);
    await injectFontFace(family, blob);
    injectPalettesForPage(page, family);
    injected.add(page);
  })();

  inflight.set(page, work);
  try {
    await work;
  } finally {
    inflight.delete(page);
  }
}

export async function ensureBismillahFont(): Promise<void> {
  if (bismillahInjected) return;
  const blob = await loadOrFetchSingleFont(BISMILLAH_FONT);
  await injectFontFace(BISMILLAH_FONT_FAMILY, blob);
  bismillahInjected = true;
}

/**
 * Fonts this app no longer draws with, still cached by older versions: the
 * Uthmanic Hafs Unicode font (slot -1) the Madani 1405 Mushaf used before it
 * moved to the V4 glyphs. Dropped rather than left to age, since cached QF
 * fonts owe a re-fetch every 7 days (docs/licensing-decisions.md §1a).
 */
const RETIRED_FONT_SLOTS = [-1];

export async function forgetRetiredFonts(): Promise<void> {
  await Promise.all(
    RETIRED_FONT_SLOTS.map((slot) => idb.delete("fonts", slot).catch(() => {})),
  );
}

/**
 * Surah-name banner font.
 *
 * Unlike the page and bismillah fonts this one is bundled with the app
 * (public/fonts, declared as @font-face in MushafPage.css), so there is
 * nothing to fetch or cache — we only wait for the browser to finish loading
 * the face. Without that wait the header would paint its raw glyph-selector
 * digits ("081") for a frame before the ornament swaps in.
 */
export const SURAH_NAMES_FONT_FAMILY = "SurahNames";

export async function ensureSurahNamesFont(): Promise<boolean> {
  if (typeof document === "undefined" || !document.fonts) return false;
  try {
    // Any size works; the font has a single weight/style.
    const faces = await document.fonts.load(
      `16px "${SURAH_NAMES_FONT_FAMILY}"`,
    );
    return faces.length > 0;
  } catch {
    // Reported, never thrown: the mushaf header goes on with its digits
    // visible, and the surah picker keeps its plain-text names.
    return false;
  }
}

/**
 * A font that is not per-page, cached in the `fonts` store under a reserved
 * slot (no real page uses 0 or below).
 */
interface SingleFont {
  label: string;
  url: string;
  slot: number;
  cacheVersion: string;
}

const BISMILLAH_FONT: SingleFont = {
  label: "bismillah",
  url: BISMILLAH_CDN_URL,
  slot: 0,
  cacheVersion: FONT_CACHE_VERSION,
};

async function loadOrFetchSingleFont(font: SingleFont): Promise<Blob> {
  const cached = await idb.get<CachedFont>("fonts", font.slot);
  if (cached?.blob && cached.cacheVersion === font.cacheVersion) {
    // Same refresh duty as the page fonts — QF's answer covers these too
    // (docs/licensing-decisions.md §1a, point 3).
    if (isStale(cached.fetchedAt)) refreshSingleFontInBackground(font);
    return cached.blob;
  }
  return fetchAndCacheSingleFont(font);
}

async function fetchAndCacheSingleFont(font: SingleFont): Promise<Blob> {
  const res = await fetch(font.url);
  if (!res.ok) throw new Error(`${font.label} font: HTTP ${res.status}`);
  const blob = await res.blob();
  idb
    .put("fonts", {
      page: font.slot,
      blob,
      cacheVersion: font.cacheVersion,
      fetchedAt: Date.now(),
    })
    .catch(() => {});
  return blob;
}

const refreshingSingleFonts = new Set<number>();

function refreshSingleFontInBackground(font: SingleFont): void {
  if (refreshingSingleFonts.has(font.slot)) return;
  refreshingSingleFonts.add(font.slot);
  fetchAndCacheSingleFont(font)
    .catch(() => {})
    .finally(() => refreshingSingleFonts.delete(font.slot));
}

// ─── Internals ────────────────────────────────────────────────────────────────

async function loadOrFetchFont(page: number): Promise<Blob> {
  const cached = await idb.get<CachedFont>("fonts", page);
  if (cached?.blob && cached.cacheVersion === FONT_CACHE_VERSION) {
    // Serve the cached blob immediately — a font is either correct or it is
    // not, and rendering must never wait on a refresh. The re-fetch that
    // satisfies the 7-day obligation happens in the background.
    if (isStale(cached.fetchedAt)) refreshFontInBackground(page);
    return cached.blob;
  }

  const blob = await fetchAndCacheFont(page);
  return blob;
}

async function fetchAndCacheFont(page: number): Promise<Blob> {
  const url = `${V4_CDN_BASE}/p${page}.woff2`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`page ${page} font: HTTP ${res.status}`);
  const blob = await res.blob();

  // Best-effort cache. Don't fail the render if IDB write fails (private
  // mode / quota).
  idb
    .put("fonts", {
      page,
      blob,
      cacheVersion: FONT_CACHE_VERSION,
      fetchedAt: Date.now(),
    })
    .catch(() => {});
  return blob;
}

/**
 * Re-download one page font to satisfy the refresh duty on data outside
 * Content Sync (docs/licensing-decisions.md §1a).
 *
 * Silent on failure: the cached font is already rendering the page and is
 * explicitly allowed to keep doing so while offline.
 */
const refreshingFonts = new Set<number>();

function refreshFontInBackground(page: number): void {
  if (refreshingFonts.has(page)) return;
  refreshingFonts.add(page);
  fetchAndCacheFont(page)
    .catch(() => {})
    .finally(() => refreshingFonts.delete(page));
}

async function injectFontFace(family: string, blob: Blob): Promise<void> {
  const buf = await blob.arrayBuffer();
  const face = new FontFace(family, buf);
  await face.load();
  document.fonts.add(face);
}

const palettedPages = new Set<number>();
const PALETTE_STYLE_ID = "qpc-v4-palettes";
const MONO_STYLE_ID = "qpc-v4-mono-palettes";

/** A V4 font's built-in palettes: 0 = light, 1 = dark. */
type BasePalette = 0 | 1;
let currentMono: { color: string; base: BasePalette } = { color: "#000", base: 0 };

/**
 * The palette slots a word's ink can use. V4 fonts carry 16 slots: 0–9 are
 * tajweed colours and black text, 13 is text (verse-end digits, and the whole
 * body of some words such as وَٱلنَّسْلَ on page 32), 14 the waqf marks and 15
 * the grey silent letters. Slots 10–12 only paint the verse-end frame, which
 * keeps the theme's own colours so its digits stay readable on the fill.
 *
 * Any slot left out of an override falls back to the rule's base palette, so
 * a recolouring palette must name every ink slot and the theme's base palette;
 * otherwise light-palette black ink lands on the dark page.
 */
const INK_SLOTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 14, 15];

/** One `@font-palette-values` body that paints every ink slot in `color`. */
const inkOverride = (base: BasePalette, color: string): string =>
  `base-palette: ${base}; override-colors: ${INK_SLOTS.map((i) => `${i} ${color}`).join(", ")};`;

/**
 * Append two `@font-palette-values` rules for the given page family:
 *   - light  (base-palette 0)         — the V4 font's default colored palette
 *   - dark   (base-palette 1)         — the V4 font's dark-theme colored palette
 *   - glow-light / glow-dark          — all ink green, for the recite glow overlay
 *
 * The mono palette is generated separately by `setMonoPaletteColor` so it
 * can be rebuilt without touching the colored palettes when the theme flips.
 *
 * The rules are scoped to the page's own family because `@font-palette-values`
 * binds to a single `font-family`. A shared <style> element holds them all.
 */
export function injectPalettesForPage(page: number, family: string): void {
  if (palettedPages.has(page)) return;
  const styleEl = ensurePaletteStyleEl(PALETTE_STYLE_ID);
  const lightName = paletteNameForPage(page, "day");
  const darkName = paletteNameForPage(page, "night");
  const glowLight = paletteNameForPage(page, "glow-day");
  const glowDark = paletteNameForPage(page, "glow-night");
  styleEl.appendChild(
    document.createTextNode(
      `@font-palette-values ${lightName} { font-family: "${family}"; base-palette: 0; }\n` +
        `@font-palette-values ${darkName} { font-family: "${family}"; base-palette: 1; }\n` +
        `@font-palette-values ${glowLight} { font-family: "${family}"; ${inkOverride(0, "#00a33d")} }\n` +
        `@font-palette-values ${glowDark} { font-family: "${family}"; ${inkOverride(1, "#4cff9a")} }\n`,
    ),
  );
  palettedPages.add(page);
  appendMonoRule(page, family);
}

/**
 * Set the literal color and base palette used by the mono palette and
 * rebuild every already-injected page's mono rule. Called when the theme
 * changes (or when the renderer first decides which color it wants).
 *
 * Using a literal color rather than `currentColor` inside `override-colors`
 * is intentional — `currentColor` support inside palette overrides is too
 * recent across our browser matrix to rely on; a literal color works
 * everywhere COLRv1 + `override-colors` is supported.
 */
export function setMonoPaletteColor(color: string, base: BasePalette): void {
  if (color === currentMono.color && base === currentMono.base) return;
  currentMono = { color, base };
  const styleEl = ensurePaletteStyleEl(MONO_STYLE_ID);
  // Wholesale rebuild — cheap, even with 604 pages cached, and guarantees
  // we don't accumulate stale rules for the same palette name.
  styleEl.textContent = "";
  for (const page of palettedPages) {
    appendMonoRule(page, fontFamilyForPage(page));
  }
}

function appendMonoRule(page: number, family: string): void {
  const styleEl = ensurePaletteStyleEl(MONO_STYLE_ID);
  const monoName = paletteNameForPage(page, "mono");
  styleEl.appendChild(
    document.createTextNode(
      `@font-palette-values ${monoName} { font-family: "${family}"; ${inkOverride(currentMono.base, currentMono.color)} }\n`,
    ),
  );
}

function ensurePaletteStyleEl(id: string): HTMLStyleElement {
  let el = document.getElementById(id) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = id;
    document.head.appendChild(el);
  }
  return el;
}

function pad3(n: number): string {
  return n.toString().padStart(3, "0");
}

// ─── Preload all 604 page fonts in the background ────────────────────────────
let fontPreloadPromise: Promise<void> | null = null;

export function preloadAllPageFonts(
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  if (fontPreloadPromise) return fontPreloadPromise;

  fontPreloadPromise = (async () => {
    let done = 0;
    const total = 604;
    // Bismillah font first (used on many pages)
    try {
      await ensureBismillahFont();
    } catch {}

    for (let p = 1; p <= total; p++) {
      try {
        await ensurePageFont(p);
      } catch {
        // skip individual failures
      }
      done++;
      onProgress?.(done, total);
      // yield to the browser every 10 pages
      if (done % 10 === 0) await new Promise((r) => setTimeout(r, 0));
    }
  })();
  return fontPreloadPromise;
}
