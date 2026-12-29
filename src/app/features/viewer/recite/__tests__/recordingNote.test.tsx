import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { useRecordingNote } from "../useRecordingNote";
import { recordingSupported } from "../../../../core/services/audio/recitations.service";

jest.mock("../../../../core/services/audio/recitations.service", () => ({
  recordingSupported: jest.fn(),
}));
(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let note: ReturnType<typeof useRecordingNote>;
const Harness = () => {
  note = useRecordingNote();
  return null;
};
let root: Root;
const start = jest.fn();
beforeEach(() => {
  localStorage.clear();
  start.mockClear();
  (recordingSupported as jest.Mock).mockReturnValue(true);
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Harness />));
});
afterEach(() => act(() => root.unmount()));

it("is shown once, before the microphone opens", () => {
  act(() => note.before(start));
  expect(note.open).toBe(true);
  expect(start).not.toHaveBeenCalled();
  act(() => note.accept());
  expect(note.open).toBe(false);
  expect(start).toHaveBeenCalledTimes(1);
  act(() => note.before(start));
  expect(note.open).toBe(false);
  expect(start).toHaveBeenCalledTimes(2);
});

it("put aside, starts nothing and is shown again", () => {
  act(() => note.before(start));
  act(() => note.cancel());
  expect(start).not.toHaveBeenCalled();
  act(() => note.before(start));
  expect(note.open).toBe(true);
});

it("is not shown where nothing is recorded", () => {
  (recordingSupported as jest.Mock).mockReturnValue(false);
  act(() => note.before(start));
  expect(note.open).toBe(false);
  expect(start).toHaveBeenCalledTimes(1);
});
