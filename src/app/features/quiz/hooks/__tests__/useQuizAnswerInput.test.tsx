import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import { useQuizAnswerInput } from "../useQuizAnswerInput";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FULL_HEIGHT = 800;

const Harness: React.FC<{ idx?: number; answered?: boolean }> = ({
  idx = 0,
  answered = false,
}) => {
  const { inputRef, pageRef, onFocus, onBlur } = useQuizAnswerInput(idx, answered);
  return (
    <div ref={pageRef}>
      <input ref={inputRef} onFocus={onFocus} onBlur={onBlur} />
    </div>
  );
};

const viewport = Object.assign(new EventTarget(), { height: FULL_HEIGHT, offsetTop: 0 });
const setKeyboard = (height: number) =>
  act(() => {
    viewport.height = FULL_HEIGHT - height;
    viewport.dispatchEvent(new Event("resize"));
  });

let container: HTMLDivElement;
let root: Root;
const render = (ui: React.ReactElement) => act(() => root.render(ui));
const page = () => container.firstElementChild as HTMLDivElement;
const input = () => container.querySelector("input") as HTMLInputElement;
const isFocused = () => document.activeElement === input();

let scrollIntoView: jest.Mock;

beforeEach(() => {
  jest.useFakeTimers();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  viewport.height = FULL_HEIGHT;
  viewport.offsetTop = 0;
  Object.defineProperty(window, "visualViewport", { value: viewport, configurable: true });
  Object.defineProperty(document.documentElement, "clientHeight", {
    value: FULL_HEIGHT,
    configurable: true,
  });
  window.scrollTo = jest.fn();
  scrollIntoView = jest.fn();
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const onPlatform = (name: string) =>
  jest.spyOn(Capacitor, "getPlatform").mockReturnValue(name);

describe("useQuizAnswerInput on iOS", () => {
  beforeEach(() => {
    onPlatform("ios");
  });

  it("does not open the keyboard when a question appears", () => {
    render(<Harness idx={0} />);
    act(() => void jest.advanceTimersByTime(500));
    expect(isFocused()).toBe(false);
    render(<Harness idx={1} />);
    act(() => void jest.advanceTimersByTime(500));
    expect(isFocused()).toBe(false);
  });

  it("fits the page above the keyboard and keeps its top on screen", () => {
    render(<Harness />);
    act(() => input().focus());
    setKeyboard(300);
    expect(page().style.height).toBe("500px");
    expect(page().style.getPropertyValue("--bottom-nav-height")).toBe("0px");
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 0);
    act(() => void jest.advanceTimersByTime(500));
    expect(scrollIntoView).not.toHaveBeenCalledWith(
      expect.objectContaining({ block: "center" }),
    );
  });

  it("moves the page down by any slide iOS keeps", () => {
    render(<Harness />);
    act(() => input().focus());
    viewport.offsetTop = 120;
    setKeyboard(300);
    expect(page().style.top).toBe("120px");
    expect(page().style.height).toBe("500px");
    viewport.offsetTop = 0;
    setKeyboard(0);
    expect(page().style.top).toBe("");
  });

  it("gives the page its full height back when the keyboard closes", () => {
    render(<Harness />);
    act(() => input().focus());
    setKeyboard(300);
    setKeyboard(0);
    expect(page().style.height).toBe("");

    setKeyboard(300);
    act(() => input().blur());
    expect(page().style.height).toBe("");
    expect(page().style.getPropertyValue("--bottom-nav-height")).toBe("");
  });

  it("closes the keyboard once the question is answered", () => {
    render(<Harness />);
    act(() => input().focus());
    render(<Harness answered />);
    expect(isFocused()).toBe(false);
  });
});

describe("useQuizAnswerInput on Android", () => {
  it("still focuses the box, centres it and leaves the page height alone", () => {
    onPlatform("android");
    render(<Harness />);
    act(() => void jest.advanceTimersByTime(60));
    expect(isFocused()).toBe(true);
    act(() => void jest.advanceTimersByTime(250));
    expect(scrollIntoView).toHaveBeenCalledWith({ block: "center", behavior: "smooth" });
    setKeyboard(300);
    expect(page().style.height).toBe("");
  });
});
