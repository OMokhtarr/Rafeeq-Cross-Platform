import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import QuizAnswerBar from "../QuizAnswerBar";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const labels = {
  inputPlaceholder: "type here",
  recite: "Recite",
  reciteStop: "Stop",
  reciteListening: "Listening",
  reciteNoMatch: "Try again",
};
const idle = { isArmed: false, recordingSeconds: 0, noMatchHint: false, lastChunkText: "" };

let container: HTMLDivElement;
let root: Root;
const onReciteToggle = jest.fn();
const onSubmit = jest.fn();

const render = (recite = idle, answered = false) =>
  act(() =>
    root.render(
      <QuizAnswerBar
        inputRef={React.createRef()}
        value="abc"
        onChange={() => {}}
        onSubmit={onSubmit}
        onFocus={() => {}}
        answered={answered}
        recite={recite}
        onReciteToggle={onReciteToggle}
        labels={labels}
      />,
    ),
  );
const mic = () => container.querySelector("button") as HTMLButtonElement;
const input = () => container.querySelector("input");

beforeEach(() => {
  onReciteToggle.mockClear();
  onSubmit.mockClear();
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

it("offers typing and the mic side by side", () => {
  render();
  expect(input()?.value).toBe("abc");
  expect(mic().getAttribute("aria-label")).toBe("Recite");
  act(() => mic().click());
  expect(onReciteToggle).toHaveBeenCalledTimes(1);
});

it("swaps the text box for the time and live words, keeping the same button", () => {
  render();
  const button = mic();
  render({ ...idle, isArmed: true, recordingSeconds: 65 });
  expect(input()).toBeNull();
  expect(mic()).toBe(button);
  expect(button.getAttribute("aria-label")).toBe("Stop");
  expect(container.textContent).toBe("1:05Listening");
  render({ ...idle, isArmed: true, lastChunkText: "words" });
  expect(container.textContent).toBe("0:00words");
  // The words keep their newest end in view; a message is read from its start.
  expect(container.querySelector(".live-words")?.textContent).toBe("words");
  render({ ...idle, isArmed: true, lastChunkText: "words", noMatchHint: true });
  expect(container.textContent).toBe("0:00Try again");
  expect(container.querySelector(".live-words")).toBeNull();
});

it("turns the mic and submitting off once the question is answered", () => {
  render(idle, true);
  expect(mic().disabled).toBe(true);
  expect(input()?.readOnly).toBe(true);
  act(() => {
    input()?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  expect(onSubmit).not.toHaveBeenCalled();
});
