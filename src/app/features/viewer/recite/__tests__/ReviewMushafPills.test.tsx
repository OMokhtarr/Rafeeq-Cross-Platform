import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { LanguageProvider } from "../../../../core/context/LanguageContext";
import type { ReviewItem } from "../../../../core/hooks/recite/shared/reciteReview";
import { STRINGS } from "../../../../core/i18n/strings";
import ReviewMushafPills from "../ReviewMushafPills";
import type { ReviewSession } from "../reviewSession";
import type { RecitationPlayer } from "../useRecitationPlayer";

jest.mock("../../../../core/services/data/metadata.service", () => ({
  getSurahNameIn: (sura: number) => `S${sura}`,
}));
jest.mock("../../../../core/services/data/quran.service", () => ({
  getCorpusAyahWords: async () => Array(10).fill("w"),
}));
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const en = STRINGS.en.mushaf;

const slip: ReviewItem = { key: "2:5:4", sura: 2, aya: 5, wordIndex: 4, kind: "madd" };
const unplaced: ReviewItem = { key: "2:6:0", sura: 2, aya: 6, wordIndex: 0, kind: "missed" };
const session: ReviewSession = {
  id: "a",
  saved: false,
  recordedAt: "2026-12-29T10:00:00.000Z",
  durationMs: 10_000,
  sound: "ready",
  from: { sura: 2, aya: 5 },
  to: { sura: 2, aya: 6 },
  slips: [slip, unplaced],
  spans: [{ sura: 2, aya: 5, startMs: 2000, endMs: 6000 }],
};
const player: RecitationPlayer = {
  playing: false, timeMs: 0, ayah: null, missing: false,
  play: jest.fn(), seek: jest.fn(), stop: jest.fn(),
};
const on = { onHearReciter: jest.fn(), onStopReciter: jest.fn(), onBack: jest.fn() };

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  jest.clearAllMocks();
  localStorage.setItem("rafiq_lang_v1", "en");
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));
const show = (props: Partial<React.ComponentProps<typeof ReviewMushafPills>> = {}) =>
  act(async () =>
    root.render(
      <LanguageProvider>
        <ReviewMushafPills
          session={session}
          player={player}
          picked={null}
          page={2}
          hearing={null}
          loadingReciter={false}
          {...on}
          {...props}
        />
      </LanguageProvider>,
    ),
  );
const bottom = () => host.querySelector(".rec-pill--bottom");
const button = (text: string) =>
  [...host.querySelectorAll("button")].find((b) => b.textContent === text);

it("shows what was recited, and the player beside the page number", async () => {
  await show();
  expect(host.querySelector(".rec-pill--top")?.textContent).toContain("S2 5–6");
  expect(bottom()?.classList).toContain("rec-pill--even");
  expect(bottom()?.querySelector('input[type="range"]')).not.toBeNull();
  await show({ page: 3 });
  expect(bottom()?.classList).toContain("rec-pill--odd");
});

it("shows a picked slip in the player's place", async () => {
  await show({ picked: slip });
  expect(bottom()?.querySelector("input")).toBeNull();
  expect(bottom()?.textContent).toContain(en.slipMadd);
  expect(bottom()?.textContent).toContain(en.mistakeAyah("5"));
  act(() => button(en.me)!.click());
  expect(player.play).toHaveBeenCalledWith(expect.objectContaining({ from: expect.any(Number) }));
  act(() => button(en.reciter)!.click());
  expect(on.onHearReciter).toHaveBeenCalledWith(2, 5);
});

it("stops the one that sounds", async () => {
  await show({ picked: slip, player: { ...player, playing: true, ayah: "2:5" } });
  act(() => button(en.me)!.click());
  expect(player.stop).toHaveBeenCalledTimes(1);
  await show({ picked: slip, hearing: "2:5" });
  act(() => button(en.reciter)!.click());
  expect(on.onStopReciter).toHaveBeenCalledTimes(1);
});

it("has no Me for an ayah without a place in the sound, nor without a sound", async () => {
  await show({ picked: unplaced });
  expect([button(en.me), !!button(en.reciter)]).toEqual([undefined, true]);
  await show({ picked: slip, session: { ...session, sound: "none" } });
  expect(button(en.me)).toBeUndefined();
  await show({ picked: slip, player: { ...player, missing: true } });
  expect(button(en.me)).toBeUndefined();
});

it("says why there is no player, and leaves the band empty where nothing is ever recorded", async () => {
  await show({ player: { ...player, missing: true } });
  expect(bottom()?.textContent).toBe(en.soundMissing);
  await show({ session: { ...session, sound: "preparing" } });
  expect(bottom()?.textContent).toBe(en.soundPreparing);
  await show({ session: { ...session, sound: "unsupported" } });
  expect(bottom()).toBeNull();
});
