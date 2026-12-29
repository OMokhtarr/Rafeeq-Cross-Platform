import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { LanguageProvider } from "../../../../core/context/LanguageContext";
import { STRINGS } from "../../../../core/i18n/strings";
import { recordingSupported } from "../../../../core/services/audio/recitations.service";
import ViewerSavedButton from "../ViewerSavedButton";

jest.mock("../../../../core/services/audio/recitations.service", () => ({
  recordingSupported: jest.fn(),
}));
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const open = jest.fn();
let host: HTMLElement;
let root: Root;
beforeEach(() => {
  open.mockClear();
  localStorage.setItem("rafiq_lang_v1", "en");
  host = document.createElement("div");
  root = createRoot(host);
});
afterEach(() => act(() => root.unmount()));
/** Where the button leads. */
const leadsTo = async (reciteMode: boolean, supported: boolean) => {
  (recordingSupported as jest.Mock).mockReturnValue(supported);
  await act(async () =>
    root.render(
      <LanguageProvider>
        <ViewerSavedButton reciteMode={reciteMode} pageSaved={false} onOpen={open} />
      </LanguageProvider>,
    ),
  );
  const button = host.querySelector("button")!;
  act(() => button.click());
  return [button.getAttribute("aria-label"), open.mock.calls.pop()[0]];
};

it("holds the saved recitations while Recite Mode is on, and the bookmarks otherwise", async () => {
  const recitations = [STRINGS.en.mushaf.savedRecitations, "/saved-recitations"];
  expect(await leadsTo(false, true)).toEqual(["Bookmarks", "/bookmarks"]);
  expect(await leadsTo(true, true)).toEqual(recitations);
  expect(await leadsTo(false, true)).toEqual(["Bookmarks", "/bookmarks"]);
  expect(await leadsTo(true, false)).toEqual(["Bookmarks", "/bookmarks"]);
});
