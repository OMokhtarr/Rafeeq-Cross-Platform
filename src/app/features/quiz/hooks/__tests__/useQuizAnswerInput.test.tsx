import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import { useQuizAnswerInput } from "../useQuizAnswerInput";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const Harness: React.FC<{ idx?: number; answered?: boolean }> = ({
  idx = 0,
  answered = false,
}) => {
  const { inputRef, onFocus } = useQuizAnswerInput(idx, answered);
  return <input ref={inputRef} onFocus={onFocus} />;
};

let container: HTMLDivElement;
let root: Root;
let scrollIntoView: jest.Mock;
const render = (ui: React.ReactElement) => act(() => root.render(ui));
const input = () => container.querySelector("input") as HTMLInputElement;
const isFocused = () => document.activeElement === input();
const wait = (ms: number) => act(() => void jest.advanceTimersByTime(ms));
const onPlatform = (name: string) =>
  jest.spyOn(Capacitor, "getPlatform").mockReturnValue(name);

beforeEach(() => {
  jest.useFakeTimers();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  scrollIntoView = jest.fn();
  Element.prototype.scrollIntoView = scrollIntoView;
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it("leaves the keyboard closed on iOS until the box is tapped", () => {
  onPlatform("ios");
  render(<Harness idx={0} />);
  wait(500);
  expect(isFocused()).toBe(false);
  render(<Harness idx={1} />);
  wait(500);
  expect(isFocused()).toBe(false);
});

it("closes the keyboard on iOS once the question is answered", () => {
  onPlatform("ios");
  render(<Harness />);
  act(() => input().focus());
  render(<Harness answered />);
  expect(isFocused()).toBe(false);
});

it("focuses and centres the box on Android", () => {
  onPlatform("android");
  render(<Harness />);
  wait(60);
  expect(isFocused()).toBe(true);
  wait(250);
  expect(scrollIntoView).toHaveBeenCalledWith({ block: "center", behavior: "smooth" });
});
