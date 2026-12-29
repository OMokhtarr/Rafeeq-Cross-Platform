import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import type { Mark, Marks } from "../../../../services/quran/recite-aligner.service";
import { useSettledMarks } from "../useSettledMarks";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let settled: Marks;
const Harness = ({ marks }: { marks: Marks }) => {
  settled = useSettledMarks(marks);
  return null;
};

let root: Root;
const see = (...keys: string[]) => {
  const marks = new Map<string, Mark>(keys.map((k) => [k, { kind: "wrong", position: 1 }]));
  act(() => root.render(<Harness marks={marks} />));
};
const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const seen = () => [...settled.keys()];

beforeEach(() => {
  jest.useFakeTimers();
  root = createRoot(document.createElement("div"));
  see();
});
afterEach(() => {
  act(() => root.unmount());
  jest.useRealTimers();
});

it("a mark that clears within 600 ms is never counted", () => {
  see("2:3:1");
  wait(599);
  expect(seen()).toEqual([]);
  see();
  wait(601);
  expect(seen()).toEqual([]);
});

it("a corrected word lowers the count at once", () => {
  see("2:3:1", "2:3:2");
  wait(600);
  expect(seen()).toEqual(["2:3:1", "2:3:2"]);
  see("2:3:2");
  expect(seen()).toEqual(["2:3:2"]);
});

it("a mark that comes back has to stand again", () => {
  see("2:3:1");
  wait(400);
  see();
  see("2:3:1");
  wait(300);
  expect(seen()).toEqual([]);
  wait(300);
  expect(seen()).toEqual(["2:3:1"]);
});

it("later marks do not hold back earlier ones", () => {
  see("2:3:1");
  wait(400);
  see("2:3:1", "2:3:2");
  wait(200);
  expect(seen()).toEqual(["2:3:1"]);
  wait(400);
  expect(seen()).toEqual(["2:3:1", "2:3:2"]);
});
