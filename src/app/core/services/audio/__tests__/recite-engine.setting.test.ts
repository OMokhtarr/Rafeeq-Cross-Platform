import {
  isOnDeviceEngine,
  readReciteEngine,
  writeReciteEngine,
  type ReciteEngine,
} from "../stt/recite-engine.setting";

const KEY = "rafiq_recite_engine_v1";

describe("recite engine setting", () => {
  beforeEach(() => localStorage.clear());

  it("defaults to soniox", () => {
    expect(readReciteEngine()).toBe("soniox");
  });

  it.each<ReciteEngine>(["soniox", "tasmee", "tilawa", "tajweedformer"])(
    "round-trips %s",
    (engine) => {
      writeReciteEngine(engine);
      expect(localStorage.getItem(KEY)).toBe(engine);
      expect(readReciteEngine()).toBe(engine);
    },
  );

  it("falls back to soniox for a garbage stored value", () => {
    localStorage.setItem(KEY, "whisper");
    expect(readReciteEngine()).toBe("soniox");
  });

  it("tells on-device engines from the cloud one", () => {
    expect(isOnDeviceEngine("soniox")).toBe(false);
    expect(isOnDeviceEngine("tasmee")).toBe(true);
    expect(isOnDeviceEngine("tilawa")).toBe(true);
    expect(isOnDeviceEngine("tajweedformer")).toBe(true);
  });
});
