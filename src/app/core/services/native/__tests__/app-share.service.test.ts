jest.mock("@capacitor/core", () => ({ Capacitor: { getPlatform: jest.fn() } }));
jest.mock("@capacitor/share", () => ({ Share: { share: jest.fn() } }));
jest.mock("../app-update.service", () => ({ openStore: jest.fn() }));

import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { openStore } from "../app-update.service";
import { APP_STORE_URL, PLAY_STORE_URL, rateApp, shareApp } from "../app-share.service";

const platform = Capacitor.getPlatform as jest.Mock;
const share = Share.share as jest.Mock;
const writeText = jest.fn();

beforeEach(() => {
  platform.mockReturnValue("android");
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
});

describe("shareApp", () => {
  it.each([
    ["android", PLAY_STORE_URL],
    ["ios", APP_STORE_URL],
    ["web", PLAY_STORE_URL],
  ])("on %s shares that platform's store link", async (name, url) => {
    platform.mockReturnValue(name);
    share.mockResolvedValue({});
    await expect(shareApp("hello")).resolves.toBe("shared");
    expect(share).toHaveBeenCalledWith({ title: "Rafeeq", text: "hello", url });
  });

  it.each([
    ["native cancel", new Error("Share canceled")],
    ["browser cancel", Object.assign(new Error("Abort"), { name: "AbortError" })],
    ["double tap", new Error("Can't share while sharing is in progress")],
  ])("does nothing more after a %s", async (_case, err) => {
    share.mockRejectedValue(err);
    await expect(shareApp("hello")).resolves.toBe("cancelled");
    expect(writeText).not.toHaveBeenCalled();
  });

  it("copies the link where there is no share sheet", async () => {
    share.mockRejectedValue(new Error("Share API not available in this browser"));
    writeText.mockResolvedValue(undefined);
    await expect(shareApp("hello")).resolves.toBe("copied");
    expect(writeText).toHaveBeenCalledWith(PLAY_STORE_URL);
  });

  it("reports failure when copying is refused too", async () => {
    share.mockRejectedValue(new Error("Share API not available in this browser"));
    writeText.mockRejectedValue(new Error("denied"));
    await expect(shareApp("hello")).resolves.toBe("failed");
  });
});

describe("rateApp", () => {
  let open: jest.SpyInstance;
  beforeEach(() => {
    open = jest.spyOn(window, "open").mockReturnValue(null);
  });
  afterEach(() => open.mockRestore());

  it("opens the Play Store app on Android", async () => {
    await rateApp();
    expect(openStore).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
  });

  it.each([
    ["ios", `${APP_STORE_URL}?action=write-review`],
    ["web", PLAY_STORE_URL],
  ])("on %s opens the store page", async (name, url) => {
    platform.mockReturnValue(name);
    await rateApp();
    expect(open).toHaveBeenCalledWith(url, "_blank");
  });
});
