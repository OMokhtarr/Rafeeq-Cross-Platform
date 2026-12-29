import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import MushafPage from "../MushafPage";
import type { Verse } from "../../../models/verse.model";

jest.mock("../../../../core/context/ThemeContext", () => ({
  useTheme: () => ({ theme: "day" }),
}));
jest.mock("../../../../core/services/api/font.loader", () => ({
  ensurePageFont: () => Promise.resolve(),
  ensureBismillahFont: () => Promise.resolve(),
  ensureSurahNamesFont: () => Promise.resolve(),
  fontFamilyForPage: (p: number) => `QPC_V4_P${String(p).padStart(3, "0")}`,
  paletteNameForPage: (p: number, v: string) =>
    `--tw-P${String(p).padStart(3, "0")}-${
      { day: "light", night: "dark", mono: "mono", "glow-day": "glow-light", "glow-night": "glow-dark" }[v]
    }`,
  setMonoPaletteColor: () => {},
  BISMILLAH_FONT_FAMILY: "QPC_BSML",
}));
jest.mock("../../../../core/services/data/metadata.service", () => ({
  getSurahNameArabic: () => "",
  getSurahNameIn: () => "",
}));

// charType is inverted in this codebase: recitable words are "end".
const word = (position: number, line: number, text: string) => ({
  position,
  charType: "end" as const,
  text_uthmani: text,
  codeV2: text,
  lineNumber: line,
  pageNumber: 1,
});
const verse = (aya: number, line: number): Verse => ({
  sura: 1,
  aya,
  text: "",
  page: 1,
  suraNameAr: "",
  words: [word(1, line, "a"), word(2, line, "b"), word(3, line, "c")],
});
const verses = [verse(1, 3), verse(2, 4)];

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;
beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

// MushafPage flips to ready after its font promises resolve.
const renderPage = async (props: Partial<React.ComponentProps<typeof MushafPage>>) => {
  await act(async () => {
    root.render(<MushafPage page={1} verses={verses} {...props} />);
  });
};

beforeAll(() => {
  (global as any).ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  (document as any).fonts = {
    load: () => Promise.resolve([]),
    ready: Promise.resolve(),
  };
});

const marked = (cls: string) =>
  [...container.querySelectorAll(`.${cls}`)].map((el) => el.textContent);

it("underlines a noted word", async () => {
  await renderPage({ tajweedNotes: new Set(["1:1:2"]) });
  expect(marked("mushaf-word-tajweed")).toEqual(["b"]);
});

it("does not mark a hidden word", async () => {
  await renderPage({ hidden: new Set(["1:1"]), tajweedNotes: new Set(["1:1:2"]) });
  expect(container.querySelector("[data-verse-key]")).not.toBeNull();
  expect(marked("mushaf-word-tajweed")).toEqual([]);
});

it("a mistake wins over a note", async () => {
  await renderPage({ mistakes: new Set(["1:1:2"]), tajweedNotes: new Set(["1:1:2"]) });
  expect(marked("mushaf-word-mistake")).toEqual(["b"]);
  expect(marked("mushaf-word-tajweed")).toEqual([]);
});

describe("in a review", () => {
  const onSlipTap = jest.fn();
  const slips = { mistakes: new Set(["1:1:2"]), tajweedNotes: new Set(["1:2:3"]), onSlipTap };
  const wordOf = (text: string, aya: number) =>
    [...container.querySelectorAll<HTMLElement>(`[data-verse-key="1:${aya}"]`)].find(
      (el) => el.textContent === text,
    )!;
  beforeEach(() => onSlipTap.mockClear());

  it("outlines one word", async () => {
    await renderPage({ ...slips, outlined: "1:1:2" });
    expect(marked("mushaf-word-outlined")).toEqual(["b"]);
    expect(wordOf("b", 1).getAttribute("aria-pressed")).toBe("true");
  });

  it("a marked word is a button, the last of an ayah too", async () => {
    await renderPage(slips);
    act(() => wordOf("b", 1).click());
    act(() => wordOf("c", 2).click());
    act(() => wordOf("b", 1).dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(onSlipTap.mock.calls).toEqual([["1:1:2"], ["1:2:3"], ["1:1:2"]]);
    expect(wordOf("b", 1).getAttribute("role")).toBe("button");
  });

  it("a plain word is not", async () => {
    await renderPage(slips);
    act(() => wordOf("a", 1).click());
    expect(onSlipTap).not.toHaveBeenCalled();
    expect(wordOf("a", 1).hasAttribute("role")).toBe(false);
  });

  it("outside a review no word is", async () => {
    await renderPage({ mistakes: slips.mistakes });
    expect(container.querySelector('[role="button"]')).toBeNull();
  });
});
