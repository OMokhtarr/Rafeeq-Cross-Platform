import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import type { Mark } from "../../../../services/quran/recite-aligner.service";
import type { TajweedReason } from "../../../../services/audio/speech-to-text-stream.service";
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

describe("harakat and tajweed notes", () => {
  const notes = (...entries: [string, TajweedReason][]) =>
    act(() => hook.observeNotes(new Map(entries)));

  it("names a new note at once", () => {
    notes(["2:3:4", "madd"], ["2:3:6", "ghunnah"]);
    expect(hook.latest).toEqual({ key: "2:3:4", sura: 2, aya: 3, kind: "madd" });
    notes(["2:3:4", "madd"], ["2:3:6", "ghunnah"], ["2:4:0", "vowel"]);
    expect(hook.latest).toMatchObject({ key: "2:4:0", kind: "vowel" });
  });

  it("withdraws a note that is cleared", () => {
    notes(["2:3:4", "madd"]);
    notes();
    expect(hook.latest).toBeNull();
  });

  it("clearing marks does not withdraw a note, nor the other way round", () => {
    see("2:3:0");
    notes(["2:3:4", "madd"]);
    see();
    expect(hook.latest).toMatchObject({ kind: "madd" });
    see("2:5:0");
    settle();
    notes();
    expect(hook.latest).toMatchObject({ key: "2:5:0", kind: "wrong" });
  });

  it("a word mistake of the same moment wins once it has settled", () => {
    see("2:3:0");
    notes(["2:3:4", "madd"]);
    settle();
    expect(hook.latest).toMatchObject({ key: "2:3:0", kind: "wrong" });
  });

  it("stays away once dismissed", () => {
    notes(["2:3:4", "madd"]);
    act(() => hook.dismiss());
    notes(["2:3:4", "madd"]);
    expect(hook.latest).toBeNull();
  });
});
