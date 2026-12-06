import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import MushafSettings from "../MushafSettings";
import { LanguageProvider } from "../../../core/context/LanguageContext";
import { STRINGS } from "../../../core/i18n/strings";
import { STORAGE_KEY } from "../settings-store";
import * as quran from "../../../core/services/data/quran.service";

jest.mock("@ionic/react", () => {
  const { createElement } = require("react");
  const Pass = ({ children }: { children?: unknown }) => createElement("div", null, children);
  return { IonPage: Pass, IonContent: Pass, useIonViewDidEnter: () => {} };
});
jest.mock("../../../shared/components/bottom-nav/BottomNavBar", () => () => null);
jest.mock("../../onboarding/usePageTour", () => ({ usePageTour: () => {} }));
jest.mock("../../../core/services/data/quran.service", () => ({
  reconcileMushafSelection: jest.fn(),
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ms = STRINGS.en.settings.mushafScreen;
const reconcile = quran.reconcileMushafSelection as jest.Mock;
const stored = () => JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");

let root: Root;
let host: HTMLDivElement;
let mushafAtReconcile: string | undefined;

beforeEach(async () => {
  localStorage.clear();
  localStorage.setItem("rafiq_lang_v1", "en");
  mushafAtReconcile = undefined;
  reconcile.mockImplementation(() => {
    mushafAtReconcile = stored().mushaf;
  });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () =>
    root.render(
      <MemoryRouter>
        <LanguageProvider>
          <MushafSettings />
        </LanguageProvider>
      </MemoryRouter>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const cards = () => Array.from(host.querySelectorAll<HTMLButtonElement>('[role="radio"]'));
const previews = () => Array.from(host.querySelectorAll<HTMLImageElement>("img.mts-preview"));

describe("Mushaf type screen", () => {
  it("lists 1405 first and selected by default", () => {
    expect(cards()).toHaveLength(2);
    expect(cards()[0].textContent).toContain("Madani 1405");
    expect(cards()[0].getAttribute("aria-checked")).toBe("true");
    expect(cards()[1].getAttribute("aria-checked")).toBe("false");
  });

  it("picking 1421 saves it, then moves the app to it", async () => {
    await act(async () => cards()[1].click());
    expect(cards()[1].getAttribute("aria-checked")).toBe("true");
    expect(stored().mushaf).toBe("qpc_v4_tajweed");
    expect(reconcile).toHaveBeenCalled();
    expect(mushafAtReconcile).toBe("qpc_v4_tajweed");
  });

  it("previews follow the tajweed switch", async () => {
    expect(previews().every((img) => img.getAttribute("src")!.endsWith("-tajweed.webp"))).toBe(true);
    const sw = host.querySelector<HTMLInputElement>(
      `input[aria-label="${STRINGS.en.settings.tajweed}"]`,
    ) as HTMLInputElement;
    await act(async () => sw.click());
    expect(previews().every((img) => img.getAttribute("src")!.endsWith("-plain.webp"))).toBe(true);
    expect(stored().showTajweedColors).toBe(false);
  });

  it("tajweed rules row opens the colour guide", async () => {
    const row = Array.from(host.querySelectorAll("button")).find((b) =>
      b.textContent?.includes(ms.tajweedRules),
    ) as HTMLButtonElement;
    await act(async () => row.click());
    expect(document.querySelector(".tjm-sheet")).not.toBeNull();
  });
});
