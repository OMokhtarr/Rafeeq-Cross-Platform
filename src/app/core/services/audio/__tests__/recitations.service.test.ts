import { RafeeqRecite } from "../stt/ondevice.plugin";
import {
  finishRecording,
  listRecitations,
  loadSound,
  saveRecitation,
  type SavedRecitation,
} from "../recitations.service";

jest.mock("../stt/ondevice.plugin", () => ({
  RafeeqRecite: {
    finishRecording: jest.fn(),
    saveRecording: jest.fn(),
    listRecordings: jest.fn(),
    deleteRecording: jest.fn(),
    discardRecording: jest.fn(),
    recordingPath: jest.fn(),
  },
}));
jest.mock("@capacitor/core", () => ({
  Capacitor: {
    getPlatform: () => "android",
    convertFileSrc: (path: string) => `https://localhost/_capacitor_file_${path}`,
  },
}));
const native = RafeeqRecite as jest.Mocked<typeof RafeeqRecite>;

const saved = (id: string, recordedAt: string): SavedRecitation => ({
  version: 1,
  id,
  recordedAt,
  durationMs: 9000,
  from: { sura: 3, aya: 23 },
  to: { sura: 3, aya: 25 },
  slips: [{ key: "3:24:2", kind: "missed" }],
  ayahs: [{ sura: 3, aya: 23, startMs: 0, endMs: 9000 }],
});

/** The native calls made, in order. */
let calls: string[];
beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "log").mockImplementation(() => {});
  calls = [];
  native.saveRecording.mockImplementation(async ({ id }) => { calls.push(`save ${id}`); });
  native.deleteRecording.mockImplementation(async ({ id }) => { calls.push(`delete ${id}`); });
});

it("hands on the recording, or null when there is none", async () => {
  native.finishRecording.mockResolvedValueOnce({ recording: { id: "a", durationMs: 5 } });
  expect(await finishRecording()).toEqual({ id: "a", durationMs: 5 });
  native.finishRecording.mockResolvedValueOnce({ recording: null });
  expect(await finishRecording()).toBeNull();
});

it("saves the details with the sound, then deletes the oldest", async () => {
  const details = saved("new", "2026-12-29T10:00:00.000Z");
  await saveRecitation(details, "old");
  expect(calls).toEqual(["save new", "delete old"]);
  expect(JSON.parse(native.saveRecording.mock.calls[0][0].details)).toEqual(details);
});

it("keeps the oldest when saving fails", async () => {
  native.saveRecording.mockRejectedValue(new Error("disk full"));
  await expect(saveRecitation(saved("new", "2026-12-29T10:00:00.000Z"), "old")).rejects.toThrow();
  expect(native.deleteRecording).not.toHaveBeenCalled();
});

it("is saved even when the oldest cannot be deleted", async () => {
  native.deleteRecording.mockRejectedValue(new Error("busy"));
  await expect(
    saveRecitation(saved("new", "2026-12-29T10:00:00.000Z"), "old"),
  ).resolves.toBeUndefined();
});

it("lists the newest first and leaves out what it cannot read", async () => {
  const older = saved("a", "2026-12-20T10:00:00.000Z");
  const newer = saved("b", "2026-12-28T10:00:00.000Z");
  native.listRecordings.mockResolvedValue({
    details: [
      JSON.stringify(older),
      "{broken",
      "null",
      JSON.stringify({ ...newer, version: 2 }),
      JSON.stringify({ version: 1, id: "c" }),
      JSON.stringify(newer),
    ],
  });
  expect(await listRecitations()).toEqual([newer, older]);
});

describe("loadSound", () => {
  const made: Blob[] = [];
  beforeEach(() => {
    made.length = 0;
    URL.createObjectURL = jest.fn((blob: Blob) => { made.push(blob); return "blob:sound"; }) as never;
  });
  const answer = (status: number, bytes = 3) => {
    global.fetch = jest.fn(async () => ({
      ok: status === 200, status, arrayBuffer: async () => new ArrayBuffer(bytes),
    })) as never;
  };

  it("gives a sound to play, with the type its file has", async () => {
    answer(200);
    native.recordingPath.mockResolvedValueOnce({ path: "/x/a.m4a" });
    expect(await loadSound("a")).toBe("blob:sound");
    expect(global.fetch).toHaveBeenCalledWith("https://localhost/_capacitor_file_/x/a.m4a");
    native.recordingPath.mockResolvedValueOnce({ path: "/x/a.wav" });
    await loadSound("a");
    expect(made.map((b) => b.type)).toEqual(["audio/mp4", "audio/wav"]);
  });

  it("fails when the file is gone", async () => {
    answer(404);
    native.recordingPath.mockResolvedValue({ path: "/x/a.m4a" });
    await expect(loadSound("a")).rejects.toThrow();
  });

  // Capacitor's iOS file server answers for a sound file without an HTTP status.
  it("takes a sound that comes without a status, as on the iPhone", async () => {
    answer(0);
    native.recordingPath.mockResolvedValue({ path: "/x/a.m4a" });
    expect(await loadSound("a")).toBe("blob:sound");
    expect(made[0].size).toBe(3);
  });

  it("fails when nothing comes without a status", async () => {
    answer(0, 0);
    native.recordingPath.mockResolvedValue({ path: "/x/a.m4a" });
    await expect(loadSound("a")).rejects.toThrow();
  });
});
