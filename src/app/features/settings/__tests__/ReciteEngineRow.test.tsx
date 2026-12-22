import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { ReciteEngineRow } from "../ReciteEngineRow";
import { STRINGS } from "../../../core/i18n/strings";
import { readReciteEngine } from "../../../core/services/audio/stt/recite-engine.setting";

jest.mock("@capacitor/core", () => {
  const plugin = {
    isAvailable: jest.fn(),
    prepare: jest.fn(),
    addListener: jest.fn(),
  };
  return {
    registerPlugin: () => plugin,
    Capacitor: { getPlatform: jest.fn() },
  };
});

import { Capacitor, registerPlugin } from "@capacitor/core";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const plugin = registerPlugin("RafeeqRecite") as unknown as Record<string, jest.Mock>;
const platform = Capacitor.getPlatform as jest.Mock;
const ts = STRINGS.en.settings;

let root: Root;
let host: HTMLDivElement;
let progress: ((e: { loaded: number; total: number }) => void) | undefined;

const render = () => act(async () => root.render(<ReciteEngineRow ts={ts} />));
const buttons = () => Array.from(host.querySelectorAll<HTMLButtonElement>(".rf-seg-btn"));
const button = (label: string) => buttons().find((b) => b.textContent === label) as HTMLButtonElement;

beforeEach(() => {
  localStorage.clear();
  platform.mockReturnValue("android");
  plugin.isAvailable.mockResolvedValue({ available: true });
  plugin.prepare.mockResolvedValue(undefined);
  progress = undefined;
  plugin.addListener.mockImplementation(async (_name: string, cb: typeof progress) => {
    progress = cb;
    return { remove: jest.fn() };
  });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe("ReciteEngineRow", () => {
  it("renders four engines on Android", async () => {
    await render();
    expect(buttons().map((b) => b.textContent)).toEqual([
      "Soniox",
      "Tasmee",
      "Tilawa",
      "TajweedFormer",
    ]);
  });

  it("choosing Tilawa saves it and prepares it", async () => {
    await render();
    await act(async () => button("Tilawa").click());
    expect(readReciteEngine()).toBe("tilawa");
    expect(plugin.prepare).toHaveBeenCalledWith({ engine: "tilawa" });
    expect(button("Tilawa").getAttribute("aria-pressed")).toBe("true");
  });

  it("choosing Soniox does not prepare anything", async () => {
    localStorage.setItem("rafiq_recite_engine_v1", "tasmee");
    await render();
    await act(async () => button("Soniox").click());
    expect(readReciteEngine()).toBe("soniox");
    expect(plugin.prepare).not.toHaveBeenCalled();
  });

  it("disables an engine that has no key and says why", async () => {
    plugin.isAvailable.mockImplementation(async ({ engine }: { engine: string }) =>
      engine === "tajweedformer"
        ? { available: false, reason: "no-key" }
        : { available: true },
    );
    await render();
    expect(button("TajweedFormer").disabled).toBe(true);
    expect(host.textContent).toContain(ts.reciteEngineNoKey);
    await act(async () => button("TajweedFormer").click());
    expect(readReciteEngine()).toBe("soniox");
  });

  it("shows download progress as a percentage", async () => {
    await render();
    await act(async () => progress?.({ loaded: 25, total: 100 }));
    expect(host.textContent).toContain("25%");
  });

  it("lists only Soniox off Android, with a note", async () => {
    platform.mockReturnValue("web");
    await render();
    expect(buttons().map((b) => b.textContent)).toEqual(["Soniox"]);
    expect(host.textContent).toContain(ts.reciteEngineAndroidOnly);
    expect(plugin.isAvailable).not.toHaveBeenCalled();
  });
});
