import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter, Route } from "react-router-dom";

let leavePage: () => void = () => undefined;
jest.mock("@ionic/react", () => {
  const { createElement } = require("react");
  const Pass = ({ children }: { children?: unknown }) => createElement("div", null, children);
  return {
    IonPage: Pass,
    IonContent: Pass,
    useIonViewWillLeave: (cb: () => void) => {
      leavePage = cb;
    },
  };
});
jest.mock("@capacitor/core", () => ({
  registerPlugin: () => ({ setConfig: async () => undefined }),
  Capacitor: { getPlatform: jest.fn() },
}));
jest.mock("../../../../shared/components/bottom-nav/BottomNavBar", () => () => null);
jest.mock("../../../onboarding/usePageTour", () => ({ usePageTour: () => {} }));
jest.mock("../../../../core/context/PlaybackContext", () => ({ usePlayback: jest.fn() }));
jest.mock("../../../../core/services/data/quran.service", () => ({ searchQuran: jest.fn() }));
jest.mock("../../../../core/services/audio/stt/ondevice.adapter", () => ({
  openOnDeviceStream: jest.fn(),
  cancelPendingOnDeviceStart: jest.fn(),
}));

import { Capacitor } from "@capacitor/core";
import Search from "../../pages/Search";
import { LanguageProvider } from "../../../../core/context/LanguageContext";
import { usePlayback } from "../../../../core/context/PlaybackContext";
import { STRINGS } from "../../../../core/i18n/strings";
import {
  cancelPendingOnDeviceStart,
  openOnDeviceStream,
} from "../../../../core/services/audio/stt/ondevice.adapter";
import type { SttStreamEvent } from "../../../../core/services/audio/stt/types";
import { searchQuran } from "../../../../core/services/data/quran.service";
import { KEEP_RECITING_MS, LISTEN_LIMIT_MS } from "../useVoiceSearch";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const tv = STRINGS.en.voiceSearch;
const platform = Capacitor.getPlatform as jest.Mock;
const pause = jest.fn();
const stopMic = jest.fn();
let root: Root;
let host: HTMLDivElement;
let path = "";
let emit: (e: SttStreamEvent) => void;
let failStream: (message: string) => void;
let open: jest.Mock;

const button = (label: string) =>
  [...host.querySelectorAll("button")].find(
    (b) => b.getAttribute("aria-label") === label || b.textContent === label,
  ) as HTMLButtonElement;
const click = async (el: HTMLElement) => {
  await act(async () => el.click());
};
const advance = async (ms: number) => {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
};
const hear = async (surah: number, ayah: number) => {
  await act(async () =>
    emit({ text: "", isFinal: false, places: [{ surah, ayah, word: 0, ok: true }] }),
  );
};
const render = async () => {
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={["/search"]}>
        <LanguageProvider>
          <Search />
          <Route
            render={({ location }) => {
              path = location.pathname + location.search;
              return null;
            }}
          />
        </LanguageProvider>
      </MemoryRouter>,
    ),
  );
};

beforeEach(() => {
  jest.useFakeTimers();
  localStorage.clear();
  localStorage.setItem("rafiq_lang_v1", "en");
  platform.mockReturnValue("android");
  (usePlayback as jest.Mock).mockReturnValue({ state: { isPlaying: true }, pause });
  (searchQuran as jest.Mock).mockImplementation(async (q: string) => {
    const [sura, aya] = q.split(":").map(Number);
    return [{ verseKey: q, sura, aya, text: "نص الآية", page: 42 }];
  });
  open = jest.fn(async (onEvent, onError) => {
    emit = onEvent;
    failStream = onError;
    return { stop: stopMic };
  });
  (openOnDeviceStream as jest.Mock).mockReturnValue(open);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  jest.useRealTimers();
});

describe("search by voice", () => {
  it("has no mic button on the web", async () => {
    platform.mockReturnValue("web");
    await render();
    expect(button(tv.button)).toBeUndefined();
  });

  it("finds a verse, closes the mic and opens its result", async () => {
    await render();
    await click(button(tv.button));
    expect(openOnDeviceStream).toHaveBeenCalledWith("tasmee");
    // A search is never recorded.
    expect(open.mock.calls[0][2]?.record).toBeUndefined();
    expect(pause).toHaveBeenCalled();
    expect(host.textContent).toContain(tv.listening);
    await hear(2, 255);
    expect(stopMic).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain(tv.found);
    await click(host.querySelector(".live-result-row") as HTMLElement);
    expect(path).toBe("/search/results?q=2%3A255");
  });

  it("asks for more after a while, then gives up and can retry", async () => {
    await render();
    await click(button(tv.button));
    await advance(KEEP_RECITING_MS);
    expect(host.textContent).toContain(tv.keepReciting);
    await advance(LISTEN_LIMIT_MS - KEEP_RECITING_MS);
    expect(host.textContent).toContain(tv.notFound);
    expect(stopMic).toHaveBeenCalledTimes(1);
    await click(button(tv.retry));
    expect(open).toHaveBeenCalledTimes(2);
    expect(host.textContent).toContain(tv.listening);
  });

  it("ignores what the engine says after Stop", async () => {
    await render();
    await click(button(tv.button));
    await click(button(tv.stop));
    expect(stopMic).toHaveBeenCalledTimes(1);
    await hear(2, 255);
    expect(host.textContent).not.toContain(tv.found);
  });

  it("shows the basmala as 1:1 when stopped after it", async () => {
    await render();
    await click(button(tv.button));
    await hear(1, 1);
    expect(host.textContent).toContain(tv.listening);
    await click(button(tv.stop));
    expect(host.querySelector(".result-row-badge")?.textContent).toBe("1:1");
  });

  it("closes the mic on leaving the page and in the background", async () => {
    await render();
    await click(button(tv.button));
    await act(async () => leavePage());
    expect(stopMic).toHaveBeenCalledTimes(1);
    await click(button(tv.button));
    const hidden = jest.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    hidden.mockRestore();
    expect(stopMic).toHaveBeenCalledTimes(2);
  });

  it("cancels at the microphone prompt and stops a late handle", async () => {
    let resolve: (h: { stop: () => void }) => void = () => undefined;
    open.mockReturnValue(new Promise((r) => (resolve = r)));
    await render();
    await click(button(tv.button));
    expect(host.textContent).toContain(tv.starting);
    await click(button(tv.stop));
    expect(cancelPendingOnDeviceStart).toHaveBeenCalled();
    await act(async () => resolve({ stop: stopMic }));
    expect(stopMic).toHaveBeenCalledTimes(1);
    expect(host.textContent).not.toContain(tv.listening);
  });

  it("explains a refused microphone and an engine failure", async () => {
    open.mockRejectedValueOnce(Object.assign(new Error("no"), { code: "mic-denied" }));
    await render();
    await click(button(tv.button));
    expect(host.textContent).toContain(tv.micDenied);
    await click(button(tv.retry));
    await act(async () => failStream("boom"));
    expect(host.textContent).toContain(tv.failed);
    expect(stopMic).toHaveBeenCalledTimes(1);
  });
});
