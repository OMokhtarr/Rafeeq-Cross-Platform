import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { App } from "@capacitor/app";
import { AppInfo, useAppInfo, versionLabel } from "../useAppInfo";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

jest.mock("@capacitor/app", () => ({ App: { getInfo: jest.fn() } }));
const getInfo = App.getInfo as jest.Mock;

describe("versionLabel", () => {
  it("puts the build number in brackets after the version", () => {
    expect(versionLabel({ version: "1.1.0", build: "29" })).toBe("1.1.0 (29)");
  });

  it("shows the version alone when there is no build number", () => {
    expect(versionLabel({ version: "1.1.0", build: "" })).toBe("1.1.0");
  });

  it("does not repeat a build number that equals the version", () => {
    expect(versionLabel({ version: "1.1.0", build: "1.1.0" })).toBe("1.1.0");
  });
});

describe("useAppInfo", () => {
  let container: HTMLDivElement;
  let root: Root;
  let seen: AppInfo | null | undefined;

  const Probe: React.FC = () => {
    seen = useAppInfo();
    return null;
  };

  const mount = async () => {
    await act(async () => {
      root.render(<Probe />);
    });
  };

  beforeEach(() => {
    seen = undefined;
    container = document.createElement("div");
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
  });

  it("reads the installed app's version and build", async () => {
    getInfo.mockResolvedValue({ version: "1.1.0", build: "29", id: "x", name: "Rafeeq" });
    await mount();
    expect(seen).toEqual({ version: "1.1.0", build: "29" });
  });

  it("stays null where there is no installed app to ask (web)", async () => {
    getInfo.mockRejectedValue(new Error("Not implemented on web."));
    await mount();
    expect(getInfo).toHaveBeenCalled();
    expect(seen).toBeNull();
  });

  it("stays null when the app reports no version", async () => {
    getInfo.mockResolvedValue({ version: "", build: "29" });
    await mount();
    expect(seen).toBeNull();
  });
});
