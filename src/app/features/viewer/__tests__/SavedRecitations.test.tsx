import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter, Route } from "react-router-dom";
import { LanguageProvider } from "../../../core/context/LanguageContext";
import { STRINGS } from "../../../core/i18n/strings";
import {
  deleteRecitation,
  listRecitations,
  type SavedRecitation,
} from "../../../core/services/audio/recitations.service";
import SavedRecitations from "../pages/SavedRecitations";

jest.mock("../../../core/services/audio/recitations.service", () => ({
  MAX_SAVED: 10,
  listRecitations: jest.fn(),
  deleteRecitation: jest.fn(),
}));
jest.mock("../../../core/services/data/metadata.service", () => ({
  getSurahNameIn: (sura: number) => `S${sura}`,
}));
jest.mock("../../../shared/components/bottom-nav/BottomNavBar", () => () => null);
const mockToast = jest.fn();
jest.mock("@ionic/react", () => ({
  IonPage: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  IonContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  useIonViewWillEnter: () => {},
  useIonToast: () => [mockToast],
}));
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const en = STRINGS.en.mushaf;

const saved = (id: string, sura: number, recordedAt: string): SavedRecitation => ({
  version: 1,
  id,
  recordedAt,
  durationMs: 252_000,
  from: { sura, aya: 1 },
  to: { sura, aya: 5 },
  slips: [
    { key: `${sura}:1:0`, kind: "missed" },
    { key: `${sura}:1:1`, kind: "wrong" },
    { key: `${sura}:2:1`, kind: "madd" },
  ],
  ayahs: [],
});

let host: HTMLElement;
let root: Root;
let where = "";
let how = "";
const render = () =>
  act(async () =>
    root.render(
      <LanguageProvider>
        <MemoryRouter initialEntries={["/viewer", "/saved-recitations"]} initialIndex={1}>
          <Route path="/saved-recitations" component={SavedRecitations} />
          <Route
            render={({ location, history }) => {
              how = history.action;
              where = location.pathname + location.search;
              return null;
            }}
          />
        </MemoryRouter>
      </LanguageProvider>,
    ),
  );
beforeEach(() => {
  mockToast.mockReset();
  localStorage.setItem("rafiq_lang_v1", "en");
  (deleteRecitation as jest.Mock).mockReset().mockResolvedValue(undefined);
  (listRecitations as jest.Mock).mockResolvedValue([
    saved("b", 18, "2025-12-28T10:00:00.000Z"),
    saved("a", 3, "2025-12-03T10:00:00.000Z"),
  ]);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const rows = () => [...host.querySelectorAll<HTMLElement>(".sr-row")];

it("lists each with its range, date, length and counts", async () => {
  await render();
  expect(rows().map((r) => r.querySelector(".sr-name")?.textContent)).toEqual(["S18 1–5", "S3 1–5"]);
  expect(rows()[1].querySelector(".sr-when")?.textContent).toBe("3 December 2025, 4:12");
  expect(
    [...rows()[1].querySelectorAll(".rec-count")].map((c) => c.getAttribute("aria-label")),
  ).toEqual(["2 mistakes", "1 tajweed note"]);
  expect(host.textContent).toContain(en.savedOf(2, 10));
});

it("opens one in the review", async () => {
  await render();
  act(() => rows()[0].querySelector<HTMLElement>(".sr-open")!.click());
  // In place of the list: Ionic would throw away a page that is gone back from,
  // and with it the viewer's Recite Mode.
  expect([where, how]).toEqual(["/viewer?recitation=b", "REPLACE"]);
});

it("deletes one only after asking", async () => {
  await render();
  const bin = () => rows()[1].querySelector<HTMLElement>(".sr-delete")!;
  const answer = (text: string) =>
    act(async () =>
      [...document.querySelectorAll<HTMLElement>(".rec-card button")]
        .find((b) => b.textContent === text)!
        .click(),
    );
  act(() => bin().click());
  await answer(en.goBack);
  expect(deleteRecitation).not.toHaveBeenCalled();
  act(() => bin().click());
  await answer(en.deleteLabel);
  expect(deleteRecitation).toHaveBeenCalledWith("a");
  expect(rows()).toHaveLength(1);
});

it("one that could not be deleted stays, and it says so", async () => {
  (deleteRecitation as jest.Mock).mockRejectedValue(new Error("busy"));
  await render();
  act(() => rows()[1].querySelector<HTMLElement>(".sr-delete")!.click());
  await act(async () =>
    [...document.querySelectorAll<HTMLElement>(".rec-card button")].pop()!.click(),
  );
  expect(rows()).toHaveLength(2);
  expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ message: en.deleteFailed }));
});

it("a list that cannot be read is not called empty", async () => {
  (listRecitations as jest.Mock).mockRejectedValue(new Error("busy"));
  await render();
  expect(host.textContent).toContain(en.listFailed);
  expect(host.textContent).not.toContain(en.savedEmpty);
});

it("says how to get one when there is none", async () => {
  (listRecitations as jest.Mock).mockResolvedValue([]);
  await render();
  expect(host.textContent).toContain(en.savedEmpty);
});
