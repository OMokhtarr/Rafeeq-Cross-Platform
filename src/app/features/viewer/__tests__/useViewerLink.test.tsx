import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { createMemoryHistory } from "history";
import { Router } from "react-router-dom";
import { useViewerLink } from "../useViewerLink";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const onPage = jest.fn();
const onVerse = jest.fn();
// The viewer stays mounted under other pages, as here.
const Viewer: React.FC = () => {
  useViewerLink({ onPage, onVerse });
  return null;
};
let root: Root;
const at = (path: string) => {
  const history = createMemoryHistory({ initialEntries: [path] });
  root = createRoot(document.createElement("div"));
  act(() => root.render(<Router history={history}><Viewer /></Router>));
  return history;
};
beforeEach(() => jest.clearAllMocks());
afterEach(() => act(() => root.unmount()));

it("goes to the page and the ayah of a link", () => {
  at("/viewer?page=53&v=3:23");
  expect(onPage.mock.calls).toEqual([[53]]);
  expect(onVerse.mock.calls).toEqual([["3:23"]]);
});

it("coming back from another page does not follow the link again", () => {
  const history = at("/viewer?page=53");
  act(() => history.push("/surah-juz?page=60"));
  act(() => history.goBack());
  expect(onPage.mock.calls).toEqual([[53]]);
});

it("the same link given anew is followed", () => {
  const history = at("/viewer?page=53");
  act(() => history.push("/surah-juz"));
  act(() => history.push("/viewer?page=53"));
  expect(onPage.mock.calls).toEqual([[53], [53]]);
});

it("leaves out what is no page and no ayah", () => {
  at("/viewer?page=0&v=x");
  expect(onPage).not.toHaveBeenCalled();
  expect(onVerse).not.toHaveBeenCalled();
});
