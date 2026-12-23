import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { useReciteMicError } from "../useReciteMicError";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const onError = jest.fn();

const Probe = ({ micError }: { micError: string | null }) => {
  // An inline closure, as the pages pass it: a new function on every render.
  useReciteMicError(micError, (message) => onError(message));
  return null;
};

let root: Root;
const render = (micError: string | null) => act(() => root.render(<Probe micError={micError} />));

beforeEach(() => {
  root = createRoot(document.createElement("div"));
});
afterEach(() => act(() => root.unmount()));

it("passes an error to the page's handler once, however often the page renders", () => {
  render("Microphone access denied");
  render("Microphone access denied");
  expect(onError).toHaveBeenCalledTimes(1);
  expect(onError).toHaveBeenCalledWith("Microphone access denied");
});

it("does nothing without an error", () => {
  render(null);
  expect(onError).not.toHaveBeenCalled();
});
