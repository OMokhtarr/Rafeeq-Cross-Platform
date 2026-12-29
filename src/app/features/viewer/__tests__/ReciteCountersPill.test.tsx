import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import type { SlipKind } from "../../../core/hooks/recite/shared/tajweedNotes";
import type { ReciteMistake } from "../../../core/hooks/recite/shared/useLatestMistake";
import { LanguageProvider } from "../../../core/context/LanguageContext";
import { STRINGS } from "../../../core/i18n/strings";
import ReciteCountersPill from "../ReciteCountersPill";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
const onHear = jest.fn();
const onStop = jest.fn();
beforeEach(() => {
  localStorage.clear();
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

const slip = (kind: SlipKind): ReciteMistake => ({ key: "3:24:1", sura: 3, aya: 24, kind });
const show = (
  lang: "ar" | "en",
  props: Partial<React.ComponentProps<typeof ReciteCountersPill>> = {},
) => {
  localStorage.setItem("rafiq_lang_v1", lang);
  act(() =>
    root.render(
      <LanguageProvider key={lang}>
        <ReciteCountersPill
          counts={{ mistakes: 0, tajweed: 0 }}
          showTajweed
          latest={null}
          identifying={false}
          page={53}
          hearing={false}
          loading={false}
          onHear={onHear}
          onStop={onStop}
          {...props}
        />
      </LanguageProvider>,
    ),
  );
};
const counters = () =>
  [...host.querySelectorAll(".rec-count")].map((c) => [c.textContent, c.getAttribute("aria-label")]);
const status = () => host.querySelector('[role="status"]')!.textContent;

it("shows both counts, each with a spoken label", () => {
  show("ar", { counts: { mistakes: 2, tajweed: 1 } });
  expect(counters()).toEqual([
    ["٢", "خطآن"],
    ["١", "ملاحظة تجويد"],
  ]);
  show("en", { counts: { mistakes: 1, tajweed: 2 } });
  expect(counters()).toEqual([
    ["1", "1 mistake"],
    ["2", "2 tajweed notes"],
  ]);
});

it("has no tajweed counter with tajweed notes off", () => {
  show("ar", { showTajweed: false });
  expect(counters()).toEqual([["٠", "٠ أخطاء"]]);
});

it("asks to start until the place is found, then says nothing was noticed", () => {
  show("ar", { identifying: true });
  expect(host.textContent).toContain("ابدأ التلاوة");
  expect(host.querySelector("button")).toBeNull();
  show("ar");
  expect(host.textContent).toContain("لا أخطاء حتى الآن");
  expect(host.querySelector("button")).toBeNull();
  // Neither is read out over the reciter.
  expect(status()).toBe("");
});

it("does not say nothing was noticed while a counter stands", () => {
  show("en", { counts: { mistakes: 1, tajweed: 0 } });
  expect(host.textContent).not.toContain(STRINGS.en.mushaf.noSlipsYet);
});

it("plays the ayah of the latest slip, and stops it", () => {
  show("ar", { latest: slip("wrong") });
  expect(status()).toBe("كلمة خاطئة في الآية ٢٤");
  act(() => host.querySelector("button")!.click());
  expect(onHear).toHaveBeenCalledTimes(1);
  show("ar", { latest: slip("wrong"), hearing: true });
  act(() => host.querySelector("button")!.click());
  expect(onStop).toHaveBeenCalledTimes(1);
  expect(onHear).toHaveBeenCalledTimes(1);
});

it.each(["ar", "en"] as const)("leaves the page number's side free in %s", (lang) => {
  const pill = () => host.querySelector(".rec-pill")!.classList;
  show(lang, { page: 53 });
  expect(pill()).toContain("rec-pill--odd");
  show(lang, { page: 54 });
  expect(pill()).toContain("rec-pill--even");
});

it.each<[SlipKind, string, string]>([
  ["wrong", "كلمة خاطئة", "Wrong word"],
  ["missed", "كلمة ناقصة", "Missed word"],
  ["vowel", "حركة خاطئة", "Wrong harakah"],
  ["madd", "المد قصير", "Madd too short"],
  ["ghunnah", "لم تُسمع الغنة", "Ghunnah not heard"],
  ["qalqalah", "لم تُسمع القلقلة", "Qalqalah not heard"],
])("names %s in both languages", (kind, ar, en) => {
  show("ar", { latest: slip(kind) });
  expect(status()).toBe(`${ar} في الآية ٢٤`);
  show("en", { latest: slip(kind) });
  expect(status()).toBe(`${en} in ayah 24`);
});

it.each<[SlipKind, boolean]>([
  ["wrong", false],
  ["missed", false],
  ["vowel", true],
  ["madd", true],
  ["ghunnah", true],
  ["qalqalah", true],
])("marks %s as a tajweed note: %s", (kind, tajweed) => {
  show("ar", { latest: slip(kind) });
  expect(host.querySelectorAll(".slip-label--tajweed")).toHaveLength(tajweed ? 1 : 0);
});

it("counts in correct Arabic", () => {
  const { mistakesCount, tajweedCount } = STRINGS.ar.mushaf;
  expect([0, 1, 2, 3, 10, 11, 99, 100, 103].map(mistakesCount)).toEqual([
    "٠ أخطاء", "خطأ واحد", "خطآن", "٣ أخطاء", "١٠ أخطاء", "١١ خطأً", "٩٩ خطأً", "١٠٠ خطأ", "١٠٣ أخطاء",
  ]);
  expect([0, 1, 2, 3, 11, 100].map(tajweedCount)).toEqual([
    "٠ ملاحظات تجويد", "ملاحظة تجويد", "ملاحظتا تجويد", "٣ ملاحظات تجويد", "١١ ملاحظة تجويد", "١٠٠ ملاحظة تجويد",
  ]);
});
