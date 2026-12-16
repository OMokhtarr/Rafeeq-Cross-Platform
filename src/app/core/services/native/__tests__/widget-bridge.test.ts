// The native plugin, the app-state listener and the prayer times are mocked,
// so the bridge's own rules are what get tested. resetMocks clears mock
// behaviour before each test, so beforeEach sets what every test needs.
jest.mock("@capacitor/core", () => {
  const plugin = {
    setHifzWidget: jest.fn(),
    setTrackerWidget: jest.fn(),
    takeTrackerWidgetChanges: jest.fn(),
    setPrayerWidget: jest.fn(),
  };
  return {
    registerPlugin: () => plugin,
    Capacitor: { getPlatform: jest.fn(), isNativePlatform: jest.fn() },
  };
});
jest.mock("@capacitor/app", () => ({ App: { addListener: jest.fn() } }));
jest.mock("../../prayer/prayer-times.service", () => ({ loadPrayerDay: jest.fn() }));
jest.mock("../../../../features/hifz/hifz.service", () => ({
  loadPlanAsync: jest.fn(),
  hifzWidgetSnapshot: jest.fn(),
}));

import { App as CapApp } from "@capacitor/app";
import { Capacitor, registerPlugin } from "@capacitor/core";
import { loadPrayerDay } from "../../prayer/prayer-times.service";
import { hifzWidgetSnapshot, loadPlanAsync } from "../../../../features/hifz/hifz.service";
import { loadDays, toggleItem } from "../../../../features/tracker/trackerStore";
import { estimatePageForVerse } from "../../data/metadata.service";
import { SYNC_APPLIED_EVENT } from "../../sync/sync-events";
import { setLocalConfig, setLocalCoords } from "../../prayer/prayer-local";
import { applyTrackerChanges, startWidgetBridge, syncWidgets, widgetViewerPath } from "../widget-bridge";

const plugin = registerPlugin("RafeeqPrayer") as unknown as Record<string, jest.Mock>;
const platform = Capacitor.getPlatform as jest.Mock;

beforeEach(() => {
  localStorage.clear();
  platform.mockReturnValue("android");
  plugin.setHifzWidget.mockResolvedValue(undefined);
  plugin.setTrackerWidget.mockResolvedValue(undefined);
  plugin.setPrayerWidget.mockResolvedValue(undefined);
  (CapApp.addListener as jest.Mock).mockResolvedValue({ remove: () => {} });
  plugin.takeTrackerWidgetChanges.mockResolvedValue({ changes: [] });
  (loadPrayerDay as jest.Mock).mockResolvedValue({ hasLocation: false, times: null, next: null });
  (loadPlanAsync as jest.Mock).mockResolvedValue(null);
  (hifzWidgetSnapshot as jest.Mock).mockReturnValue({
    streak: 3,
    lastActive: "2026-12-13",
    freezes: 1,
    hasPlan: true,
    next: { from: 4, to: 6 },
  });
});

describe("widgetViewerPath", () => {
  it("opens a verse on its page in the reader's mushaf", () => {
    expect(widgetViewerPath("rafeeq://verse/2:255")).toBe(
      `/viewer?page=${estimatePageForVerse(2, 255)}&v=2%3A255`,
    );
  });

  it("opens a page, and the last page when none is given", () => {
    expect(widgetViewerPath("rafeeq://page/123")).toBe("/viewer?page=123");
    expect(widgetViewerPath("rafeeq://page")).toBe("/viewer");
  });

  it("falls back to the Mushaf for a link out of range", () => {
    expect(widgetViewerPath("rafeeq://page/999")).toBe("/viewer");
    expect(widgetViewerPath("rafeeq://verse/115:1")).toBe("/viewer");
  });

  it("leaves other links to their own handlers", () => {
    expect(widgetViewerPath("rafeeq://hifz")).toBeNull();
    expect(widgetViewerPath("rafeeq://azkar/morning")).toBeNull();
    expect(widgetViewerPath(undefined)).toBeNull();
  });
});

