import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { RafeeqRecite } from "../../core/services/audio/stt/ondevice.plugin";
import type { ReciteEngine } from "../../core/services/audio/stt/recite-engine.setting";

export type OnDeviceEngine = Exclude<ReciteEngine, "soniox">;
export const ON_DEVICE_ENGINES: readonly OnDeviceEngine[] = [
  "tasmee",
  "tilawa",
  "tajweedformer",
];

export interface EngineAvailability {
  available: boolean;
  reason?: "no-key" | "needs-download";
}

export const isAndroid = () => Capacitor.getPlatform() === "android";

/** What the native side says about each on-device engine. Empty off Android
 *  and until the answers arrive; an engine whose check fails is left out. */
export function useEngineAvailability(): Partial<Record<OnDeviceEngine, EngineAvailability>> {
  const [map, setMap] = useState<Partial<Record<OnDeviceEngine, EngineAvailability>>>({});

  useEffect(() => {
    if (!isAndroid()) return;
    let alive = true;
    ON_DEVICE_ENGINES.forEach((engine) => {
      RafeeqRecite.isAvailable({ engine })
        .then((a) => {
          if (alive) setMap((m) => ({ ...m, [engine]: a }));
        })
        .catch(() => undefined);
    });
    return () => {
      alive = false;
    };
  }, []);

  return map;
}
