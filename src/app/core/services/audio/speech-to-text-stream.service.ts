/**
 * STREAMING SPEECH-TO-TEXT SERVICE
 *
 * The one entry point the recite drivers open a speech session through.
 * In the phone apps that is Tasmee, which runs on the phone; the web still uses
 * Soniox. Every adapter lives under ./stt/ and emits the shared
 * `SttStreamEvent` contract. Tilawa and TajweedFormer can be picked in Android
 * debug builds only. The Deepgram adapter is archived in archive/deepgram/.
 */

import { openOnDeviceStream } from "./stt/ondevice.adapter";
import { activeReciteEngine } from "./stt/recite-engine.setting";
import { openSonioxStream } from "./stt/soniox.adapter";
import type { OpenStream } from "./stt/types";

export type {
  SttWord,
  SttStreamEvent,
  SttStreamHandle,
  OpenStream,
  OpenStreamOptions,
  SttPlace,
  TajweedChange,
  TajweedReason,
} from "./stt/types";

/** Opens a session on the active engine (see activeReciteEngine). Read on every
 *  call so a debug-build Settings change applies to the next session. */
export const openSttStream: OpenStream = (onEvent, onError, options) => {
  const engine = activeReciteEngine();
  if (engine !== "soniox") {
    return openOnDeviceStream(engine)(onEvent, onError, options);
  }
  return openSonioxStream(onEvent, onError, options);
};
