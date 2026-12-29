import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { LanguageProvider } from "../../../../core/context/LanguageContext";
import { STRINGS } from "../../../../core/i18n/strings";
import {
  listRecitations,
  saveRecitation,
  type SavedRecitation,
} from "../../../../core/services/audio/recitations.service";
import SaveQuestion from "../SaveQuestion";
import { toSaved, type ReviewSession } from "../reviewSession";

jest.mock("../../../../core/services/audio/recitations.service", () => ({
  MAX_SAVED: 10,
  listRecitations: jest.fn(),
  saveRecitation: jest.fn(),
}));
jest.mock("../../../../core/services/data/metadata.service", () => ({
  getSurahNameIn: (sura: number) => `S${sura}`,
}));
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const en = STRINGS.en.mushaf;
const list = listRecitations as jest.Mock;
const save = saveRecitation as jest.Mock;

const session: ReviewSession = {
  id: "new",
  saved: false,
  recordedAt: "2026-12-29T10:00:00.000Z",
  durationMs: 9000,
  sound: "ready",
  from: { sura: 3, aya: 23 },
  to: { sura: 3, aya: 25 },
  slips: [],
  spans: [{ sura: 3, aya: 23, startMs: 0, endMs: 9000 }],
};
/** Ten saved ones, newest first. */
const ten = Array.from(
  { length: 10 },
  (_, i): SavedRecitation => ({
    ...toSaved(session),
    id: `s${i}`,
    recordedAt: `2025-0${9 - Math.min(i, 8)}-0${i === 9 ? 1 : 3}T10:00:00.000Z`,
    from: { sura: 60 + i, aya: 1 },
    to: { sura: 60 + i, aya: 5 },
  }),
);

const on = { onSaved: jest.fn(), onDeclined: jest.fn(), onShowSaved: jest.fn() };
let host: HTMLElement;
let root: Root;
beforeEach(async () => {
  jest.clearAllMocks();
  list.mockResolvedValue([]);
  save.mockReset().mockResolvedValue(undefined);
  localStorage.setItem("rafiq_lang_v1", "en");
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await show(null);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const show = (answer: "saved" | "declined" | null) =>
  act(async () =>
    root.render(
      <LanguageProvider>
        <SaveQuestion session={session} answer={answer} {...on} />
      </LanguageProvider>,
    ),
  );
// The question about the oldest one is outside `host`.
const tap = (text: string) =>
  act(async () =>
    [...document.querySelectorAll("button")].find((b) => b.textContent === text)!.click(),
  );

it("saves the session", async () => {
  expect(host.textContent).toContain(en.saveQuestion);
  await tap(en.save);
  expect(save).toHaveBeenCalledWith(toSaved(session), undefined);
  expect(on.onSaved).toHaveBeenCalledTimes(1);
});

it("once saved, leads to the saved ones", async () => {
  await show("saved");
  expect(host.textContent).toContain(en.saved);
  expect(host.textContent).not.toContain(en.saveQuestion);
  await tap(en.savedRecitations);
  expect(on.onShowSaved).toHaveBeenCalledTimes(1);
});

it("No is the user's to say", async () => {
  await tap(en.dontSave);
  expect(on.onDeclined).toHaveBeenCalledTimes(1);
  expect(save).not.toHaveBeenCalled();
  await show("declined");
  expect(host.textContent).toBe("");
});

it("a failure says so and keeps the question", async () => {
  save.mockRejectedValueOnce(new Error("disk full"));
  await tap(en.save);
  expect(host.querySelector('[role="alert"]')?.textContent).toBe(en.saveFailed);
  expect(on.onSaved).not.toHaveBeenCalled();
  await tap(en.save);
  expect(host.querySelector('[role="alert"]')).toBeNull();
  expect(on.onSaved).toHaveBeenCalledTimes(1);
});

it("tapped twice, saves once", async () => {
  let done: () => void = () => {};
  save.mockReturnValue(new Promise<void>((resolve) => { done = resolve; }));
  await tap(en.save);
  await tap(en.save);
  await act(async () => done());
  expect(save).toHaveBeenCalledTimes(1);
});

describe("with ten saved", () => {
  beforeEach(async () => {
    list.mockResolvedValue(ten);
    await tap(en.save);
  });

  it("names the oldest before anything is deleted", () => {
    expect(save).not.toHaveBeenCalled();
    const text = document.querySelector(".rec-card")!.textContent;
    expect(text).toContain(en.fullTitle(10));
    expect(text).toContain("S69 1–5");
  });

  it("going back deletes nothing and asks again", async () => {
    await tap(en.goBack);
    expect(document.querySelector(".rec-card")).toBeNull();
    expect(save).not.toHaveBeenCalled();
    expect(host.textContent).toContain(en.saveQuestion);
  });

  it("replaces the oldest when told to", async () => {
    await tap(en.replaceOldest);
    expect(save).toHaveBeenCalledWith(toSaved(session), "s9");
    expect(on.onSaved).toHaveBeenCalledTimes(1);
    expect(document.querySelector(".rec-card")).toBeNull();
  });
});
