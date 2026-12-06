import React from "react";
import { createRoot, Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import HijriCalendarSheet from "../HijriCalendarSheet";
import { LanguageProvider } from "../../../core/context/LanguageContext";
import { STRINGS } from "../../../core/i18n/strings";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const tp = STRINGS.en.prayerTimes;
// 26 Jumada II 1448.
const TODAY = new Date(2026, 11, 6, 9);

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("rafiq_lang_v1", "en");
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const mount = () =>
  act(() => {
    root.render(
      <LanguageProvider>
        <HijriCalendarSheet open onClose={() => {}} today={TODAY} />
      </LanguageProvider>,
    );
  });

const title = () => host.querySelector(".hc-title")!.textContent;
const click = (el: Element) => act(() => (el as HTMLElement).click());
const button = (label: string) => host.querySelector(`button[aria-label="${label}"]`)!;

it("opens on today's Hijri month with both calendars in each cell", () => {
  mount();
  expect(title()).toMatch(/1448/);
  const cells = host.querySelectorAll(".hc-day");
  expect(cells).toHaveLength(29);

  const today = host.querySelector(".hc-day.is-today")!;
  expect(today.querySelector(".hc-day-h")!.textContent).toBe("26");
  expect(today.querySelector(".hc-day-g")!.textContent).toBe("6 Dec");
});

it("heads the sheet with the next occasion and its countdown", () => {
  mount();
  const next = host.querySelector(".hc-next")!;
  expect(next.textContent).toContain(tp.occasions.ramadanStart);
  expect(next.textContent).toContain(tp.occasionInDays(64));
});

it("jumps to the next occasion's month, and back to today", () => {
  mount();
  const start = title();
  expect(host.querySelector(".hc-today")).toBeNull();

  click(host.querySelector(".hc-next")!);
  expect(title()).not.toBe(start);
  expect(host.querySelector(".hc-list")!.textContent).toContain(tp.occasions.lastTen);

  click(host.querySelector(".hc-today")!);
  expect(title()).toBe(start);
});

it("steps a month each way", () => {
  mount();
  const start = title();
  click(button(tp.nextMonth));
  expect(title()).not.toBe(start);
  click(button(tp.prevMonth));
  expect(title()).toBe(start);
});

it("fills the Eid day and dots the other occasions", () => {
  mount();
  click(host.querySelector(".hc-next")!); // Ramadan
  click(button(tp.nextMonth)); // Shawwal
  const eid = host.querySelector(".hc-day.is-eid")!;
  expect(eid.querySelector(".hc-day-h")!.textContent).toBe("1");
  expect(host.querySelectorAll(".hc-day.is-marked")).toHaveLength(3); // White Days
});
