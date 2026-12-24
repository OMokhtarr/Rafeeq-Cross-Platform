jest.mock("@capacitor/core", () => {
  const plugin = { prepare: jest.fn() };
  return {
    registerPlugin: () => plugin,
    Capacitor: { getPlatform: jest.fn(), DEBUG: false },
  };
});

import { Capacitor, registerPlugin } from "@capacitor/core";
import {
  activeReciteEngine,
  isOnDeviceEngine,
  readReciteEngine,
  writeReciteEngine,
  warmReciteEngine,
  type ReciteEngine,
} from "../stt/recite-engine.setting";

const KEY = "rafiq_recite_engine_v2";
const plugin = registerPlugin("RafeeqRecite") as unknown as Record<string, jest.Mock>;
const platform = Capacitor.getPlatform as jest.Mock;
const cap = Capacitor as unknown as { DEBUG: boolean };
const env = process.env as Record<string, string | undefined>;
const testEnv = env.NODE_ENV;

/** A release build: Capacitor.DEBUG false and a production bundle. */
const releaseBuild = () => {
  cap.DEBUG = false;
  env.NODE_ENV = "production";
};

describe("recite engine setting", () => {
  beforeEach(() => {
    localStorage.clear();
    platform.mockReturnValue("android");
  });

  it.each([
    ["android", "tasmee"],
    ["ios", "tasmee"],
    ["web", "soniox"],
  ])("defaults on %s to %s", (p, engine) => {
    platform.mockReturnValue(p);
    expect(readReciteEngine()).toBe(engine);
  });

  it.each<ReciteEngine>(["soniox", "tasmee", "tilawa", "tajweedformer"])(
    "round-trips %s",
    (engine) => {
      writeReciteEngine(engine);
      expect(localStorage.getItem(KEY)).toBe(engine);
      expect(readReciteEngine()).toBe(engine);
    },
  );

  it("ignores a choice saved by the removed Settings switch", () => {
    localStorage.setItem("rafiq_recite_engine_v1", "tilawa");
    expect(activeReciteEngine()).toBe("tasmee");
  });

  it("falls back to the default for a garbage stored value", () => {
    localStorage.setItem(KEY, "whisper");
    expect(readReciteEngine()).toBe("tasmee");
  });

  it("tells on-device engines from the cloud one", () => {
    expect(isOnDeviceEngine("soniox")).toBe(false);
    expect(isOnDeviceEngine("tasmee")).toBe(true);
    expect(isOnDeviceEngine("tilawa")).toBe(true);
    expect(isOnDeviceEngine("tajweedformer")).toBe(true);
  });
});

describe("activeReciteEngine", () => {
  beforeEach(() => {
    localStorage.clear();
    platform.mockReturnValue("android");
    cap.DEBUG = false;
    env.NODE_ENV = testEnv;
  });
  afterAll(() => {
    env.NODE_ENV = testEnv;
  });

  it("is the saved engine in a debug build on Android", () => {
    writeReciteEngine("tilawa");
    expect(activeReciteEngine()).toBe("tilawa");
  });

  it("is the saved engine in a debug APK built for production", () => {
    releaseBuild();
    cap.DEBUG = true;
    writeReciteEngine("tasmee");
    expect(activeReciteEngine()).toBe("tasmee");
  });

  it.each<ReciteEngine>(["soniox", "tilawa", "tajweedformer"])(
    "is tasmee in a release build on Android, even with %s saved",
    (saved) => {
      releaseBuild();
      writeReciteEngine(saved);
      expect(activeReciteEngine()).toBe("tasmee");
    },
  );

  it.each<ReciteEngine>(["soniox", "tilawa", "tajweedformer"])(
    "is tasmee on iOS, even with %s saved",
    (saved) => {
      platform.mockReturnValue("ios");
      writeReciteEngine(saved);
      expect(activeReciteEngine()).toBe("tasmee");
    },
  );

  it("is soniox on the web", () => {
    platform.mockReturnValue("web");
    writeReciteEngine("tasmee");
    expect(activeReciteEngine()).toBe("soniox");
  });
});

describe("warmReciteEngine", () => {
  beforeEach(() => {
    localStorage.clear();
    platform.mockReturnValue("android");
    cap.DEBUG = false;
    env.NODE_ENV = testEnv;
    plugin.prepare.mockReset().mockResolvedValue(undefined);
    jest.spyOn(console, "log").mockImplementation(() => undefined);
  });
  afterAll(() => {
    env.NODE_ENV = testEnv;
  });

  it("prepares the saved on-device engine", async () => {
    writeReciteEngine("tilawa");
    await warmReciteEngine();
    expect(plugin.prepare).toHaveBeenCalledWith({ engine: "tilawa" });
  });

  it("does nothing for soniox", async () => {
    writeReciteEngine("soniox");
    await warmReciteEngine();
    expect(plugin.prepare).not.toHaveBeenCalled();
  });

  it("prepares tasmee in a release build", async () => {
    releaseBuild();
    writeReciteEngine("tilawa");
    await warmReciteEngine();
    expect(plugin.prepare).toHaveBeenCalledTimes(1);
    expect(plugin.prepare).toHaveBeenCalledWith({ engine: "tasmee" });
  });

  it("prepares tasmee on iOS", async () => {
    platform.mockReturnValue("ios");
    await warmReciteEngine();
    expect(plugin.prepare).toHaveBeenCalledWith({ engine: "tasmee" });
  });

  it("does nothing on the web", async () => {
    platform.mockReturnValue("web");
    writeReciteEngine("tilawa");
    await warmReciteEngine();
    expect(plugin.prepare).not.toHaveBeenCalled();
  });

  it("logs a failed prepare instead of throwing", async () => {
    writeReciteEngine("tajweedformer");
    plugin.prepare.mockRejectedValue(new Error("no key"));
    await expect(warmReciteEngine()).resolves.toBeUndefined();
    expect(console.log).toHaveBeenCalled();
  });
});
