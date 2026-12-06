/**
 * The car seeks on the range timeline, and native must place that position on a verse even while
 * the WebView is frozen (phone locked). It can only do that with the brain's exact verse durations.
 */
import { pushVerseDurations } from "../native-audio-output";
import { DrivingMode } from "../../native/driving-mode.plugin";

jest.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => "android" },
}));
jest.mock("../../native/driving-mode.plugin", () => ({
  DrivingMode: { setVerseDurations: jest.fn() },
}));
jest.mock("../audio-cache.service", () => ({ getNativeAudioUri: jest.fn() }));
jest.mock("../audio-file-cache.service", () => ({ getColdStartUri: jest.fn() }));

const setVerseDurations = DrivingMode.setVerseDurations as jest.Mock;
const RANGE = [3, 4, 5].map((aya) => ({ sura: 2, aya }));

// CRA resets mock implementations before every test.
beforeEach(() => setVerseDurations.mockResolvedValue(undefined));

it("hands native each verse's duration in ms, keyed by verse", () => {
  pushVerseDurations("9", RANGE, [4.25, 10, 6.5]);
  expect(setVerseDurations).toHaveBeenCalledWith({
    reciter: "9",
    verses: "2:3,2:4,2:5",
    durationsMs: [4250, 10000, 6500],
  });
});

it("sends nothing when no duration resolved", () => {
  pushVerseDurations("9", RANGE, [0, 0, 0]);
  pushVerseDurations("9", [], []);
  expect(setVerseDurations).not.toHaveBeenCalled();
});
