import React from "react";
import { createRoot, Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { MemoryRouter } from "react-router-dom";
import PlaybackSettings from "../PlaybackSettings";
import { LanguageProvider } from "../../../core/context/LanguageContext";
import { usePlayback } from "../../../core/context/PlaybackContext";
import * as cache from "../../../core/services/audio/audio-cache.service";

// The sheet's repeat, pause, custom-range and downloads controls. The queue, audio cache, network
// and Quran metadata are stood in for, and the dropdowns are plain <select>s.
jest.mock("@ionic/react", () => {
  const { createElement } = require("react");
  const Pass = ({ children }: { children?: unknown }) => createElement("div", null, children);
  return { IonPage: Pass, IonContent: Pass };
});
jest.mock("../../../shared/components/inline-select/InlineSelect", () => {
  const { createElement } = require("react");
  return {
    __esModule: true,
    default: ({ value, options, onChange }: {
      value: string;
      options: { value: string; label: string }[];
      onChange: (v: string) => void;
    }) =>
      createElement(
        "select",
        { value, onChange: (e: { target: { value: string } }) => onChange(e.target.value) },
        options.map((o) => createElement("option", { key: o.value, value: o.value }, o.label)),
      ),
  };
});
jest.mock("../../../core/context/PlaybackContext", () => {
  const queue = {
    state: { currentVerse: null, isLoading: false, isPlaying: false },
    start: jest.fn(async () => {}),
    pause: jest.fn(),
    resume: jest.fn(),
    setReciter: jest.fn(),
    setPlaybackRate: jest.fn(),
    setRepeatVerse: jest.fn(),
    setRepeatRange: jest.fn(),
    setVerseGap: jest.fn(),
  };
  return { usePlayback: () => queue };
});
jest.mock("../../../core/hooks/useOfflineGuard", () => ({
  useOfflineGuard: () => ({ notifyOffline: () => {} }),
}));
jest.mock("../../../core/services/api/network.service", () => ({ isNetworkReachable: async () => true }));
jest.mock("../../../core/services/api/quran-api.client", () => ({ fetchRecitations: async () => [] }));
jest.mock("../../../core/services/audio/audio-cache.service", () => ({
  countCachedAudio: jest.fn(async () => 0),
  clearAllCachedAudio: jest.fn(async () => {}),
  deleteCachedSurah: jest.fn(async () => {}),
  downloadAndCache: jest.fn(async () => {}),
  getCachedCountsPerSurah: jest.fn(async () => ({})),
}));
jest.mock("../../../core/services/data/metadata.service", () => {
  const v = (sura: number, aya: number) => ({ sura, aya });
  return {
    getPageStart: (p: number) => (p <= 2 ? v(p === 1 ? 1 : 2, 1) : v(2, 6)),
    getChapters: () => [
      { id: 1, verses_count: 7, name_arabic: "الفاتحة", name_simple: "Al-Fatihah" },
      { id: 2, verses_count: 286, name_arabic: "البقرة", name_simple: "Al-Baqarah" },
    ],
    getSurahNameArabic: () => "البقرة",
    getSurahNameIn: () => "البقرة",
    getSurahNameEnglish: () => "Al-Baqarah",
    getJuzStart: () => v(1, 1),
    getJuzEnd: () => v(2, 141),
    getHizbStart: () => v(1, 1),
    getHizbEnd: () => v(2, 74),
    getRubStart: () => v(1, 1),
    getRubEnd: () => v(2, 25),
    getRubNumberForPage: () => 1,
    estimatePageForVerse: () => 2,
  };
});

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const queue = (usePlayback as unknown as () => Record<string, jest.Mock>)();
const mockCache = cache as jest.Mocked<typeof cache>;

let root: Root;
let host: HTMLElement;
const settings = (s: object) => localStorage.setItem("rafiq_settings_v1", JSON.stringify({ reciter: "4", ...s }));
const saved = () => JSON.parse(localStorage.getItem("rafiq_settings_v1") ?? "{}");

beforeEach(() => {
  // The jest config resets mock implementations before each test, so set them here.
  mockCache.countCachedAudio.mockResolvedValue(0);
  mockCache.clearAllCachedAudio.mockResolvedValue(undefined);
  mockCache.deleteCachedSurah.mockResolvedValue(undefined);
  mockCache.downloadAndCache.mockResolvedValue(true);
  mockCache.getCachedCountsPerSurah.mockResolvedValue({});
  queue.start.mockResolvedValue(undefined);
  localStorage.clear();
  localStorage.setItem("rafiq_lang_v1", "en");
  settings({});
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const renderSheet = async () => {
  await act(async () =>
    root.render(
      <MemoryRouter>
        <LanguageProvider>
          <PlaybackSettings currentPage={2} />
        </LanguageProvider>
      </MemoryRouter>,
    ),
  );
};
const $ = <T extends Element = HTMLButtonElement>(sel: string) => host.querySelector(sel) as T;
const byText = (scope: ParentNode, text: string | RegExp) =>
  Array.from(scope.querySelectorAll("button")).find((b) =>
    typeof text === "string" ? b.textContent === text : text.test(b.textContent ?? ""),
  ) as HTMLButtonElement;
const click = (b: HTMLElement) => act(async () => b.click());
const tap = (b: HTMLElement) =>
  act(() => {
    b.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, clientX: 5, clientY: 5 }));
    b.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 5, clientY: 5 }));
  });
