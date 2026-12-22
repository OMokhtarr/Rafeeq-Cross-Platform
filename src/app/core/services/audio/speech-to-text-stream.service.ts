/**
 * STREAMING SPEECH-TO-TEXT SERVICE
 *
 * The one entry point the recite drivers open a speech session through.
 * Soniox is the only engine; its adapter lives under ./stt/ and emits the
 * shared `SttStreamEvent` contract. The Deepgram adapter and the Settings
 * engine picker are archived in archive/deepgram/ at the repo root.
 */

import { Capacitor } from "@capacitor/core";
import { openOnDeviceStream } from "./stt/ondevice.adapter";
import { readReciteEngine } from "./stt/recite-engine.setting";
import { openSonioxStream } from "./stt/soniox.adapter";
import type { OpenStream } from "./stt/types";

export type {
  SttWord,
  SttStreamEvent,
  SttStreamHandle,
  OpenStream,
  OpenStreamOptions,
} from "./stt/types";

/** Soniox unless the device-local setting picks an on-device engine and this
 *  is Android. Read on every call so a Settings change applies to the next
 *  session. */
export const openSttStream: OpenStream = (onEvent, onError, options) => {
  const engine = readReciteEngine();
  if (engine !== "soniox" && Capacitor.getPlatform() === "android") {
    return openOnDeviceStream(engine)(onEvent, onError, options);
  }
  return openSonioxStream(onEvent, onError, options);
};
