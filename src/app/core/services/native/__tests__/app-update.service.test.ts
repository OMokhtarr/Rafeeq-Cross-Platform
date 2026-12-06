// The native plugin is mocked so the service's own rules are what get tested.
// Mocks are created inside the factory (jest hoists it); resetMocks clears
// their behaviour before each test, so every test sets what it needs.
jest.mock("@capacitor/core", () => {
  const plugin = { check: jest.fn(), openStore: jest.fn() };
  return {
    registerPlugin: () => plugin,
    Capacitor: { getPlatform: jest.fn() },
  };
});

import { Capacitor, registerPlugin } from "@capacitor/core";
import {
  DISMISSED_KEY,
  checkForUpdate,
  markOffered,
  openStore,
  shouldOffer,
} from "../app-update.service";

const plugin = registerPlugin("RafeeqUpdate") as unknown as Record<string, jest.Mock>;
const platform = Capacitor.getPlatform as jest.Mock;

beforeEach(() => {
  localStorage.clear();
  platform.mockReturnValue("android");
});

describe("checkForUpdate", () => {
  it("returns the offered code on Android", async () => {
    plugin.check.mockResolvedValue({ available: true, availableVersionCode: 28 });
    await expect(checkForUpdate()).resolves.toBe(28);
  });

  it("returns null when no update", async () => {
    plugin.check.mockResolvedValue({ available: false });
    await expect(checkForUpdate()).resolves.toBeNull();
  });

  it("returns null when the plugin rejects", async () => {
    plugin.check.mockRejectedValue(new Error("not installed from Play"));
    await expect(checkForUpdate()).resolves.toBeNull();
  });

  it("returns null off Android without calling the plugin", async () => {
    platform.mockReturnValue("web");
    await expect(checkForUpdate()).resolves.toBeNull();
    expect(plugin.check).not.toHaveBeenCalled();
  });
});

describe("shouldOffer", () => {
  it("offers when nothing was dismissed", () => {
    expect(shouldOffer(28)).toBe(true);
  });

  it("does not offer the version already dismissed", () => {
    localStorage.setItem(DISMISSED_KEY, "28");
    expect(shouldOffer(28)).toBe(false);
  });

  it("offers a newer version than the one dismissed", () => {
    localStorage.setItem(DISMISSED_KEY, "28");
    expect(shouldOffer(29)).toBe(true);
  });

  it("does not offer when there is no update", () => {
    expect(shouldOffer(null)).toBe(false);
  });

  it("ignores a corrupt stored value", () => {
    localStorage.setItem(DISMISSED_KEY, "abc");
    expect(shouldOffer(28)).toBe(true);
  });
});

it("markOffered stores the code", () => {
  markOffered(28);
  expect(localStorage.getItem(DISMISSED_KEY)).toBe("28");
});

it("openStore swallows a rejection", async () => {
  plugin.openStore.mockRejectedValue(new Error("no store"));
  await expect(openStore()).resolves.toBeUndefined();
});
