import React from "react";
import { createRoot, Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { MemoryRouter } from "react-router-dom";
import PrayerTimes from "../PrayerTimes";
import { LanguageProvider } from "../../../core/context/LanguageContext";
import { TourProvider } from "../../onboarding/TourProvider";
import { RELEASE_FEATURE_KEYS } from "../../onboarding/tourCatalog";
import { STRINGS } from "../../../core/i18n/strings";

// What the location button reports back. The native side (fix, geocoder) is
// stood in for; the page's own handling of it is the real one.
jest.mock("@ionic/react", () => {
  const { createElement } = require("react");
  const Pass = ({ children }: { children?: unknown }) => createElement("div", null, children);
  return {
    IonPage: Pass,
    IonContent: Pass,
    useIonViewWillEnter: () => {},
    useIonViewDidEnter: () => {},
    useIonViewWillLeave: () => {},
  };
});
jest.mock("../../../shared/components/bottom-nav/BottomNavBar", () => () => null);
jest.mock("../ShowTimesSheet", () => () => null);
jest.mock("../PrayerMenuSheet", () => () => null);
jest.mock("../WidgetSettingsSheet", () => () => null);

let mockGranted = true;
let mockPlace: string | null = "Cairo";
let mockPlaceListener: (() => void) | null = null;
jest.mock("../../../core/services/prayer/prayer-times.service", () => {
  const at = (h: number) => new Date(2026, 9, 2, h, 0);
  return {
    loadPrayerDay: async () =>
      mockGranted
        ? {
            hasLocation: true,
            times: { fajr: at(4), sunrise: at(6), dhuhr: at(12), asr: at(15), maghrib: at(18), isha: at(19) },
            next: { name: "isha", at: new Date(Date.now() + 3600_000) },
          }
        : { hasLocation: false, times: null, next: null },
    requestLocation: async () => {
      mockGranted = true;
      return "granted";
    },
    getPrayerConfig: async () => ({ method: "MuslimWorldLeague", madhab: "shafi", hasLocation: mockGranted }),
    setPrayerConfig: async () => {},
    getVisibleTimes: async () => ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"],
    getPlace: async () => mockPlace,
    onPlaceChanged: (cb: () => void) => {
      mockPlaceListener = cb;
      return () => {
        mockPlaceListener = null;
      };
    },
    getWidgetInfo: async () => ({ supported: false, placed: 0 }),
  };
});
jest.mock("../../../core/services/prayer/qibla.service", () => ({
  loadQibla: async () => ({ hasLocation: true, bearing: 135, magneticBearing: 131 }),
  watchHeading: () => () => {},
  headingNeedsPermission: () => false,
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const tp = STRINGS.en.prayerTimes;
const flush = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));
const heading = () => document.querySelector(".qh-place")?.textContent ?? null;
const toast = () => document.querySelector(".pt-toast")?.textContent ?? null;

let root: Root;
beforeEach(() => {
  mockGranted = true;
  mockPlace = "Cairo";
  mockPlaceListener = null;
  localStorage.clear();
  localStorage.setItem("rafiq_lang_v1", "en");
  const host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));

async function renderPage() {
  act(() =>
    root.render(
      <MemoryRouter>
        <LanguageProvider>
          <TourProvider
            initial={{
              welcomeDone: true,
              seenTours: ["prayerTimes.setup", "prayerTimes", "prayerTimes.alarms"],
              seenReleases: RELEASE_FEATURE_KEYS,
            }}
          >
            <PrayerTimes />
          </TourProvider>
        </LanguageProvider>
      </MemoryRouter>,
    ),
  );
  await flush();
  await flush();
}

it("confirms a successful refresh with the place name", async () => {
  await renderPage();
  expect(toast()).toBeNull();

  act(() => (document.querySelector(".qh-location-btn") as HTMLButtonElement).click());
  await flush();
  await flush();

  expect(toast()).toBe(tp.locationUpdatedTo("Cairo"));
});

it("shows the place name once it resolves after the page has reloaded", async () => {
  // The fix is stored and the page reloads before the geocoder answers.
  mockPlace = null;
  await renderPage();
  expect(heading()).toBe(tp.title);

  mockPlace = "Giza";
  await act(async () => mockPlaceListener?.());
  await flush();

  expect(heading()).toBe("Giza");
});

it("shows no confirmation for the first grant, where the times appearing is the confirmation", async () => {
  mockGranted = false;
  await renderPage();

  act(() => (document.querySelector('[data-tour~="prayerTimes.setup.grant"]') as HTMLButtonElement).click());
  await flush();
  await flush();

  expect(document.querySelector(".qh-place")).not.toBeNull();
  expect(toast()).toBeNull();
});
