import { Capacitor } from "@capacitor/core";
import { isAppleSignInOn } from "../apple-signin-switch";

jest.mock("@capacitor/core", () => ({
  Capacitor: { getPlatform: jest.fn() },
}));

const platform = Capacitor.getPlatform as jest.Mock;
const KEYS = ["REACT_APP_APPLE_SIGNIN"];

beforeEach(() => {
  KEYS.forEach((k) => delete process.env[k]);
  platform.mockReturnValue("android");
});

afterAll(() => {
  KEYS.forEach((k) => delete process.env[k]);
});

describe("isAppleSignInOn", () => {
  it("is always on for iOS", () => {
    platform.mockReturnValue("ios");
    expect(isAppleSignInOn()).toBe(true);
  });

  it("is off on Android without the opt-in", () => {
    expect(isAppleSignInOn()).toBe(false);
  });

  it("is on for Android with the opt-in", () => {
    process.env.REACT_APP_APPLE_SIGNIN = "on";
    expect(isAppleSignInOn()).toBe(true);
  });
});