const choose = (select: HTMLSelectElement, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, value);
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
const repeatRow = (key: "repeatVerse" | "repeatRange") => $<HTMLElement>(`[data-repeat="${key}"]`);
const stepper = (key: "repeatVerse" | "repeatRange") => ({
  value: () => repeatRow(key).querySelector(".pb-step-value")!.textContent,
  plus: () => repeatRow(key).querySelector('[aria-label="Increase"]') as HTMLButtonElement,
  minus: () => repeatRow(key).querySelector('[aria-label="Decrease"]') as HTMLButtonElement,
  loop: () => byText(repeatRow(key), "Loop"),
});

describe("repeat count", () => {
  it("steps the count up and down, and the queue follows", async () => {
    settings({ repeatVerse: 3 });
    await renderSheet();
    const s = stepper("repeatVerse");
    await click(s.plus());
    expect(s.value()).toBe("4 times");
    expect(queue.setRepeatVerse).toHaveBeenLastCalledWith(4);
    expect(saved().repeatVerse).toBe(4);
    await click(s.minus());
    expect(s.value()).toBe("3 times");
  });

  it("stays within 1 to 20", async () => {
    settings({ repeatVerse: 20, repeatRange: 1 });
    await renderSheet();
    expect(stepper("repeatVerse").plus().disabled).toBe(true);
    expect(stepper("repeatRange").minus().disabled).toBe(true);
  });

  it("brings an out-of-range saved count back within 1 to 20", async () => {
    settings({ repeatVerse: 35 });
    await renderSheet();
    expect(stepper("repeatVerse").value()).toBe("20 times");
  });

  it("switches to loop and back to the count it had", async () => {
    settings({ repeatRange: 5 });
    await renderSheet();
    const s = stepper("repeatRange");
    await click(s.loop());
    expect(queue.setRepeatRange).toHaveBeenLastCalledWith("loop");
    expect(s.plus().disabled).toBe(true);
    expect(s.loop().getAttribute("aria-pressed")).toBe("true");
    await click(s.loop());
    expect(queue.setRepeatRange).toHaveBeenLastCalledWith(5);
    expect(s.plus().disabled).toBe(false);
  });
});

