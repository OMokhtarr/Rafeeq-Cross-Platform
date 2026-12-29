import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { LanguageProvider } from "../../../../core/context/LanguageContext";
import { STRINGS } from "../../../../core/i18n/strings";
import { reviewWord, type ReviewItem } from "../../../../core/hooks/recite/shared/reciteReview";
import ReciteReview from "../ReciteReview";
import type { ReviewSession } from "../reviewSession";
import type { RecitationPlayer } from "../useRecitationPlayer";

jest.mock("../../../../core/services/data/metadata.service", () => ({
  getSurahNameIn: (sura: number) => `S${sura}`,
}));
jest.mock("../../../../core/hooks/recite/shared/reciteReview", () => ({ reviewWord: jest.fn() }));
jest.mock("../../../../core/services/data/quran.service", () => ({
  getCorpusAyahWords: async () => Array(10).fill("w"),
}));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const en = STRINGS.en.mushaf;

const items: ReviewItem[] = [
  { key: "2:5:1", sura: 2, aya: 5, wordIndex: 1, kind: "missed" },
  { key: "2:5:4", sura: 2, aya: 5, wordIndex: 4, kind: "madd" },
  { key: "2:6:0", sura: 2, aya: 6, wordIndex: 0, kind: "vowel" },
];
const session = (over: Partial<ReviewSession> = {}): ReviewSession => ({
  id: "a",
  saved: false,
  recordedAt: "2026-12-29T10:00:00.000Z",
  durationMs: 10_000,
  sound: "ready",
  from: { sura: 2, aya: 5 },
  to: { sura: 2, aya: 6 },
  slips: items,
  spans: [{ sura: 2, aya: 5, startMs: 2000, endMs: 6000 }],
  ...over,
});
const player: RecitationPlayer = {
  playing: false, timeMs: 0, ayah: null, missing: false,
  play: jest.fn(), seek: jest.fn(), stop: jest.fn(),
};
const on = {
  onHearReciter: jest.fn(),
  onStopReciter: jest.fn(),
  onShowPage: jest.fn(),
  onBack: jest.fn(),
};

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  jest.clearAllMocks();
  (reviewWord as jest.Mock).mockImplementation(async (i: ReviewItem) => `word${i.wordIndex}`);
  localStorage.setItem("rafiq_lang_v1", "en");
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const show = (
  s: ReviewSession,
  props: { hearing?: string | null; player?: Partial<RecitationPlayer> } = {},
) =>
  act(async () =>
    root.render(
      <LanguageProvider>
        <ReciteReview
          session={s}
          hearing={props.hearing ?? null}
          loadingReciter={false}
          {...on}
          player={{ ...player, ...props.player }}
        />
      </LanguageProvider>,
    ),
  );
const buttons = (text: string) =>
  [...host.querySelectorAll("button")].filter((b) => (b.textContent || b.getAttribute("aria-label"))?.includes(text));
const player$ = () => host.querySelector(".rec-track");

it("lists the slips by ayah, with their words and names", async () => {
  await show(session());
  expect(host.querySelector(".rec-review-title")?.textContent).toBe("S2 5–6");
  expect([...host.querySelectorAll("h3")].map((h) => h.textContent)).toEqual(["S2 5", "S2 6"]);
  expect([...host.querySelectorAll(".rec-review-row")].map((r) => r.textContent)).toEqual([
    "Missed wordword1", "Madd too shortword4", "Wrong harakahword0",
  ]);
  expect(host.querySelectorAll(".rec-review-row .slip-icon--tajweed")).toHaveLength(2);
  expect(host.textContent).toContain(en.reviewLimits);
});

it("plays my recitation of an ayah, with a little before and after", async () => {
  await show(session());
  expect(buttons(en.hearMe)).toHaveLength(1);
  act(() => buttons(en.hearMe)[0].click());
  expect(player.play).toHaveBeenCalledWith({ ayah: "2:5", from: 1500, to: 7000 });
});

it("the ayah being heard has a stop button", async () => {
  await show(session(), { player: { playing: true, ayah: "2:5" } });
  expect(buttons(en.hearMe)).toHaveLength(0);
  act(() => host.querySelector<HTMLElement>(".rec-review-me")!.click());
  expect(player.stop).toHaveBeenCalledTimes(1);

  await show(session(), { hearing: "2:6" });
  expect(buttons(en.hearReciter)).toHaveLength(1);
  act(() => host.querySelectorAll<HTMLElement>(".rec-review-reciter")[1].click());
  expect(on.onStopReciter).toHaveBeenCalledTimes(1);
});

it("the reciter can be heard for every ayah", async () => {
  await show(session());
  act(() => buttons(en.hearReciter)[1].click());
  expect(on.onHearReciter).toHaveBeenCalledWith(2, 6);
  expect(on.onShowPage).not.toHaveBeenCalled();
});

it("a word goes to its page, and so does the book", async () => {
  await show(session());
  act(() => buttons("word4")[0].click());
  expect(on.onShowPage).toHaveBeenLastCalledWith(items[1]);
  act(() => buttons(en.showOnMushaf)[0].click());
  expect(on.onShowPage).toHaveBeenLastCalledWith();
});

it("marks each slip on the timeline, inside its ayah", async () => {
  await show(session());
  const ticks = [...host.querySelectorAll<HTMLElement>(".rec-track-tick")];
  // The second and fifth of ten words, in an ayah heard from 2 to 6 of 10 seconds.
  expect(ticks.map((t) => parseFloat(t.style.left))).toEqual([26, 38]);
  expect(ticks.map((t) => t.classList.contains("rec-track-tick--tajweed"))).toEqual([false, true]);
});

it("with no slips says so, and still what the app does not check", async () => {
  await show(session({ slips: [] }));
  expect(host.textContent).toContain(en.noSlipsNoticed);
  expect(host.textContent).toContain(en.reviewLimits);
  expect(player$()).not.toBeNull();
});

it("says what became of the sound", async () => {
  await show(session({ id: null, sound: "preparing" }));
  expect(host.textContent).toContain(en.soundPreparing);
  expect(player$()).toBeNull();
  await show(session({ id: null, sound: "none", spans: [] }));
  expect(host.textContent).toContain(en.soundMissing);
  expect(buttons(en.hearMe)).toHaveLength(0);
  await show(session({ saved: true }), { player: { missing: true } });
  expect(host.textContent).toContain(en.soundMissing);
  expect(buttons(en.hearMe)).toHaveLength(0);
});

it("on the web shows the slips only", async () => {
  await show(session({ id: null, sound: "unsupported", spans: [] }));
  expect(player$()).toBeNull();
  expect(host.textContent).not.toContain(en.soundMissing);
  expect(buttons(en.hearMe)).toHaveLength(0);
  expect(buttons(en.hearReciter)).toHaveLength(2);
});
