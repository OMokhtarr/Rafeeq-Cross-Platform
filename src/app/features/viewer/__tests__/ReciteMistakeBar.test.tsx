import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import type { SlipKind } from "../../../core/hooks/recite/shared/tajweedNotes";
import { LanguageProvider } from "../../../core/context/LanguageContext";
import ReciteMistakeBar from "../ReciteMistakeBar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  localStorage.clear();
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

const show = (kind: SlipKind, lang: "ar" | "en") => {
  localStorage.setItem("rafiq_lang_v1", lang);
  act(() =>
    root.render(
      <LanguageProvider>
        <ReciteMistakeBar
          mistake={{ key: "2:5:1", sura: 2, aya: 5, kind }}
          active={false}
          loading={false}
          onHear={() => {}}
          onStop={() => {}}
          onClose={() => {}}
        />
      </LanguageProvider>,
    ),
  );
  return host.querySelector(".recite-mistake-text")!.textContent;
};

it.each<[SlipKind, string]>([
  ["wrong", "كلمة خاطئة"],
  ["missed", "كلمة ناقصة"],
  ["vowel", "حركة خاطئة"],
  ["madd", "المد قصير"],
  ["ghunnah", "لم تُسمع الغنة"],
  ["qalqalah", "لم تُسمع القلقلة"],
])("names %s in Arabic", (kind, ar) => {
  expect(show(kind, "ar")).toBe(`${ar} في الآية ٥`);
});

it.each<[SlipKind, string]>([
  ["wrong", "Wrong word"],
  ["missed", "Missed word"],
  ["vowel", "Wrong harakah"],
  ["madd", "Madd too short"],
  ["ghunnah", "Ghunnah not heard"],
  ["qalqalah", "Qalqalah not heard"],
])("names %s in English", (kind, en) => {
  expect(show(kind, "en")).toBe(`${en} in ayah 5`);
});

it.each<[SlipKind, boolean]>([
  ["wrong", false],
  ["vowel", false],
  ["madd", true],
  ["qalqalah", true],
])("marks %s as a tajweed note: %s", (kind, orange) => {
  show(kind, "en");
  expect(host.querySelector(".slip-label--tajweed") !== null).toBe(orange);
});
