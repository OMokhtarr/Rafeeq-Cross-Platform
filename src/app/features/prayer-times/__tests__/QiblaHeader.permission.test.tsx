import React from "react";
import { createRoot, Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import QiblaHeader from "../QiblaHeader";
import { LanguageProvider } from "../../../core/context/LanguageContext";
import { STRINGS } from "../../../core/i18n/strings";

// iOS 13+: the compass sensor is silent until a tap grants access.
let mockNeedsPermission = true;
const mockRequestPermission = jest.fn();
const mockWatchHeading = jest.fn();
jest.mock("../../../core/services/prayer/qibla.service", () => ({
  loadQibla: async () => ({ hasLocation: true, bearing: 135, magneticBearing: 131 }),
  headingNeedsPermission: () => mockNeedsPermission,
  requestHeadingPermission: () => mockRequestPermission(),
  watchHeading: (...args: unknown[]) => mockWatchHeading(...args),
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const tp = STRINGS.en.prayerTimes;
const flush = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));
const turnOnButton = () =>
  Array.from(document.querySelectorAll("button")).find(
    (b) => b.textContent === tp.qiblaTurnOnCompass,
  );

let root: Root;
beforeEach(() => {
  mockNeedsPermission = true;
  mockRequestPermission.mockReset().mockResolvedValue(true);
  mockWatchHeading.mockReset().mockReturnValue(() => {});
  localStorage.clear();
  localStorage.setItem("rafiq_lang_v1", "en");
  const host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
});

const renderHeader = async () => {
  act(() =>
    root.render(
      <LanguageProvider>
        <QiblaHeader
          placeName="Cairo"
          onUpdateLocation={() => {}}
          locating={false}
          next={null}
          times={[]}
          now={Date.now()}
        />
      </LanguageProvider>,
    ),
  );
  await flush();
};

it("waits for a tap before reading the compass, then starts it", async () => {
  await renderHeader();

  // Listening now would hear nothing and call a working compass missing.
  expect(mockWatchHeading).not.toHaveBeenCalled();
  expect(document.body.textContent).not.toContain(tp.qiblaNoSensor);
  expect(document.querySelector(".qh-bearing")?.textContent).toBe("135°");

  await act(async () => {
    turnOnButton()!.click();
  });
  await flush();

  expect(mockRequestPermission).toHaveBeenCalledTimes(1);
  expect(mockWatchHeading).toHaveBeenCalledTimes(1);
  expect(turnOnButton()).toBeUndefined();
});

it("shows no button where no permission is needed", async () => {
  mockNeedsPermission = false;
  await renderHeader();

  expect(turnOnButton()).toBeUndefined();
  expect(mockWatchHeading).toHaveBeenCalledTimes(1);
});

it("keeps turning to a new heading after a single reading, then rests", async () => {
  mockNeedsPermission = false;
  let frames: FrameRequestCallback[] = [];
  const raf = jest
    .spyOn(window, "requestAnimationFrame")
    .mockImplementation((cb) => frames.push(cb));
  await renderHeader();
  const onHeading = mockWatchHeading.mock.calls[0][0];
  const angle = () =>
    Number(
      document.querySelector<SVGGElement>(".qh-rotor")!.style.transform.match(/-?[\d.]+/)![0],
    );

  act(() => onHeading({ heading: 0, absolute: true }));
  expect(angle()).toBe(131);
  frames = [];
  act(() => onHeading({ heading: 90, absolute: true }));

  let at = performance.now();
  let drawnFrames = 0;
  while (frames.length > 0 && drawnFrames < 200) {
    const due = frames;
    frames = [];
    at += 16;
    drawnFrames++;
    act(() => due.forEach((cb) => cb(at)));
  }

  expect(angle()).toBeCloseTo(41, 0);
  expect(drawnFrames).toBeLessThan(100);
  raf.mockRestore();
});
