import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import ReciteCard from "../ReciteCard";

jest.mock("../../../../core/context/LanguageContext", () => ({
  useLang: () => ({ isRTL: false }),
}));
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const onCancel = jest.fn();
const fire = (target: Element, type: string) =>
  act(() => {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true }));
  });
const backdrop = () => document.querySelector(".rec-card-dim")!;

beforeEach(() => {
  onCancel.mockClear();
  root = createRoot(document.createElement("div"));
  act(() =>
    root.render(
      <ReciteCard title="Note" onCancel={onCancel} actions={<button>OK</button>}>
        Text
      </ReciteCard>,
    ),
  );
});
afterEach(() => act(() => root.unmount()));

// The microphone button opens the card as the finger lifts, and Android then
// sends the click of that tap to what is under the finger: the backdrop.
it("stays open at the click of the tap that opened it", () => {
  fire(backdrop(), "click");
  expect(onCancel).not.toHaveBeenCalled();
});

it("closes at a tap on the backdrop", () => {
  fire(backdrop(), "pointerdown");
  fire(backdrop(), "click");
  expect(onCancel).toHaveBeenCalledTimes(1);
});

it("stays open when a press on the card ends on the backdrop", () => {
  fire(document.querySelector(".rec-card")!, "pointerdown");
  fire(backdrop(), "click");
  expect(onCancel).not.toHaveBeenCalled();
});
