import { Capacitor } from "@capacitor/core";
import { logText } from "./log-text";
import { RafeeqRecite } from "./ondevice.plugin";

export type ReciteEngine = "soniox" | "tasmee" | "tilawa" | "tajweedformer";

/** v2: choices saved by the removed Settings switch (v1) are ignored. */
const KEY = "rafiq_recite_engine_v2";
const ENGINES: readonly ReciteEngine[] = [
  "soniox",
  "tasmee",
  "tilawa",
  "tajweedformer",
];

/** What people get: Tasmee in the phone apps, and Soniox on the web, where no
 *  on-device engine runs. Tilawa and TajweedFormer have no screen to pick them:
 *  they run only in an Android debug build with KEY set by hand. */
function defaultEngine(): ReciteEngine {
  return Capacitor.getPlatform() === "web" ? "soniox" : "tasmee";
}

/** Device-local choice of recite engine (debug builds). Never synced. */
export function readReciteEngine(): ReciteEngine {
  try {
    const v = localStorage.getItem(KEY);
    return ENGINES.find((e) => e === v) ?? defaultEngine();
  } catch {
    return defaultEngine();
  }
}

export function writeReciteEngine(e: ReciteEngine): void {
  try {
    localStorage.setItem(KEY, e);
  } catch {
    // Storage unavailable: the engine stays the default.
  }
}

export function isOnDeviceEngine(e: ReciteEngine): boolean {
  return e !== "soniox";
}

/** Debug APKs and dev mode (npm start, tests). */
function isDebugBuild(): boolean {
  return Capacitor.DEBUG === true || process.env.NODE_ENV !== "production";
}

/** The engine a recite session uses: the default, or the saved one on Android
 *  in a debug build, so a leftover setting never reaches a release build. */
export function activeReciteEngine(): ReciteEngine {
  if (Capacitor.getPlatform() !== "android" || !isDebugBuild()) return defaultEngine();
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
