import React, { useEffect } from "react";
import { createRoot, Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { MemoryRouter } from "react-router-dom";
import { TourProvider, useActiveTour, useOnboardingIdle, useTours } from "../TourProvider";
import { RELEASE_FEATURE_KEYS } from "../tourCatalog";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let active: string | null = "unset";
const Page = () => {
  const { requestTours } = useTours();
  active = useActiveTour();
  useEffect(() => requestTours([{ tourId: "search", overOverlay: false }]), [requestTours]);
  return null;
};

let root: Root;
beforeEach(() => {
  jest.useFakeTimers();
  document.body.innerHTML = "";
  const el = document.createElement("input");
  el.setAttribute("data-tour", "search.input");
  el.getBoundingClientRect = () =>
    ({ top: 100, left: 0, width: 200, height: 40, right: 200, bottom: 140, x: 0, y: 100, toJSON() {} }) as DOMRect;
  document.body.appendChild(el);
  const host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  jest.useRealTimers();
});

it("reports the tour on screen, so a page can pause what would interrupt it", () => {
  act(() =>
    root.render(
      <MemoryRouter>
        <TourProvider initial={{ welcomeDone: true, seenTours: [], seenReleases: RELEASE_FEATURE_KEYS }}>
          <Page />
        </TourProvider>
      </MemoryRouter>,
    ),
  );
  expect(active).toBe("search");
  act(() => (document.querySelector(".ob-card .ob-btn--link") as HTMLButtonElement).click());
  expect(active).toBeNull();
});

let idle: boolean | null = null;
const IdleProbe = () => {
  idle = useOnboardingIdle();
  return null;
};

it("is not idle while the welcome deck shows, and idle once it is done", () => {
  act(() =>
    root.render(
      <MemoryRouter>
        <TourProvider initial={{ welcomeDone: false, seenTours: ["search"], seenReleases: [] }}>
          <IdleProbe />
        </TourProvider>
      </MemoryRouter>,
    ),
  );
  expect(idle).toBe(false);
  act(() => (document.querySelector(".ob-deck-top .ob-btn--link") as HTMLButtonElement).click());
  expect(idle).toBe(true);
});

it("is not idle while a page tour shows", () => {
  act(() =>
    root.render(
      <MemoryRouter>
        <TourProvider initial={{ welcomeDone: true, seenTours: [], seenReleases: RELEASE_FEATURE_KEYS }}>
          <Page />
          <IdleProbe />
        </TourProvider>
      </MemoryRouter>,
    ),
  );
  expect(idle).toBe(false);
  act(() => (document.querySelector(".ob-card .ob-btn--link") as HTMLButtonElement).click());
  expect(idle).toBe(true);
});
