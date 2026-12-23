/**
 * The tab last open on the surah / juz / hizb picker, so the picker reopens
 * on the list the reader uses. Kept on this device only.
 */
export type PickerTab = "surah" | "juz" | "hizb";

const PICKER_TAB_KEY = "rafiq_picker_tab_v1";

export function savePickerTab(tab: PickerTab): void {
  try {
    localStorage.setItem(PICKER_TAB_KEY, tab);
  } catch {}
}

export function loadPickerTab(): PickerTab {
  try {
    const raw = localStorage.getItem(PICKER_TAB_KEY);
    return raw === "juz" || raw === "hizb" ? raw : "surah";
  } catch {
    return "surah";
  }
}
