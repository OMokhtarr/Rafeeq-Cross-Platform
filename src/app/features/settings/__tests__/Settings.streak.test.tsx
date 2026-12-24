import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import Settings from "../Settings";
import { LanguageProvider } from "../../../core/context/LanguageContext";
import { STRINGS } from "../../../core/i18n/strings";
import * as prayer from "../../../core/services/prayer/prayer-times.service";

jest.mock("@ionic/react", () => {
  const { createElement } = require("react");
  const Pass = ({ children }: { children?: unknown }) => createElement("div", null, children);
  return { IonPage: Pass, IonContent: Pass, useIonViewDidEnter: () => {}, useIonViewWillEnter: () => {}, useIonViewWillLeave: () => {} };
});
jest.mock("../../../shared/components/bottom-nav/BottomNavBar", () => () => null);
jest.mock("../../onboarding/usePageTour", () => ({ usePageTour: () => {} }));
jest.mock("../../../core/services/sync/content-sync.service", () => ({
  runSync: async () => {},
  getSyncStatus: async () => null,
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

/** What native has stored: the mocks read and write it like the plugin does. */
let stored: prayer.StreakReminder;

let root: Root;
let host: HTMLDivElement;

const notificationsRow = () =>
  [...host.querySelectorAll("button")].find((b) =>
    b.textContent?.startsWith(ts.sectionNotifications),
  ) as HTMLButtonElement;
const render = async (open = true) => {
  await act(async () =>
    root.render(
      <MemoryRouter>
        <LanguageProvider>
          <Settings />
        </LanguageProvider>
      </MemoryRouter>,
    ),
  );
  if (open) await act(async () => notificationsRow().click());
};
const streakSwitch = () =>
  host.querySelector<HTMLInputElement>(`input[aria-label="${ts.streakReminder}"]`) as HTMLInputElement;

beforeEach(() => {
  // react-scripts runs jest with resetMocks: implementations go here, not in the factory.
  mocked.getReminders.mockResolvedValue({ enabled: false, prayers: [] });
  mocked.getAzkarReminders.mockResolvedValue(false);
  mocked.getFastingReminders.mockResolvedValue(false);
  mocked.getReminderHealth.mockResolvedValue({ exactAlarms: true, batteryUnrestricted: true, aggressiveBattery: false });
  mocked.enableFastingReminders.mockResolvedValue(true);
  mocked.setFastingReminders.mockResolvedValue();
  mocked.remindersSupported.mockReturnValue(true);
  stored = { enabled: false, minuteOfDay: 1260 };
  mocked.getStreakReminder.mockImplementation(async () => ({ ...stored }));
  mocked.setStreakReminder.mockImplementation(async (change) => {
    stored = { ...stored, ...change };
  });
  mocked.enableStreakReminder.mockImplementation(async () => {
    stored = { ...stored, enabled: true };
    return true;
  });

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

describe("closed Notifications row", () => {
  it("hides the switches until it is tapped, and again after", async () => {
    await render(false);
    expect(streakSwitch()).toBeNull();
    expect(notificationsRow().getAttribute("aria-expanded")).toBe("false");
    expect(notificationsRow().textContent).toContain(ts.notificationsOff);
    await act(async () => notificationsRow().click());
    expect(streakSwitch()).not.toBeNull();
    expect(notificationsRow().getAttribute("aria-expanded")).toBe("true");
    await act(async () => notificationsRow().click());
    expect(streakSwitch()).toBeNull();
  });

  it("says how many reminders are on", async () => {
    stored = { enabled: true, minuteOfDay: 1260 };
    mocked.getFastingReminders.mockResolvedValue(true);
    await render(false);
    expect(notificationsRow().textContent).toContain(ts.notificationsOn(2));
  });

  it.each([
    ["blocked", { exactAlarms: true, batteryUnrestricted: true, aggressiveBattery: false, notifications: false }, ts.remindersSilenced],
    ["late", { exactAlarms: false, batteryUnrestricted: true, aggressiveBattery: false }, ts.remindersLate],
  ])("warns when reminders are %s", async (_case, health, warning) => {
    stored = { enabled: true, minuteOfDay: 1260 };
    mocked.getReminderHealth.mockResolvedValue(health);
    await render(false);
    expect(notificationsRow().textContent).toContain(warning);
  });
});

describe("Hifz streak reminder in Settings", () => {
  it("shows the streak reminder switch", async () => {
    await render();
    expect(streakSwitch()).not.toBeNull();
  });

  it("turning it on enables without resending a time", async () => {
    await render();
    await act(async () => streakSwitch().click());
    expect(mocked.enableStreakReminder).toHaveBeenCalledWith();
    expect(streakSwitch().checked).toBe(true);
  });

  it("counts toward the exact-alarm warning", async () => {
    stored = { enabled: true, minuteOfDay: 1260 };
    mocked.getReminderHealth.mockResolvedValue({ exactAlarms: false, batteryUnrestricted: true, aggressiveBattery: false });
    await render();
    expect(host.textContent).toContain(ts.exactAlarmsDesc);
  });
});

describe("notifications off in iPhone Settings", () => {
  const silenced = { exactAlarms: true, batteryUnrestricted: true, aggressiveBattery: false, notifications: false };

  it("warns while a reminder is on, and the button opens the Settings app", async () => {
    stored = { enabled: true, minuteOfDay: 1260 };
    mocked.getReminderHealth.mockResolvedValue(silenced);
    mocked.openAppSettings.mockResolvedValue(true);
    await render();

    expect(host.textContent).toContain(ts.remindersSilencedDesc);
    const button = [...host.querySelectorAll("button")].find((b) =>
      b.closest(".settings-row")?.textContent?.includes(ts.remindersSilenced),
    ) as HTMLButtonElement;
    await act(async () => button.click());
    expect(mocked.openAppSettings).toHaveBeenCalled();
  });

  it("says nothing while every reminder is off", async () => {
    mocked.getReminderHealth.mockResolvedValue(silenced);
    await render();
    expect(host.textContent).not.toContain(ts.remindersSilencedDesc);
  });
});
