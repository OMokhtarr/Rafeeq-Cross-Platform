import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import WidgetsSection from "../WidgetsSection";
import { LanguageProvider } from "../../../core/context/LanguageContext";
import { STRINGS } from "../../../core/i18n/strings";
import * as prayer from "../../../core/services/prayer/prayer-times.service";

const mockPlatform = { name: "android" };
const mockResume: { cb?: () => void } = {};

jest.mock("@capacitor/core", () => ({
  Capacitor: { getPlatform: () => mockPlatform.name, isNativePlatform: () => true },
  // Any native call the language provider makes on Android resolves to nothing.
  registerPlugin: () => new Proxy({}, { get: () => () => Promise.resolve({}) }),
}));
jest.mock("@capacitor/app", () => ({
  App: {
    addListener: (_event: string, cb: () => void) => {
      mockResume.cb = cb;
      return Promise.resolve({ remove: () => {} });
    },
  },
}));
jest.mock("../../../core/services/prayer/prayer-times.service", () => ({
  getWidgetInfo: jest.fn(),
  requestPinWidget: jest.fn(),
  openHomeScreen: jest.fn(),
  openAppSettings: jest.fn(),
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ts = STRINGS.en.settings;
const tp = STRINGS.en.prayerTimes;
const mocked = prayer as jest.Mocked<typeof prayer>;

let root: Root;
let host: HTMLDivElement;

const render = async () => {
  await act(async () =>
    root.render(
      <LanguageProvider>
        <WidgetsSection />
      </LanguageProvider>,
    ),
  );
};

const row = (label: string) =>
  Array.from(host.querySelectorAll(".settings-row")).find((r) =>
    r.querySelector(".settings-row-label")?.textContent === label,
  ) as HTMLElement;
const button = (label: string) => row(label).querySelector("button") as HTMLButtonElement;

beforeEach(() => {
  mockPlatform.name = "android";
  mockResume.cb = undefined;
  mocked.getWidgetInfo.mockResolvedValue({ supported: true, placed: 0 });
  mocked.requestPinWidget.mockResolvedValue({ requested: true, blocked: false, alreadyPlaced: false });
  mocked.openHomeScreen.mockResolvedValue(true);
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

describe("WidgetsSection", () => {
  it("lists every widget with an Add button", async () => {
    await render();
    expect(host.textContent).toContain(ts.sectionWidgets);
    for (const label of [ts.widgetVerse, ts.widgetHifz, ts.widgetTracker, ts.widgetAzkar, ts.widgetPrayer]) {
      expect(button(label).textContent).toBe(ts.widgetAdd);
    }
  });

  it("is absent when the launcher cannot pin widgets", async () => {
    mocked.getWidgetInfo.mockResolvedValue({ supported: false, placed: 0 });
    await render();
    expect(host.textContent).toBe("");
  });

  it("says how to add one on an iPhone, where no app can", async () => {
    mockPlatform.name = "ios";
    await render();
    expect(host.textContent).toContain(ts.widgetHowToDesc);
    expect(host.querySelector("button")).toBeNull();
    expect(mocked.getWidgetInfo).not.toHaveBeenCalled();
  });

  it("is absent in a browser", async () => {
    mockPlatform.name = "web";
    await render();
    expect(host.textContent).toBe("");
    expect(mocked.getWidgetInfo).not.toHaveBeenCalled();
  });

  it("asks the launcher to pin the widget of the row tapped", async () => {
    await render();
    await act(async () => button(ts.widgetHifz).click());
    expect(mocked.requestPinWidget).toHaveBeenCalledWith("hifz");
  });

  it("a placed widget shows Show, which goes to the home screen", async () => {
    mocked.getWidgetInfo.mockImplementation(async (kind) => ({
      supported: true,
      placed: kind === "verse" ? 1 : 0,
    }));
    await render();
    expect(button(ts.widgetVerse).textContent).toBe(ts.widgetShow);
    expect(row(ts.widgetVerse).textContent).toContain(tp.widgetPlacedStatus);
    await act(async () => button(ts.widgetVerse).click());
    expect(mocked.openHomeScreen).toHaveBeenCalled();
    expect(mocked.requestPinWidget).not.toHaveBeenCalled();
  });

  it("a refused pin explains it under that row, and clears once the widget is placed", async () => {
    mocked.requestPinWidget.mockResolvedValue({ requested: false, blocked: true, alreadyPlaced: false });
    await render();
    await act(async () => button(ts.widgetAzkar).click());
    expect(host.textContent).toContain(tp.widgetBlocked);

    mocked.getWidgetInfo.mockImplementation(async (kind) => ({
      supported: true,
      placed: kind === "azkar" ? 1 : 0,
    }));
    await act(async () => mockResume.cb?.());
    expect(host.textContent).not.toContain(tp.widgetBlocked);
    expect(button(ts.widgetAzkar).textContent).toBe(ts.widgetShow);
  });
});
