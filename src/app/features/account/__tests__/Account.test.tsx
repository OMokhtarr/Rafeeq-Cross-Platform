import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import Account from "../Account";
import { useSync } from "../../../core/context/SyncContext";
import { loadPlanAsync } from "../../hifz/hifz.service";
import { fetchAllNotes } from "../../../core/services/storage/notes.service";
import {
  exportBackupToFile,
  parseBackup,
  readBackupFile,
  restoreBackup,
  summarizeBackup,
} from "../../../core/services/storage/backup.service";
import { STRINGS } from "../../../core/i18n/strings";
import { App } from "@capacitor/app";
import { rateApp, shareApp } from "../../../core/services/native/app-share.service";

jest.mock("../../../core/context/SyncContext", () => ({ useSync: jest.fn() }));
jest.mock("@ionic/react", () => ({
  IonPage: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  IonContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  useIonViewWillEnter: () => {},
}));
jest.mock("react-router-dom", () => ({ useHistory: () => ({ push: jest.fn() }) }));
jest.mock("../../../shared/components/bottom-nav/BottomNavBar", () => () => null);
jest.mock("../StreakPanel", () => () => null);
jest.mock("../AccountIdentityRow", () => () => null);
jest.mock("../DeleteAccountSheet", () => () => null);
jest.mock("../../onboarding/usePageTour", () => ({ usePageTour: () => {} }));
jest.mock("../../onboarding/tourCatalog", () => ({ tourAttr: () => ({}) }));
jest.mock("../../hifz/hifz.service", () => ({
  loadPlanAsync: jest.fn(),
  settleHifzFreezes: jest.fn(),
}));
jest.mock("../../../core/services/storage/notes.service", () => ({
  fetchAllNotes: jest.fn(),
  deleteNote: jest.fn(),
}));
let mockPlatform = "web";
jest.mock("@capacitor/core", () => ({
  Capacitor: { getPlatform: () => mockPlatform },
  registerPlugin: () => ({}),
}));
jest.mock("../../../core/services/native/app-share.service", () => ({
  rateApp: jest.fn(),
  shareApp: jest.fn(),
}));
jest.mock("@capacitor/app", () => ({ App: { getInfo: jest.fn() } }));
jest.mock("../../../core/services/storage/backup.service", () => ({
  BackupError: class BackupError extends Error {},
  exportBackupToFile: jest.fn(),
  readBackupFile: jest.fn(),
  parseBackup: jest.fn(),
  restoreBackup: jest.fn(),
  summarizeBackup: jest.fn(),
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEEP_NOTE = STRINGS.ar.account.syncKeepNote;
let host: HTMLDivElement;
let root: Root;

async function openRestoreConfirm(active: boolean) {
  (useSync as jest.Mock).mockReturnValue({ active, status: "off", lastSyncedAt: null, syncNow: jest.fn() });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<Account />));
  const input = host.querySelector('input[type="file"]') as HTMLInputElement;
  const file = new File(["{}"], "backup.json", { type: "application/json" });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

// resetMocks is on, so every mock gets its behaviour here.
beforeEach(() => {
  mockPlatform = "web";
  (loadPlanAsync as jest.Mock).mockResolvedValue(null);
  (App.getInfo as jest.Mock).mockRejectedValue(new Error("Not implemented on web."));
  (fetchAllNotes as jest.Mock).mockResolvedValue([]);
  (readBackupFile as jest.Mock).mockResolvedValue("{}");
  (parseBackup as jest.Mock).mockReturnValue({});
  (summarizeBackup as jest.Mock).mockReturnValue({
    notes: 1, bookmarks: 0, hifzStreakDays: 0, hasHifzPlan: false,
    trackerDays: 0, azkarFavorites: 0, quizRangeSets: 0, exportedAt: "",
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

async function openAbout() {
  (useSync as jest.Mock).mockReturnValue({ active: false, status: "off", lastSyncedAt: null, syncNow: jest.fn() });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<Account />));
  const about = Array.from(host.querySelectorAll("button")).find((b) =>
    b.textContent?.includes("عن التطبيق"),
  ) as HTMLButtonElement;
  await act(async () => about.click());
}

describe("About Rafeeq", () => {
  it("shows the installed app's version and build number", async () => {
    (App.getInfo as jest.Mock).mockResolvedValue({ version: "1.1.0", build: "29" });
    await openAbout();
    expect(document.body.textContent).toContain("الإصدار 1.1.0 (29)");
  });

  it("shows no version line where there is no installed app (web)", async () => {
    await openAbout();
    expect(document.body.textContent).toContain("Rafeeq");
    expect(document.body.textContent).not.toContain("الإصدار");
  });
});

it("tells a synced device that the file adds to its account data", async () => {
  await openRestoreConfirm(true);
  expect(document.body.textContent).toContain(KEEP_NOTE);
});

it("shows no extra line when sync is not active", async () => {
  await openRestoreConfirm(false);
  expect(document.body.textContent).toContain("سيحل محتوى هذا الملف");
  expect(document.body.textContent).not.toContain(KEEP_NOTE);
});

it.each([true, false])("asks the restore to keep local items only while syncing (active: %s)", async (active) => {
  await openRestoreConfirm(active);
  const confirm = document.body.querySelector(".amod-request-submit") as HTMLButtonElement;

  await act(async () => confirm.click());

  expect(restoreBackup).toHaveBeenCalledWith(expect.anything(), { keepLocal: active });
});

describe("exporting a backup", () => {
  async function exportBackup() {
    (useSync as jest.Mock).mockReturnValue({ active: false, status: "off", lastSyncedAt: null, syncNow: jest.fn() });
    (exportBackupToFile as jest.Mock).mockResolvedValue("rafeeq-backup.json");
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => root.render(<Account />));
    const button = [...host.querySelectorAll("button.ac-row")].find(
      (b) => b.textContent === "تصدير بياناتي",
    ) as HTMLButtonElement;
    await act(async () => button.click());
    return host.querySelector(".ac-backup-msg")?.textContent;
  }

  it("names the file", async () => {
    expect(await exportBackup()).toBe("تم حفظ النسخة الاحتياطية: rafeeq-backup.json");
  });

  it("on iOS also says where in the Files app it is", async () => {
    mockPlatform = "ios";
    expect(await exportBackup()).toContain("«الملفات»");
  });
});

it("reloads the notes when sync changes them while the page is open", async () => {
  await openAbout();
  (fetchAllNotes as jest.Mock).mockClear();
  await act(async () => {
    window.dispatchEvent(new CustomEvent("rafeeq:sync-applied", { detail: { collections: ["notes"] } }));
  });
  expect(fetchAllNotes).toHaveBeenCalledTimes(1);
});

describe("Share group", () => {
  async function tapRow(label: string) {
    (useSync as jest.Mock).mockReturnValue({ active: false, status: "off", lastSyncedAt: null, syncNow: jest.fn() });
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => root.render(<Account />));
    const row = [...host.querySelectorAll("button.ac-row")].find(
      (b) => b.textContent === label,
    ) as HTMLButtonElement;
    await act(async () => row.click());
  }

  it.each([
    ["shared", undefined],
    ["cancelled", undefined],
    ["copied", "تم نسخ رابط التطبيق"],
    ["failed", "تعذرت مشاركة التطبيق"],
  ])("after the app is %s shows the right message", async (outcome, message) => {
    (shareApp as jest.Mock).mockResolvedValue(outcome);
    await tapRow("مشاركة التطبيق");
    expect(shareApp).toHaveBeenCalledTimes(1);
    expect(host.querySelector(".ac-backup-msg")?.textContent).toBe(message);
  });

  it("opens the store from the rate row", async () => {
    await tapRow("تقييم التطبيق");
    expect(rateApp).toHaveBeenCalledTimes(1);
  });
});
