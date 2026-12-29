import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { loadSound } from "../../../../core/services/audio/recitations.service";
import { playRange } from "../../../../core/hooks/recite/shared/ayahTimeline";
import { useRecitationPlayer } from "../useRecitationPlayer";
import type { ReviewSession } from "../reviewSession";

jest.mock("../../../../core/services/audio/recitations.service", () => ({ loadSound: jest.fn() }));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

class FakeAudio extends EventTarget {
  static last: FakeAudio;
  currentTime = 0;
  readyState = 1;
  preload = "";
  paused = true;
  constructor(public src: string) {
    super();
    FakeAudio.last = this;
  }
  load() {}
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

const session = (over: Partial<ReviewSession> = {}): ReviewSession => ({
  id: "a",
  saved: false,
  recordedAt: "2026-12-29T10:00:00.000Z",
  durationMs: 9000,
  sound: "ready",
  from: { sura: 3, aya: 23 },
  to: { sura: 3, aya: 24 },
  slips: [],
  spans: [
    { sura: 3, aya: 23, startMs: 0, endMs: 4000 },
    { sura: 3, aya: 24, startMs: 4000, endMs: 9000 },
  ],
  ...over,
});

let player: ReturnType<typeof useRecitationPlayer>;
const Harness: React.FC<{ session: ReviewSession | null }> = ({ session }) => {
  player = useRecitationPlayer(session);
  return null;
};
let root: Root;
const render = (s: ReviewSession | null) =>
  act(async () => root.render(<Harness session={s} />));
/** The sound has played up to `ms`. */
const heard = (ms: number) =>
  act(async () => {
    FakeAudio.last.currentTime = ms / 1000;
    jest.advanceTimersByTime(250);
  });
const revoke = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  (globalThis as unknown as { Audio: unknown }).Audio = FakeAudio;
  URL.revokeObjectURL = revoke;
  revoke.mockClear();
  (loadSound as jest.Mock).mockReset().mockImplementation(async (id: string) => `blob:${id}`);
  root = createRoot(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  jest.useRealTimers();
});

it("plays one range, from its start to its end", async () => {
  await render(session());
  act(() => player.play({ ayah: "3:24", from: 3500, to: 9000 }));
  expect(FakeAudio.last.currentTime).toBe(3.5);
  expect(player.playing).toBe(true);
  // The half second before the ayah still belongs to it.
  expect(player.ayah).toBe("3:24");
  await heard(8900);
  expect(player.playing).toBe(true);
  await heard(9000);
  expect(player.playing).toBe(false);
  expect(FakeAudio.last.paused).toBe(true);
  expect(player.ayah).toBeNull();
});

it("names the ayah asked for, however short it is beside its neighbours", async () => {
  // As at the start of Al-Fajr: two ayahs heard at once, then one under a second.
  const spans = [[1, 0, 4000], [2, 0, 4000], [3, 4000, 4700], [4, 4700, 7500]].map(
    ([aya, startMs, endMs]) => ({ sura: 89, aya, startMs, endMs }),
  );
  await render(session({ spans }));
  for (const aya of [1, 2, 3, 4]) {
    act(() => player.play(playRange(spans, 89, aya, 9000)!));
    expect(player.ayah).toBe(`89:${aya}`);
  }
});

it("plays on from where it was, and follows the ayahs", async () => {
  await render(session());
  act(() => player.play());
  await heard(1000);
  expect([player.ayah, player.timeMs]).toEqual(["3:23", 1000]);
  await heard(4100);
  expect(player.ayah).toBe("3:24");
  act(() => player.stop());
  expect(player.playing).toBe(false);
  act(() => player.play());
  expect(FakeAudio.last.currentTime).toBeCloseTo(4.1);
  await act(async () => void FakeAudio.last.dispatchEvent(new Event("ended")));
  expect([player.playing, player.timeMs]).toEqual([false, 0]);
});

it("can be moved to a place", async () => {
  await render(session());
  act(() => player.seek(5000));
  expect(player.timeMs).toBe(5000);
  act(() => player.play());
  expect(FakeAudio.last.currentTime).toBe(5);
});

it("a place chosen while an ayah plays goes on past that ayah", async () => {
  await render(session());
  act(() => player.play({ ayah: "3:23", from: 0, to: 5000 }));
  act(() => player.seek(6000));
  await heard(6200);
  expect(player.playing).toBe(true);
});

it("tapped before the sound has loaded, plays once it has", async () => {
  let loaded: (url: string) => void = () => {};
  (loadSound as jest.Mock).mockReturnValue(new Promise((resolve) => { loaded = resolve; }));
  await render(session());
  act(() => player.play({ ayah: "3:24", from: 4000, to: 9000 }));
  expect(player.playing).toBe(true);
  await act(async () => loaded("blob:a"));
  expect(FakeAudio.last.paused).toBe(false);
  expect(FakeAudio.last.currentTime).toBe(4);
});

it("lets go of the sound when the session changes and on leaving", async () => {
  await render(session());
  act(() => player.play());
  const first = FakeAudio.last;
  await render(session({ id: "b" }));
  expect(first.paused).toBe(true);
  expect(player.playing).toBe(false);
  expect(revoke).toHaveBeenLastCalledWith("blob:a");
  act(() => root.unmount());
  expect(revoke).toHaveBeenLastCalledWith("blob:b");
  root = createRoot(document.createElement("div"));
});

it("saving does not interrupt it", async () => {
  await render(session());
  act(() => player.play());
  await render(session({ saved: true }));
  expect(player.playing).toBe(true);
  expect(loadSound).toHaveBeenCalledTimes(1);
});

it("says when the sound is gone", async () => {
  (loadSound as jest.Mock).mockRejectedValue(new Error("gone"));
  await render(session());
  expect(player.missing).toBe(true);
  act(() => player.play());
  expect(player.playing).toBe(false);
});

it("loads nothing without a sound", async () => {
  await render(session({ id: null, sound: "preparing" }));
  await render(null);
  expect(loadSound).not.toHaveBeenCalled();
});
