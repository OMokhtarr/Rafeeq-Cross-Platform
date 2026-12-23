import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import PhoneDataSheet from "../PhoneDataSheet";
import { useSync } from "../../../core/context/SyncContext";
import { closeTopOverlay } from "../../../core/utils/overlay-registry";

jest.mock("../../../core/context/SyncContext", () => ({ useSync: jest.fn() }));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const closeChoice = jest.fn();
const choosePhoneData = jest.fn();
let host: HTMLDivElement;
let root: Root;

function mount(choiceOpen: boolean) {
  (useSync as jest.Mock).mockReturnValue({ choiceOpen, closeChoice, choosePhoneData });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<PhoneDataSheet />));
}
const radio = (value: string) => host.querySelector<HTMLInputElement>(`input[value="${value}"]`)!;
const action = () => host.querySelector<HTMLButtonElement>(".rf-btn")!;

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("renders nothing while closed", () => {
  mount(false);
  expect(host.textContent).toBe("");
  expect(closeTopOverlay()).toBe(false);
});

it("preselects nothing, so one stray tap can't choose", () => {
  mount(true);
  expect(radio("add").checked).toBe(false);
  expect(radio("replace").checked).toBe(false);
  expect(action().disabled).toBe(true);
});

it("says, above the button, that either answer turns on sync and what is sent", () => {
  mount(true);
  const list = host.querySelector(".phonedata-list")!;
  expect(host.textContent).toContain("كلا الخيارين يشغّل المزامنة");
  expect(list.textContent).toContain("الصلوات والصيام");
  expect(list.compareDocumentPosition(action()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it.each([
  ["add", "إضافة إلى حسابي"],
  ["replace", "إزالة وتحميل بياناتي"],
])("%s: the button names the action and only then runs it", async (choice, label) => {
  choosePhoneData.mockResolvedValue(true);
  mount(true);
  act(() => radio(choice).click());
  expect(choosePhoneData).not.toHaveBeenCalled();
  expect(action().textContent).toBe(label);
  await act(async () => action().click());
  expect(choosePhoneData).toHaveBeenCalledWith(choice);
});

it("says so when it failed, and can be tried again", async () => {
  choosePhoneData.mockResolvedValue(false);
  mount(true);
  act(() => radio("replace").click());
  await act(async () => action().click());
  expect(host.querySelector('[role="alert"]')).not.toBeNull();
  expect(action().disabled).toBe(false);
});

it("Back closes it, but not while the answer is being carried out", async () => {
  let finish: (ok: boolean) => void = () => {};
  choosePhoneData.mockImplementation(() => new Promise((r) => (finish = r)));
  mount(true);
  act(() => radio("add").click());
  await act(async () => action().click());
  expect(closeTopOverlay()).toBe(true);
  expect(closeChoice).not.toHaveBeenCalled();
  await act(async () => finish(false));
  closeTopOverlay();
  expect(closeChoice).toHaveBeenCalled();
});
