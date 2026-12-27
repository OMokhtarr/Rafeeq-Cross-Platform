import { bestDurationMs, getRangeDurations } from "../audio-duration.service";
import * as api from "../../api/quran-data-provider";
import { idb } from "../../storage/idb.service";

jest.mock("../../api/quran-data-provider", () => ({
  fetchAudioTimestamp: jest.fn(),
  fetchChapterVerseDurations: jest.fn(),
}));
jest.mock("../../storage/idb.service", () => ({ idb: { get: jest.fn(), put: jest.fn() } }));

const mockedApi = api as jest.Mocked<typeof api>;
const mockedIdb = idb as jest.Mocked<typeof idb>;
const verses = (...ayas: number[]) => ayas.map((aya) => ({ sura: 4, aya }));

beforeEach(() => {
  const store = new Map<string, unknown>();
  mockedIdb.get.mockImplementation(async (_s: string, key: unknown) => store.get(key as string) as never);
  mockedIdb.put.mockImplementation(async (_s: string, rec: unknown) => {
    store.set((rec as { key: string }).key, rec);
    return undefined as never;
  });
  mockedApi.fetchChapterVerseDurations.mockResolvedValue({
    files: new Map([["4:108", 26_500], ["4:109", 197_500]]),
    recording: new Map([["4:108", 21_200], ["4:109", 32_900]]),
  });
  mockedApi.fetchAudioTimestamp.mockResolvedValue({ timestampFrom: 1_000, timestampTo: 9_000 });
});

it("prefers a verse file's length unless the recording shows it is far too long", () => {
  expect(bestDurationMs(26_500, 21_200)).toBe(26_500);
  expect(bestDurationMs(197_500, 32_900)).toBe(32_900);
  expect(bestDurationMs(9_500, undefined)).toBe(9_500);
  expect(bestDurationMs(undefined, 7_000)).toBe(7_000);
  expect(bestDurationMs()).toBe(0);
});

it("looks a surah's verses up together, and only once", async () => {
  const expected = { perVerseSec: [26.5, 32.9], totalSec: 59.4 };
  expect(await getRangeDurations("2", verses(108, 109))).toEqual(expected);
  expect(await getRangeDurations("2", verses(108, 109))).toEqual(expected);
  expect(mockedApi.fetchChapterVerseDurations).toHaveBeenCalledTimes(1);
  expect(mockedApi.fetchAudioTimestamp).not.toHaveBeenCalled();
});

it("looks up on its own a verse the surah's lookup didn't cover", async () => {
  expect((await getRangeDurations("2", verses(109, 110))).perVerseSec).toEqual([32.9, 8]);
  expect(mockedApi.fetchAudioTimestamp).toHaveBeenCalledTimes(1);
});

it("still looks verses up one by one when the surah's lookup fails", async () => {
  mockedApi.fetchChapterVerseDurations.mockRejectedValue(new Error("offline"));
  expect((await getRangeDurations("2", verses(108, 109))).perVerseSec).toEqual([8, 8]);
});
