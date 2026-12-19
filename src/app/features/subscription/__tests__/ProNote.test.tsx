import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter, Route } from "react-router-dom";
import ProNote from "../ProNote";
import { useSubscription } from "../../../core/context/SubscriptionContext";
import { closeTopOverlay } from "../../../core/utils/overlay-registry";

jest.mock("../../../core/context/SubscriptionContext", () => ({ useSubscription: jest.fn() }));
jest.mock("../../../core/context/AuthContext", () => ({
  useAuth: () => ({ enabled: true, user: { id: "u1" }, requestSignIn: jest.fn() }),
}));
const mockOpenPaywall = jest.fn();
jest.mock("../usePaywall", () => ({ usePaywall: () => mockOpenPaywall }));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const closeNote = jest.fn();
let path = "";
let historyRef: { push: (p: string) => void } | null = null;
let host: HTMLDivElement;
let root: Root;

function mount(noteOpen: boolean, noteTopic = "recite") {
  (useSubscription as jest.Mock).mockReturnValue({ noteOpen, noteTopic, closeNote });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() =>
    root.render(
      <MemoryRouter initialEntries={["/viewer"]}>
        <ProNote />
        <Route
          path="*"
          render={({ location, history }) => {
            path = location.pathname;
            historyRef = history;
            return null;
          }}
        />
      </MemoryRouter>,
    ),
  );
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it("renders nothing when closed", () => {
  mount(false);
  expect(host.textContent).toBe("");
});

it("shows the Arabic note when open", () => {
  mount(true);
  expect(host.textContent).toContain("التسميع متاح للمشتركين");
  expect(host.textContent).toContain("عرض الخطط");
});

it("shows streak-restore wording when opened from the streak restore", () => {
  mount(true, "streakRestore");
  expect(host.textContent).toContain("استعادة السلسلة متاحة للمشتركين");
  expect(host.textContent).not.toContain("التسميع متاح للمشتركين");
  expect(host.textContent).toContain("عرض الخطط");
});

it("closes and opens the paywall", () => {
  mount(true);
  const cta = Array.from(host.querySelectorAll("button")).find((b) =>
    b.textContent?.includes("عرض الخطط"),
  );
  act(() => cta!.click());
  expect(closeNote).toHaveBeenCalledTimes(1);
  expect(mockOpenPaywall).toHaveBeenCalledTimes(1);
  expect(path).toBe("/viewer");
});

it("closes without opening the paywall from Not now", () => {
  mount(true);
  const dismiss = Array.from(host.querySelectorAll("button")).find((b) =>
    b.textContent?.includes("ليس الآن"),
  );
  act(() => dismiss!.click());
  expect(closeNote).toHaveBeenCalledTimes(1);
  expect(mockOpenPaywall).not.toHaveBeenCalled();
});

it("registers with the overlay registry so Android Back closes it", () => {
  mount(true);
  expect(closeTopOverlay()).toBe(true);
  expect(closeNote).toHaveBeenCalledTimes(1);
});

it("does not register while closed", () => {
  mount(false);
  expect(closeTopOverlay()).toBe(false);
});

it("closes when the page changes underneath it", () => {
  mount(true);
  act(() => historyRef!.push("/quiz-list"));
  expect(closeNote).toHaveBeenCalledTimes(1);
});

it("closes when the backdrop is tapped", () => {
  mount(true);
  const backdrop = host.querySelector(".pro-note-backdrop") as HTMLElement;
  act(() => backdrop.click());
  expect(closeNote).toHaveBeenCalledTimes(1);
  expect(path).toBe("/viewer");
});
