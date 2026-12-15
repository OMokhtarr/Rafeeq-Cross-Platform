/**
 * The Mushaf page the reader last had open. The viewer reopens there, and
 * the Hifz home-screen widget offers to continue from it (widget-bridge.ts).
 */
const LAST_PAGE_KEY = "rafiq_last_page_v1";

export function saveLastPage(page: number): void {
  try {
    localStorage.setItem(LAST_PAGE_KEY, String(page));
  } catch {}
}

export function loadLastPage(): number | null {
  try {
    const raw = localStorage.getItem(LAST_PAGE_KEY);
    const n = raw ? parseInt(raw, 10) : NaN;
    return Number.isFinite(n) && n >= 1 && n <= 604 ? n : null;
  } catch {
    return null;
  }
}
