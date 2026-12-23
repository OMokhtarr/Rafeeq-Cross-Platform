import { loadPickerTab, savePickerTab } from "../lastPickerTab";

describe("lastPickerTab", () => {
  beforeEach(() => localStorage.clear());

  it("opens on surahs the first time", () => {
    expect(loadPickerTab()).toBe("surah");
  });

  it.each(["surah", "juz", "hizb"] as const)("reopens on %s", (tab) => {
    savePickerTab(tab);
    expect(loadPickerTab()).toBe(tab);
  });

  it("falls back to surahs on an unknown stored value", () => {
    localStorage.setItem("rafiq_picker_tab_v1", "page");
    expect(loadPickerTab()).toBe("surah");
  });
});