describe("applyTrackerChanges", () => {
  it("sets the state each change carries", () => {
    expect(
      applyTrackerChanges([
        { day: "2026-12-14", item: "fajr", done: true },
        { day: "2026-12-14", item: "dhuhr", done: true },
        { day: "2026-12-14", item: "dhuhr", done: false },
      ]),
    ).toBe(true);
    expect(loadDays()["2026-12-14"]).toEqual(["fajr"]);
  });

  it("is harmless applied twice: a change sets, never flips", () => {
    const changes = [{ day: "2026-12-14", item: "asr", done: true }];
    applyTrackerChanges(changes);
    expect(applyTrackerChanges(changes)).toBe(false);
    expect(loadDays()["2026-12-14"]).toEqual(["asr"]);
  });

  it("drops malformed changes and anything but the five prayers", () => {
    expect(
      applyTrackerChanges([
        { day: "yesterday", item: "fajr", done: true },
        { day: "2026-12-14", item: "qiyam", done: true },
      ]),
    ).toBe(false);
    expect(loadDays()).toEqual({});
  });

  it("keeps the day's other ticks", () => {
    toggleItem("2026-12-14", "quranDaily");
    applyTrackerChanges([{ day: "2026-12-14", item: "isha", done: true }]);
    expect(loadDays()["2026-12-14"]).toEqual(["quranDaily", "isha"]);
  });
});

describe("syncWidgets", () => {
  it("takes the widget's ticks, tells the tracker page, then sends both widgets", async () => {
    const today = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const day = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    plugin.takeTrackerWidgetChanges.mockResolvedValue({
      changes: [{ day, item: "maghrib", done: true }],
    });
    const applied = jest.fn();
    window.addEventListener(SYNC_APPLIED_EVENT, applied);
    localStorage.setItem("rafiq_last_page_v1", "77");

    await syncWidgets();
    window.removeEventListener(SYNC_APPLIED_EVENT, applied);

    expect(loadDays()[day]).toEqual(["maghrib"]);
    expect((applied.mock.calls[0][0] as CustomEvent).detail.collections).toEqual(["trackerDays"]);
    expect(JSON.parse(plugin.setTrackerWidget.mock.calls[0][0].json)).toEqual({
      day,
      done: ["maghrib"],
    });
    expect(JSON.parse(plugin.setHifzWidget.mock.calls[0][0].json)).toEqual({
      streak: 3,
      lastActive: "2026-12-13",
      freezes: 1,
      hasPlan: true,
      next: { from: 4, to: 6 },
      lastPage: 77,
    });
  });

  it("does not wake the tracker page when nothing was ticked", async () => {
    const applied = jest.fn();
    window.addEventListener(SYNC_APPLIED_EVENT, applied);
    await syncWidgets();
    window.removeEventListener(SYNC_APPLIED_EVENT, applied);
    expect(applied).not.toHaveBeenCalled();
  });

  it("sends only the prayers, not the rest of the day's ticks", async () => {
    const today = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const day = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
    toggleItem(day, "fajr");
    toggleItem(day, "duha");
    await syncWidgets();
    expect(JSON.parse(plugin.setTrackerWidget.mock.calls[0][0].json).done).toEqual(["fajr"]);
  });

  it("still sends data when taking the ticks fails", async () => {
    plugin.takeTrackerWidgetChanges.mockRejectedValue(new Error("bridge down"));
    await syncWidgets();
    expect(plugin.setHifzWidget).toHaveBeenCalled();
    expect(plugin.setTrackerWidget).toHaveBeenCalled();
  });

  it("does nothing in a browser", async () => {
    platform.mockReturnValue("web");
    await syncWidgets();
    expect(plugin.takeTrackerWidgetChanges).not.toHaveBeenCalled();
    expect(plugin.setHifzWidget).not.toHaveBeenCalled();
  });

  it("leaves the prayer settings to Android, which keeps its own", async () => {
    await syncWidgets();
    expect(plugin.setPrayerWidget).not.toHaveBeenCalled();
  });

  it("sends iOS the prayer settings, and again when one changes", async () => {
    platform.mockReturnValue("ios");
    const sent = () => JSON.parse(plugin.setPrayerWidget.mock.calls.at(-1)[0].json);
    const stop = startWidgetBridge();
    await syncWidgets();
    expect(sent()).toEqual({
      method: "egyptian",
      madhab: "shafi",
      use24Hour: false,
      visibleTimes: ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"],
    });

    setLocalCoords(30.04, 31.24);
    expect(sent()).toMatchObject({ lat: 30.04, lng: 31.24 });

    stop();
    const calls = plugin.setPrayerWidget.mock.calls.length;
    setLocalConfig({ use24Hour: true });
    expect(plugin.setPrayerWidget.mock.calls).toHaveLength(calls);
  });
});
