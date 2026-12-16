/**
 * The downloads screen's view of saved audio: counts per surah, deleting one surah, clearing all.
 * The apps keep audio as files, the web in IndexedDB, and each must report and delete its own.
 */
import {
  clearAllCachedAudio,
  countCachedAudio,
  deleteCachedSurah,
  getCachedCountsPerSurah,
} from "../audio-cache.service";
import { deleteCachedReciterFiles } from "../audio-file-cache.service";
import { Filesystem } from "@capacitor/filesystem";
import { Capacitor } from "@capacitor/core";
import { idb } from "../../storage/idb.service";

jest.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: jest.fn(), getPlatform: jest.fn(), convertFileSrc: (s: string) => s },
}));
jest.mock("@capacitor/filesystem", () => ({
  Directory: { Data: "DATA", LibraryNoCloud: "LIBRARY_NO_CLOUD" },
  Filesystem: { readdir: jest.fn(), deleteFile: jest.fn(), rmdir: jest.fn() },
}));
jest.mock("../../storage/idb.service", () => ({
  idb: { getAllKeys: jest.fn(), delete: jest.fn(), clear: jest.fn(), count: jest.fn() },
}));
jest.mock("../../data/quran.service", () => ({ fetchAudioForAyah: jest.fn() }));
jest.mock("../../sync/sync-state.service", () => ({ isTracked: jest.fn() }));
jest.mock("../../sync/content-sync.service", () => ({ bootstrapResource: jest.fn() }));

const fs = Filesystem as jest.Mocked<typeof Filesystem>;
const db = idb as jest.Mocked<typeof idb>;
const runningOn = (platform: "android" | "ios" | "web") => {
  (Capacitor.isNativePlatform as jest.Mock).mockReturnValue(platform !== "web");
  (Capacitor.getPlatform as jest.Mock).mockReturnValue(platform);
};
const files = (...names: string[]) =>
  fs.readdir.mockResolvedValue({ files: names.map((name) => ({ name })) } as never);

beforeEach(() => {
  fs.deleteFile.mockResolvedValue(undefined);
  fs.rmdir.mockResolvedValue(undefined);
  db.delete.mockResolvedValue(undefined);
  db.clear.mockResolvedValue(undefined);
});

describe("on Android (saved as files)", () => {
  beforeEach(() => runningOn("android"));

  it("counts one reciter's saved verses per surah", async () => {
    files("4_1_1.mp3", "4_1_2.mp3", "4_2_255.mp3", "7_1_1.mp3", "notes.txt");
    await expect(getCachedCountsPerSurah("4")).resolves.toEqual({ 1: 2, 2: 1 });
  });

  it("counts every reciter's verses for the total", async () => {
    files("4_1_1.mp3", "7_1_1.mp3", "7_1_2.mp3");
    await expect(countCachedAudio()).resolves.toBe(3);
  });

  it("reports nothing saved before the folder exists", async () => {
    fs.readdir.mockRejectedValue(new Error("Directory does not exist"));
    await expect(countCachedAudio()).resolves.toBe(0);
    await expect(getCachedCountsPerSurah("4")).resolves.toEqual({});
  });

  it("deletes only the chosen surah for the chosen reciter", async () => {
    files("4_1_1.mp3", "4_1_2.mp3", "4_18_1.mp3", "7_1_1.mp3");
    await deleteCachedSurah("4", 1);
    const deleted = fs.deleteFile.mock.calls.map(([o]) => o.path).sort();
    expect(deleted).toEqual(["quran-audio/4_1_1.mp3", "quran-audio/4_1_2.mp3"]);
  });

  it("clears the whole audio folder", async () => {
    await clearAllCachedAudio();
    expect(fs.rmdir).toHaveBeenCalledWith({ path: "quran-audio", directory: "DATA", recursive: true });
  });
});

// The folder the native player reads (RecitationFiles.swift), which iCloud doesn't back up.
describe("on iPhone (saved as files, outside the backed-up folders)", () => {
  beforeEach(() => runningOn("ios"));

  it("counts and deletes a surah there", async () => {
    files("4_1_1.mp3", "4_18_1.mp3");
    await expect(getCachedCountsPerSurah("4")).resolves.toEqual({ 1: 1, 18: 1 });
    await deleteCachedSurah("4", 1);
    expect(fs.readdir).toHaveBeenCalledWith({ path: "quran-audio", directory: "LIBRARY_NO_CLOUD" });
    expect(fs.deleteFile.mock.calls).toEqual([
      [{ path: "quran-audio/4_1_1.mp3", directory: "LIBRARY_NO_CLOUD" }],
    ]);
  });

  it("deletes one reciter's corrected recitation, and no other's", async () => {
    files("4_1_1.mp3", "4_18_1.mp3", "14_1_1.mp3");
    await deleteCachedReciterFiles("4");
    expect(fs.deleteFile.mock.calls.map(([o]) => o.path)).toEqual([
      "quran-audio/4_1_1.mp3",
      "quran-audio/4_18_1.mp3",
    ]);
  });
});

describe("on the web (saved in IndexedDB)", () => {
  beforeEach(() => runningOn("web"));

  it("deletes only the chosen surah's records for the chosen reciter", async () => {
    db.getAllKeys.mockResolvedValue(["4:1:1", "4:1:2", "4:18:1", "7:1:1", "4:11:1"]);
    await deleteCachedSurah("4", 1);
    expect(db.delete.mock.calls.map(([, k]) => k).sort()).toEqual(["4:1:1", "4:1:2"]);
    expect(fs.deleteFile).not.toHaveBeenCalled();
  });

  it("clears the store without touching files", async () => {
    await clearAllCachedAudio();
    expect(db.clear).toHaveBeenCalled();
    expect(fs.rmdir).not.toHaveBeenCalled();
  });
});
