import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import PageEdgeMark from "../PageEdgeMark";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLElement;
let root: Root;
beforeEach(() => {
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
});

const sideOf = (page: number) => {
  act(() => root.render(<PageEdgeMark page={page} />));
  return container.querySelector(".page-edge-mark")?.className;
};

it("puts the line on the right edge of odd (right-hand) pages", () => {
  expect(sideOf(1)).toContain("page-edge-mark--right");
  expect(sideOf(603)).toContain("page-edge-mark--right");
});

it("puts the line on the left edge of even (left-hand) pages", () => {
  expect(sideOf(2)).toContain("page-edge-mark--left");
  expect(sideOf(604)).toContain("page-edge-mark--left");
});
