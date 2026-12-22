/**
 * RECITE ENGINE ROW
 * Debug-only switch between the Soniox stream and the on-device engines.
 * Choosing an on-device engine starts its model download right away, so the
 * first quiz or Recite session is not the one that waits.
 */

import React, { useEffect, useState } from "react";
import { RafeeqRecite } from "../../core/services/audio/stt/ondevice.plugin";
import {
  readReciteEngine,
  writeReciteEngine,
  isOnDeviceEngine,
  type ReciteEngine,
} from "../../core/services/audio/stt/recite-engine.setting";
import { Segmented } from "../../shared/components/controls/Segmented";
import type { AppStrings } from "../../core/i18n/strings";
import {
  ON_DEVICE_ENGINES,
  isAndroid,
  useEngineAvailability,
} from "./useEngineAvailability";

const LABELS: Record<ReciteEngine, string> = {
  soniox: "Soniox",
  tasmee: "Tasmee",
  tilawa: "Tilawa",
  tajweedformer: "TajweedFormer",
};

interface Props {
  ts: AppStrings["settings"];
}

export const ReciteEngineRow: React.FC<Props> = ({ ts }) => {
  const android = isAndroid();
  const availability = useEngineAvailability();
  const [engine, setEngine] = useState<ReciteEngine>(readReciteEngine);
  const [percent, setPercent] = useState<number | null>(null);

  useEffect(() => {
    if (!android) return;
    let remove: (() => void) | undefined;
    let gone = false;
    RafeeqRecite.addListener("reciteProgress", ({ loaded, total }) => {
      setPercent(total > 0 && loaded < total ? Math.floor((loaded / total) * 100) : null);
    })
      .then((h) => {
        if (gone) void h.remove();
        else remove = () => void h.remove();
      })
      .catch(() => undefined);
    return () => {
      gone = true;
      remove?.();
    };
  }, [android]);

  const choose = (next: ReciteEngine) => {
    writeReciteEngine(next);
    setEngine(next);
    setPercent(null);
    if (isOnDeviceEngine(next)) {
      RafeeqRecite.prepare({ engine: next }).catch(() => undefined);
    }
  };

  const engines: ReciteEngine[] = android ? ["soniox", ...ON_DEVICE_ENGINES] : ["soniox"];
  const lacksKey = (e: ReciteEngine) => {
    const a = e === "soniox" ? undefined : availability[e];
    return a?.reason === "no-key" && !a.available;
  };

  return (
    <div className="settings-row settings-row-stack settings-engine">
      <Segmented<ReciteEngine>
        label={ts.sectionReciteEngine}
        value={engine}
        onChange={choose}
        options={engines.map((e) => ({
          value: e,
          label: LABELS[e],
          disabled: lacksKey(e),
        }))}
      />
      {engines.some(lacksKey) && <p className="settings-row-desc">{ts.reciteEngineNoKey}</p>}
      {!android && <p className="settings-row-desc">{ts.reciteEngineAndroidOnly}</p>}
      {percent !== null && (
        <p className="settings-row-desc">
          {ts.reciteEngineDownloading} {percent}%
        </p>
      )}
    </div>
  );
};
