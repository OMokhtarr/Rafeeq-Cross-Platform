import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import type { Mark } from "../../../../services/quran/recite-aligner.service";
import { MISTAKE_SETTLE_MS, useLatestMistake } from "../useLatestMistake";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let hook: ReturnType<typeof useLatestMistake>;
const Harness = () => {
  hook = useLatestMistake();
  return null;
};
const marks = (...keys: string[]) =>
  new Map<string, Mark>(keys.map((k) => [k, { kind: "wrong", position: 1 }]));
const see = (...keys: string[]) => act(() => hook.observe(marks(...keys)));
const settle = () => act(() => jest.advanceTimersByTime(MISTAKE_SETTLE_MS));

let root: Root;
beforeEach(() => {
  jest.useFakeTimers();
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness />));
});
afterEach(() => {
  act(() => root.unmount());
  jest.useRealTimers();
});

it("ignores a mark the engine takes back at once", () => {
  see("2:3:0");
  see();
  settle();
  expect(hook.latest).toBeNull();
});

it("names the first word of a skipped run, then the next mistake", () => {
  see("2:3:4", "2:3:5", "2:4:0");
  settle();
  expect(hook.latest).toMatchObject({ key: "2:3:4", sura: 2, aya: 3 });
  see("2:3:4", "2:3:5", "2:4:0", "2:6:1");
  settle();
  expect(hook.latest).toMatchObject({ aya: 6 });
});

it("goes when its word is corrected", () => {
  see("2:3:4");
  settle();
  see();
  expect(hook.latest).toBeNull();
});

it("stays away once dismissed, until another mistake", () => {
  see("2:3:4");
  settle();
  act(() => hook.dismiss());
  see("2:3:4");
  settle();
  expect(hook.latest).toBeNull();
  see("2:3:4", "2:5:0");
  settle();
  expect(hook.latest).toMatchObject({ aya: 5 });
});