describe("pause between verses", () => {
  it("saves the chosen pause and hands it to the queue", async () => {
    await renderSheet();
    const row = $<HTMLElement>(".pb-ctrl-row--stacked");
    expect(byText(row, "Off").classList.contains("is-active")).toBe(true);
    await click(byText(row, "5s"));
    expect(queue.setVerseGap).toHaveBeenLastCalledWith(5);
    expect(saved().verseGap).toBe(5);
    await click(byText(row, "Verse length"));
    expect(queue.setVerseGap).toHaveBeenLastCalledWith("ayah");
  });

  it("starts the queue with the saved pause", async () => {
    settings({ verseGap: 10 });
    await renderSheet();
    await click(byText(host, "Play Audio"));
    expect(queue.setVerseGap).toHaveBeenLastCalledWith(10);
    expect(queue.start).toHaveBeenCalled();
  });
});

describe("custom range quick pick", () => {
  const custom = () => $(".pb-seg-btn--custom");
  // Range card pickers: start surah, start aya, end surah, end aya.
  const endAya = () => host.querySelectorAll("select")[3] as HTMLSelectElement;

  it("waits for the user to pick verses", async () => {
    await renderSheet();
    expect(custom().disabled).toBe(true);
    expect(custom().textContent).toBe("Custom range — pick verses above");
  });

  it("lights up with the range the user picked, and remembers it", async () => {
    await renderSheet();
    choose(endAya(), "10");
    expect(custom().classList.contains("is-active")).toBe(true);
    expect(custom().textContent).toBe("Custom: Al-Baqarah 1–10");
    expect(saved().playbackCustomRange).toEqual({ start: { sura: 2, aya: 1 }, end: { sura: 2, aya: 10 } });
  });

  it("brings the remembered range back after another quick pick", async () => {
    settings({ playbackCustomRange: { start: { sura: 2, aya: 3 }, end: { sura: 2, aya: 9 } } });
    await renderSheet();
    tap(byText(host, /^Juz/));
    tap(custom());
    await click(byText(host, "Play Audio"));
    const verses = queue.start.mock.calls[0][0];
    expect(verses[0]).toEqual({ sura: 2, aya: 3 });
    expect(verses[verses.length - 1]).toEqual({ sura: 2, aya: 9 });
  });
});

describe("downloads", () => {
  const openDownloads = () => click(byText(host, /^Manage downloads/));

  it("deletes one surah's audio for the current reciter", async () => {
    mockCache.getCachedCountsPerSurah.mockResolvedValue({ 2: 5 });
    mockCache.countCachedAudio.mockResolvedValue(5);
    await renderSheet();
    await openDownloads();
    const del = $('[aria-label^="Delete audio for"]');
    expect(del.getAttribute("aria-label")).toContain("Al-Baqarah");
    expect(byText(host, "Finish download")).toBeTruthy();
    mockCache.getCachedCountsPerSurah.mockResolvedValue({});
    await click(del);
    expect(mockCache.deleteCachedSurah).toHaveBeenCalledWith("4", 2);
    expect($('[aria-label^="Delete audio for"]')).toBeNull();
  });

  it("offers Clear all whenever audio is saved, even with no download running", async () => {
    mockCache.countCachedAudio.mockResolvedValue(12);
    await renderSheet();
    await openDownloads();
    expect(host.textContent).toContain("Saved on this device: 12 verses");
    expect(byText(host, "Clear all").disabled).toBe(false);
  });

  it("asks before clearing everything", async () => {
    mockCache.countCachedAudio.mockResolvedValue(12);
    await renderSheet();
    await openDownloads();
    await click(byText(host, "Clear all"));
    const dialog = $<HTMLElement>('[role="dialog"]');
    await click(byText(dialog, "Cancel"));
    expect(mockCache.clearAllCachedAudio).not.toHaveBeenCalled();
    expect($('[role="dialog"]')).toBeNull();

    await click(byText(host, "Clear all"));
    await click(byText($<HTMLElement>('[role="dialog"]'), "Clear all"));
    expect(mockCache.clearAllCachedAudio).toHaveBeenCalledTimes(1);
    expect(byText(host, "Clear all").disabled).toBe(true);
  });

  it("keeps Clear all off when nothing is saved", async () => {
    await renderSheet();
    await openDownloads();
    expect(byText(host, "Clear all").disabled).toBe(true);
    expect(host.textContent).toContain("No audio cached yet");
  });
});
