import { Capacitor } from "@capacitor/core";
import { logText } from "./log-text";
import { RafeeqRecite } from "./ondevice.plugin";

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

/** Debug APKs and dev mode (npm start, tests). The same test as the Settings
 *  row that offers the engines. */
function isDebugBuild(): boolean {
  return Capacitor.DEBUG === true || process.env.NODE_ENV !== "production";
}

/** The engine a recite session uses: the saved one only on Android in a debug
 *  build, else Soniox, so a leftover setting never reaches a release build. */
export function activeReciteEngine(): ReciteEngine {
  if (Capacitor.getPlatform() !== "android" || !isDebugBuild()) return "soniox";
  return readReciteEngine();
}

/** At launch: load the active on-device engine, so the first session does not
 *  wait for it with the mic open. A failure is logged; the session reports it. */
export async function warmReciteEngine(): Promise<void> {
  const engine = activeReciteEngine();
  if (!isOnDeviceEngine(engine)) return;
  try {
    await RafeeqRecite.prepare({ engine });
  } catch (err) {
    console.log(`[recite-stream] ${engine} warm-up failed`, logText(err));
  }
}
