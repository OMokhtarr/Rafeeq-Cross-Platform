import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { LanguageProvider } from "../../../core/context/LanguageContext";
import { STRINGS } from "../../../core/i18n/strings";
import { reviewWord, type ReviewItem } from "../../../core/hooks/recite/shared/reciteReview";
import ReciteReviewBar from "../ReciteReviewBar";
import ReciteReviewSheet from "../ReciteReviewSheet";

jest.mock("../../../core/context/ThemeContext", () => ({ useTheme: () => ({ isNight: false }) }));
jest.mock("../../../core/services/data/metadata.service", () => ({
  getSurahNameIn: (sura: number) => `S${sura}`,
}));
jest.mock("../../../core/hooks/recite/shared/reciteReview", () => ({ reviewWord: jest.fn() }));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  (reviewWord as jest.Mock).mockImplementation(async (i: ReviewItem) => `word${i.wordIndex}`);
  localStorage.clear();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const render = async (lang: "ar" | "en", node: React.ReactNode) => {
  localStorage.setItem("rafiq_lang_v1", lang);
  await act(async () => root.render(<LanguageProvider>{node}</LanguageProvider>));
};

it("counts the notes in both languages", () => {
  const { ar, en } = STRINGS;
  expect([1, 2, 3, 10, 11, 103].map(ar.mushaf.reviewCount)).toEqual([
    "ملاحظة واحدة", "ملاحظتان", "٣ ملاحظات", "١٠ ملاحظات", "١١ ملاحظة", "١٠٣ ملاحظات",
  ]);
  expect([1, 3].map(en.mushaf.reviewCount)).toEqual(["1 note", "3 notes"]);
});

it("the bar shows the count, opens and closes", async () => {
  const onOpen = jest.fn();
  const onClose = jest.fn();
  await render("ar", <ReciteReviewBar count={3} onOpen={onOpen} onClose={onClose} />);
  expect(host.textContent).toContain("٣ ملاحظات");
  const [close, open] = host.querySelectorAll("button");
  act(() => open.click());
  expect(onOpen).toHaveBeenCalledTimes(1);
  expect(onClose).not.toHaveBeenCalled();
  act(() => close.click());
  expect(onClose).toHaveBeenCalledTimes(1);
});

describe("the sheet", () => {
  const items: ReviewItem[] = [
    { key: "2:5:1", sura: 2, aya: 5, wordIndex: 1, kind: "missed" },
    { key: "2:5:4", sura: 2, aya: 5, wordIndex: 4, kind: "madd" },
    { key: "2:6:0", sura: 2, aya: 6, wordIndex: 0, kind: "vowel" },
  ];
  const on = {
    onHear: jest.fn(),
    onStopHearing: jest.fn(),
    onGo: jest.fn(),
    onClose: jest.fn(),
  };
  const show = (props: { open?: boolean; hearing?: string | null } = {}) =>
    render(
      "en",
      <ReciteReviewSheet open items={items} hearing={null} loading={false} {...on} {...props} />,
    );
  const button = (text: string) =>
    [...host.querySelectorAll("button")].filter((b) => b.textContent?.includes(text));

  it("groups the slips by ayah, with their words and names", async () => {
    await show();
    expect([...host.querySelectorAll("h4")].map((h) => h.textContent)).toEqual(["S2 5", "S2 6"]);
    expect([...host.querySelectorAll(".recite-review-row")].map((r) => r.textContent)).toEqual([
      "word1Missed word", "word4Madd too short", "word0Wrong harakah",
    ]);
    expect(host.querySelectorAll(".slip-label--tajweed")).toHaveLength(1);
  });

  it("always ends with what the app does not check", async () => {
    await show();
    expect(host.textContent?.endsWith(STRINGS.en.mushaf.reviewLimits)).toBe(true);
  });

  it("a row goes to its word; the hear button only plays", async () => {
    await show();
    act(() => button("Hear the ayah")[1].click());
    expect(on.onHear).toHaveBeenCalledWith(2, 6);
    expect(on.onGo).not.toHaveBeenCalled();
    act(() => button("word4")[0].click());
    expect(on.onGo).toHaveBeenCalledWith(items[1]);
  });

  it("the ayah now playing has a stop button", async () => {
    await show({ hearing: "2:6" });
    expect(button("Hear the ayah")).toHaveLength(1);
    act(() => button("Stop")[0].click());
    expect(on.onStopHearing).toHaveBeenCalledTimes(1);
  });

  it("shows nothing while closed", async () => {
    await show({ open: false });
    expect(host.textContent).toBe("");
  });
});
