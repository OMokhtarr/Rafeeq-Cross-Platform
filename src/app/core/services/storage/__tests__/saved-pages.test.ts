import { getSavedPages, isPageSaved, removeSavedPage, savePage } from "../notes.service";

const KEY = "rafiq_page_bookmarks_v1";

beforeEach(() => localStorage.clear());

it("keeps every saved page, most recently saved first", () => {
  localStorage.setItem(KEY, JSON.stringify({ "300": "2026-01-01T00:00:00Z", "2": "2026-02-01T00:00:00Z" }));
  savePage(255);
  expect(getSavedPages().map((p) => p.page)).toEqual([255, 2, 300]);
  expect(isPageSaved(300)).toBe(true);
});

it("removes only the page asked for", () => {
  savePage(10);
  savePage(11);
  removeSavedPage(10);
  expect(getSavedPages().map((p) => p.page)).toEqual([11]);
});

it("ignores pages outside the mushaf and damaged stores", () => {
  savePage(0);
  savePage(605);
  expect(getSavedPages()).toEqual([]);
  localStorage.setItem(KEY, JSON.stringify({ "700": "x", "5": 3, "6": "2026-01-01T00:00:00Z" }));
  expect(getSavedPages().map((p) => p.page)).toEqual([6]);
  localStorage.setItem(KEY, "{broken");
  expect(getSavedPages()).toEqual([]);
});
