import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import SyncConsentSheet from "../SyncConsentSheet";
import { useSync } from "../../../core/context/SyncContext";
import { closeTopOverlay } from "../../../core/utils/overlay-registry";

jest.mock("../../../core/context/SyncContext", () => ({ useSync: jest.fn() }));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const answerConsent = jest.fn();
let host: HTMLDivElement;
let root: Root;

function mount(consentOpen: boolean) {
  (useSync as jest.Mock).mockReturnValue({ consentOpen, answerConsent });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<SyncConsentSheet />));
}

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("renders nothing while closed", () => {
  mount(false);
  expect(host.textContent).toBe("");
});

it("names the religious activity it would send, and only the button says yes", () => {
  mount(true);
  expect(host.textContent).toContain("الصلوات والصيام");
  expect(answerConsent).not.toHaveBeenCalled();
  act(() => host.querySelector<HTMLButtonElement>(".rf-btn")!.click());
  expect(answerConsent.mock.calls).toEqual([["yes"]]);
});

it.each([
  ["Not now", () => host.querySelector<HTMLElement>(".phonedata-later")!.click()],
  ["the backdrop", () => host.querySelector<HTMLElement>(".phonedata-backdrop")!.click()],
  ["Back", () => void closeTopOverlay()],
])("%s means no", (_name, dismiss) => {
  mount(true);
  act(dismiss);
  expect(answerConsent.mock.calls).toEqual([["no"]]);
});
