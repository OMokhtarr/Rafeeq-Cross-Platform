import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import UpdateNote from "../UpdateNote";
import { checkForUpdate, markOffered, openStore, shouldOffer } from "../../../core/services/native/app-update.service";
import { useOnboardingIdle } from "../../onboarding/TourProvider";
import { closeTopOverlay } from "../../../core/utils/overlay-registry";

jest.mock("../../../core/services/native/app-update.service", () => ({
  checkForUpdate: jest.fn(),
  shouldOffer: jest.fn(),
  markOffered: jest.fn(),
  openStore: jest.fn(),
}));
jest.mock("../../onboarding/TourProvider", () => ({ useOnboardingIdle: jest.fn() }));

const mockListeners: Record<string, () => void> = {};
jest.mock("@capacitor/app", () => ({
  App: {
    addListener: (event: string, fn: () => void) => {
      mockListeners[event] = fn;
      return Promise.resolve({ remove: () => delete mockListeners[event] });
    },
  },
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const check = checkForUpdate as jest.Mock;
const offer = shouldOffer as jest.Mock;
const idle = useOnboardingIdle as jest.Mock;

let host: HTMLDivElement;
let root: Root;

/** Lets the pending check promise settle and React re-render. */
const flush = () => act(async () => {});

async function mount() {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<UpdateNote />));
  await flush();
}

const rerender = () => act(() => root.render(<UpdateNote />));
const button = (label: string) =>
  Array.from(host.querySelectorAll("button")).find((b) => b.textContent === label) as HTMLButtonElement;

beforeEach(() => {
  check.mockResolvedValue(28);
  offer.mockImplementation((code: number | null) => code !== null);
  (openStore as jest.Mock).mockResolvedValue(undefined);
  idle.mockReturnValue(true);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("renders nothing when no update is offered", async () => {
  check.mockResolvedValue(null);
  await mount();
  expect(host.textContent).toBe("");
});

it("does not show when shouldOffer is false", async () => {
  offer.mockReturnValue(false);
  await mount();
  expect(host.textContent).toBe("");
  expect(offer).toHaveBeenCalledWith(28);
});

it("shows the Arabic card when an update is offered", async () => {
  await mount();
  expect(host.textContent).toContain("يتوفر إصدار جديد من رفيق");
  expect(host.textContent).toContain("تحديث");
});

it("Update records the version and opens the store", async () => {
  await mount();
  act(() => button("تحديث").click());
  expect(markOffered).toHaveBeenCalledWith(28);
  expect(openStore).toHaveBeenCalled();
  expect(host.textContent).toBe("");
});

it("Later records the version and closes", async () => {
  await mount();
  act(() => button("لاحقًا").click());
  expect(markOffered).toHaveBeenCalledWith(28);
  expect(openStore).not.toHaveBeenCalled();
  expect(host.textContent).toBe("");
});

it("Back closes the card and records the version", async () => {
  await mount();
  act(() => {
    expect(closeTopOverlay()).toBe(true);
  });
  expect(markOffered).toHaveBeenCalledWith(28);
  expect(host.textContent).toBe("");
});

it("waits until onboarding is idle", async () => {
  idle.mockReturnValue(false);
  await mount();
  expect(host.textContent).toBe("");
  idle.mockReturnValue(true);
  rerender();
  expect(host.textContent).toContain("يتوفر إصدار جديد من رفيق");
});

it("checks again when the app returns to the foreground", async () => {
  check.mockResolvedValue(null);
  await mount();
  check.mockResolvedValue(28);
  act(() => mockListeners.resume());
  await flush();
  expect(check).toHaveBeenCalledTimes(2);
  expect(host.textContent).toContain("يتوفر إصدار جديد من رفيق");
});

it("a resume while open does not stack a second check", async () => {
  await mount();
  act(() => mockListeners.resume());
  await flush();
  expect(check).toHaveBeenCalledTimes(1);
});
