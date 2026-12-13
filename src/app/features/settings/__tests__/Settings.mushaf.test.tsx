import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter, Route } from "react-router-dom";
import Settings from "../Settings";
import { LanguageProvider } from "../../../core/context/LanguageContext";
import { STRINGS } from "../../../core/i18n/strings";
import { STORAGE_KEY } from "../settings-store";
import * as prayer from "../../../core/services/prayer/prayer-times.service";

const mockViewEnter: { cb?: () => void } = {};

jest.mock("@ionic/react", () => {
  const { createElement } = require("react");
  const Pass = ({ children }: { children?: unknown }) => createElement("div", null, children);
  return {
    IonPage: Pass,
    IonContent: Pass,
    useIonViewDidEnter: () => {},
    useIonViewWillEnter: (cb: () => void) => {
      mockViewEnter.cb = cb;
    },
    useIonViewWillLeave: () => {},
  };
});
jest.mock("../../../shared/components/bottom-nav/BottomNavBar", () => () => null);
jest.mock("../../onboarding/usePageTour", () => ({ usePageTour: () => {} }));
jest.mock("../../../core/services/sync/content-sync.service", () => ({
  runSync: async () => {},
  getSyncStatus: async () => null,
}));
jest.mock("../../../core/services/data/quran.service", () => ({
  reconcileMushafSelection: () => {},
}));
jest.mock("../../../core/services/prayer/prayer-times.service", () => ({
  enableAzkarReminders: jest.fn(),
  enableFastingReminders: jest.fn(),
  enableReminders: jest.fn(),
  enableStreakReminder: jest.fn(),
  getStreakReminder: jest.fn(),
  remindersSupported: jest.fn(),
  setStreakReminder: jest.fn(),
  DEFAULT_STREAK_REMINDER_MINUTE: 1260,
  getAzkarReminders: jest.fn(),
  getFastingReminders: jest.fn(),
  getReminderHealth: jest.fn(),
  getReminders: jest.fn(),
  openAppSettings: jest.fn(),
  requestExactAlarms: jest.fn(),
  setAzkarReminders: jest.fn(),
  setFastingReminders: jest.fn(),
  setReminders: jest.fn(),
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ts = STRINGS.en.settings;
const mocked = prayer as jest.Mocked<typeof prayer>;
const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
const afterSaveDelay = () => act(() => new Promise((r) => setTimeout(r, 300)));

let root: Root;
let host: HTMLDivElement;

const render = async () => {
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={["/settings"]}>
        <LanguageProvider>
          <Settings />
          <Route path="*" render={({ location }) => <i data-testid="path">{location.pathname}</i>} />
        </LanguageProvider>
      </MemoryRouter>,
    ),
  );
};

const mushafRow = () =>
  Array.from(host.querySelectorAll("button")).find((b) =>
    b.textContent?.includes(ts.mushafType),
  ) as HTMLButtonElement;
const path = () => host.querySelector('[data-testid="path"]')?.textContent;

beforeEach(() => {
  mocked.getReminders.mockResolvedValue({ enabled: false, prayers: [] });
  mocked.getAzkarReminders.mockResolvedValue(false);
  mocked.getFastingReminders.mockResolvedValue(false);
  mocked.getReminderHealth.mockResolvedValue({ exactAlarms: true, batteryUnrestricted: true, aggressiveBattery: false });
  mockViewEnter.cb = undefined;
  localStorage.clear();
  localStorage.setItem("rafiq_lang_v1", "en");
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("Settings mushaf row", () => {
  it("shows the current mushaf and opens the Mushaf type screen", async () => {
    await render();
    expect(mushafRow().textContent).toContain("Madani 1405");
    await act(async () => mushafRow().click());
    expect(path()).toBe("/mushaf-settings");
  });

  it("coming back shows the mushaf picked there, and later saves keep it", async () => {
    await render();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ mushaf: "qpc_v4_tajweed" }));
    await act(async () => mockViewEnter.cb?.());
    expect(mushafRow().textContent).toContain("Madani 1421");

    const tajweed = host.querySelector<HTMLInputElement>(`input[aria-label="${ts.tajweed}"]`)!;
    await act(async () => tajweed.click());
    await afterSaveDelay();
    expect(stored().mushaf).toBe("qpc_v4_tajweed");
    expect(stored().showTajweedColors).toBe(false);
  });

  it("a change saved here earlier does not undo a newer one made there", async () => {
    await render();
    const tajweed = () => host.querySelector<HTMLInputElement>(`input[aria-label="${ts.tajweed}"]`)!;
    await act(async () => tajweed().click());
    await afterSaveDelay();
    expect(stored().showTajweedColors).toBe(false);

    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...stored(), showTajweedColors: true }));
    await act(async () => mockViewEnter.cb?.());
    await afterSaveDelay();
    expect(tajweed().checked).toBe(true);
    expect(stored().showTajweedColors).toBe(true);
  });

  it("coming back with nothing changed saves nothing", async () => {
    await render();
    await act(async () => mockViewEnter.cb?.());
    await afterSaveDelay();
    expect(stored()).toBeNull();
  });
});
