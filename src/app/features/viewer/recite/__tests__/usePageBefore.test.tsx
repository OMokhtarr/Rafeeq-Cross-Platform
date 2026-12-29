import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { usePageBefore } from "../usePageBefore";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let before: ReturnType<typeof usePageBefore>;
const Harness: React.FC<{ saved: boolean }> = ({ saved }) => {
  before = usePageBefore(saved);
  return null;
};
let root: Root;
const render = (saved: boolean) => act(async () => root.render(<Harness saved={saved} />));
beforeEach(() => { root = createRoot(document.createElement("div")); });
afterEach(() => act(() => root.unmount()));

it("gives back the first page remembered, once", async () => {
  await render(true);
  before.remember(53);
  before.remember(54);
  expect(before.take()).toBe(53);
  expect(before.take()).toBeNull();
});

it("forgets it when a link closes the saved session", async () => {
  await render(true);
  before.remember(53);
  await render(false);
  await render(true);
  expect(before.take()).toBeNull();
  before.remember(300);
  expect(before.take()).toBe(300);
});
