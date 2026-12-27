import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { useKeyboardFit } from "../useKeyboardFit";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FULL_HEIGHT = 800;
const Harness: React.FC = () => {
  useKeyboardFit();
  return (
    <>
      <input type="text" />
      <input type="checkbox" />
    </>
  );
};

const html = document.documentElement;
const viewport = Object.assign(new EventTarget(), { height: FULL_HEIGHT, offsetTop: 0 });
let layoutHeight = FULL_HEIGHT;
let container: HTMLDivElement;
let root: Root;

const field = (type: string) =>
  container.querySelector(`input[type="${type}"]`) as HTMLInputElement;
const isOpen = () => html.hasAttribute("data-keyboard-open");

/** iOS covers the page; Android shrinks it along with the viewport. */
const setKeyboard = (platform: "ios" | "android", height: number, offsetTop = 0) => {
  viewport.height = FULL_HEIGHT - height;
  viewport.offsetTop = offsetTop;
  if (platform === "android") layoutHeight = FULL_HEIGHT - height;
  viewport.dispatchEvent(new Event("resize"));
};

beforeEach(() => {
  layoutHeight = FULL_HEIGHT;
  viewport.height = FULL_HEIGHT;
  viewport.offsetTop = 0;
  Object.defineProperty(window, "visualViewport", { value: viewport, configurable: true });
  Object.defineProperty(html, "clientHeight", { get: () => layoutHeight, configurable: true });
  window.scrollTo = jest.fn();
  Element.prototype.scrollIntoView = jest.fn();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  act(() => root.render(<Harness />));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("fits the app above the keyboard on iOS and undoes the slide", () => {
  field("text").focus();
  setKeyboard("ios", 300);
  expect(isOpen()).toBe(true);
  expect(document.body.style.height).toBe("500px");
  expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
});

it("moves the app down by any slide iOS keeps", () => {
  field("text").focus();
  setKeyboard("ios", 300, 120);
  expect(document.body.style.transform).toBe("translateY(120px)");
});

it("only hides the tab bar on Android, which shrinks the page itself", () => {
  field("text").focus();
  setKeyboard("android", 300);
  expect(isOpen()).toBe(true);
  expect(document.body.style.height).toBe("");
});

it("does not take the keyboard off twice when Android shrinks both page and viewport", () => {
  field("text").focus();
  // The viewport can shrink first, before the page does.
  setKeyboard("ios", 300);
  layoutHeight = FULL_HEIGHT - 300;
  viewport.height = FULL_HEIGHT - 600;
  viewport.dispatchEvent(new Event("resize"));
  expect(isOpen()).toBe(true);
  expect(document.body.style.height).toBe("");
  expect(document.body.style.transform).toBe("");
});

it("puts everything back when the keyboard closes or the field is left", () => {
  field("text").focus();
  setKeyboard("ios", 300);
  setKeyboard("ios", 0);
  expect(isOpen()).toBe(false);
  expect(document.body.style.height).toBe("");

  setKeyboard("ios", 300);
  expect(isOpen()).toBe(true);
  field("text").blur();
  expect(isOpen()).toBe(false);
  expect(document.body.style.transform).toBe("");
});

it("ignores a smaller window when no text field is in use", () => {
  field("checkbox").focus();
  setKeyboard("ios", 300);
  expect(isOpen()).toBe(false);
});
