export type ReciteEngine = "soniox" | "tasmee" | "tilawa" | "tajweedformer";

const KEY = "rafiq_recite_engine_v1";
const ENGINES: readonly ReciteEngine[] = [
  "soniox",
  "tasmee",
  "tilawa",
  "tajweedformer",
];

/** Device-local choice of recite engine. Never synced. */
export function readReciteEngine(): ReciteEngine {
  try {
    const v = localStorage.getItem(KEY);
    return ENGINES.find((e) => e === v) ?? "soniox";
  } catch {
    return "soniox";
  }
}

export function writeReciteEngine(e: ReciteEngine): void {
  try {
    localStorage.setItem(KEY, e);
  } catch {
    // Storage unavailable: the engine stays Soniox.
  }
}

export function isOnDeviceEngine(e: ReciteEngine): boolean {
  return e !== "soniox";
}
