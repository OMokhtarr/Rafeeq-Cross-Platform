import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import Widgets from "../Widgets";
import { LanguageProvider } from "../../../core/context/LanguageContext";
import { ThemeProvider } from "../../../core/context/ThemeContext";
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
  openWidgetSettings: jest.fn(),
  syncAppTheme: jest.fn(),
}));
jest.mock("@ionic/react", () => ({
  IonPage: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  IonContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
jest.mock("../../onboarding/usePageTour", () => ({ usePageTour: () => {} }));
// The real catalog reads the platform on import, before mockPlatform exists.
jest.mock("../../onboarding/tourCatalog", () => ({ tourAttr: () => ({}) }));
jest.mock("../../../shared/components/bottom-nav/BottomNavBar", () => () => null);
jest.mock("../../../core/hooks/useSystemBarsTheme", () => ({ useSystemBarsTheme: jest.fn() }));
jest.mock("../../../core/hooks/useWidgetTheme", () => ({ useWidgetTheme: jest.fn(), useWidgetLanguage: jest.fn() }));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const w = STRINGS.en.settings.widgets;
const labels = Object.values(w.kinds).map((k) => k.label);
const mocked = prayer as jest.Mocked<typeof prayer>;

let root: Root;
let host: HTMLDivElement;

const render = async () => {
  await act(async () =>
    root.render(
      <LanguageProvider>
        <MemoryRouter>
          <ThemeProvider>
            <Widgets />
          </ThemeProvider>
        </MemoryRouter>
      </LanguageProvider>,
    ),
  );
};

const row = (label: string) =>
  Array.from(host.querySelectorAll(".settings-row")).find((r) =>
    r.querySelector(".settings-row-label")?.textContent === label,
  ) as HTMLElement;
/** The row's button, or the row [itself] where the whole row is one. */
const button = (label: string, itself = false) =>
  (itself ? row(label) : row(label).querySelector("button")) as HTMLButtonElement;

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

const gear = (label: string) =>
  host.querySelector(`button[aria-label="${w.customise}: ${label}"]`) as HTMLButtonElement | null;
const placeOnly = (kind: string) =>
  mocked.getWidgetInfo.mockImplementation(async (k) => ({
    supported: true,
    placed: k === kind ? 1 : 0,
    maker: "google",
  }));

describe("Widgets page", () => {
  it("lists every widget with an Add button and no gear", async () => {
    await render();
    for (const label of labels) {
      expect(button(label).textContent).toBe(w.add);
      expect(gear(label)).toBeNull();
    }
  });

  it("without pin support, says how to add one by hand and still offers a placed widget's gear", async () => {
    mocked.getWidgetInfo.mockImplementation(async (k) => ({ supported: false, placed: k === "azkar" ? 1 : 0 }));
    await render();
    expect(host.textContent).toContain(w.howToDesc);
    expect(row(w.kinds.verse.label).querySelector("button")).toBeNull();
    expect(gear(w.kinds.azkar.label)).not.toBeNull();
  });

  it("says only how to add one on an iPhone, where no app can", async () => {
    mockPlatform.name = "ios";
    await render();
    expect(host.textContent).toContain(w.howToDesc);
    expect(host.textContent).not.toContain(w.kinds.verse.label);
    expect(mocked.getWidgetInfo).not.toHaveBeenCalled();
  });

  it("asks the launcher to pin the widget of the row tapped", async () => {
    await render();
    await act(async () => button(w.kinds.hifz.label).click());
    expect(mocked.requestPinWidget).toHaveBeenCalledWith("hifz");
  });

  it("a placed widget shows Show, which goes to the home screen", async () => {
    placeOnly("verse");
    await render();
    expect(button(w.kinds.verse.label).textContent).toBe(w.show);
    expect(row(w.kinds.verse.label).textContent).toContain(w.placed);
    await act(async () => button(w.kinds.verse.label).click());
    expect(mocked.openHomeScreen).toHaveBeenCalled();
    expect(mocked.requestPinWidget).not.toHaveBeenCalled();
  });

  it("a placed widget's gear opens that widget's settings, in the app's theme", async () => {
    placeOnly("prayerWide");
    await render();
    await act(async () => gear(w.kinds.prayerWide.label)!.click());
    expect(mocked.syncAppTheme).toHaveBeenCalled();
    expect(mocked.openWidgetSettings).toHaveBeenCalledWith("prayerWide");
  });

  it("a refused pin shows the steps under that row, and clears once the widget is placed", async () => {
    mocked.requestPinWidget.mockResolvedValue({ requested: false, blocked: true, alreadyPlaced: false });
    await render();
    await act(async () => button(w.kinds.azkar.label).click());
    expect(host.textContent).toContain(w.blocked);
    for (const step of w.steps) expect(host.textContent).toContain(step);

    placeOnly("azkar");
    await act(async () => mockResume.cb?.());
    expect(host.textContent).not.toContain(w.blocked);
    expect(button(w.kinds.azkar.label).textContent).toBe(w.show);
  });

  it("offers the steps without a refusal, worded for the phone's maker", async () => {
    mocked.getWidgetInfo.mockResolvedValue({ supported: true, placed: 0, maker: "xiaomi" });
    await render();
    expect(host.textContent).not.toContain(w.stepsXiaomi[1]);
    await act(async () => button(w.helpTitle, true).click());
    for (const step of w.stepsXiaomi) expect(host.textContent).toContain(step);
    const open = Array.from(host.querySelectorAll("button")).find((b) => b.textContent === w.openAppSettings);
    await act(async () => open!.click());
    expect(mocked.openAppSettings).toHaveBeenCalled();
  });
});
