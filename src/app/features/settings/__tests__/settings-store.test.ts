import {
  loadSettings,
  updateSettings,
  MUSHAF_OPTIONS,
  STORAGE_KEY,
} from "../settings-store";

beforeEach(() => localStorage.clear());

describe("settings store", () => {
  it("updateSettings changes only the patched key", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ azkarVibration: false }));
    updateSettings({ mushaf: "qpc_v4_tajweed" });
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) as string);
    expect(stored.mushaf).toBe("qpc_v4_tajweed");
    expect(stored.azkarVibration).toBe(false);
  });

  it("updateSettings tells same-tab listeners", () => {
    const heard = jest.fn();
    window.addEventListener("rafiq-settings-changed", heard);
    updateSettings({ showTajweedColors: false });
    window.removeEventListener("rafiq-settings-changed", heard);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("a retired mushaf kind loads as 1405", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ mushaf: "qpc_v1" }));
    expect(loadSettings().mushaf).toBe("madani_1405_tajweed");
  });

  it("lists 1405 first", () => {
    expect(MUSHAF_OPTIONS.map((m) => m.kind)).toEqual([
      "madani_1405_tajweed",
      "qpc_v4_tajweed",
    ]);
  });

  it("settings saved before tajweed notes load with them on", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ showTajweedColors: false }));
    expect(loadSettings().tajweedNotes).toBe(true);
  });
});
