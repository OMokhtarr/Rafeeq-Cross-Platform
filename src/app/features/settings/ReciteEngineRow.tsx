/**
 * RECITE ENGINE ROW
 * Debug-only switch between the Soniox stream and the on-device engines on
 * Android. Elsewhere there is no choice, so it only names the engine in use.
 * Choosing an on-device engine starts its model download right away (and the
 * app warms the saved one at each launch), so the first quiz or Recite session
 * is not the one that waits. A failed prepare is shown here.
 */

import React, { useEffect, useRef, useState } from "react";
import { RafeeqRecite } from "../../core/services/audio/stt/ondevice.plugin";
import {
  activeReciteEngine,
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
  const [engine, setEngine] = useState<ReciteEngine>(activeReciteEngine);
  const [percent, setPercent] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  /** Bumped by every choice: only the latest choice's prepare may report. */
  const choice = useRef(0);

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
    const id = ++choice.current;
    writeReciteEngine(next);
    setEngine(next);
    setPercent(null);
    setFailed(false);
    if (isOnDeviceEngine(next)) {
      RafeeqRecite.prepare({ engine: next }).then(
        () => {
          if (id === choice.current) setPercent(null);
        },
        () => {
          if (id !== choice.current) return;
          setPercent(null);
          setFailed(true);
        },
      );
    }
  };

  const engines: ReciteEngine[] = android ? ["soniox", ...ON_DEVICE_ENGINES] : [engine];
  const availabilityOf = (e: ReciteEngine) => (e === "soniox" ? undefined : availability[e]);
  // An engine the native side says it cannot run is never selectable.
  const unavailable = (e: ReciteEngine) => availabilityOf(e)?.available === false;
  const lacksKey = (e: ReciteEngine) => unavailable(e) && availabilityOf(e)?.reason === "no-key";
  const otherwiseUnavailable = (e: ReciteEngine) => unavailable(e) && !lacksKey(e);

  return (
    <div className="settings-row settings-row-stack settings-engine">
      <Segmented<ReciteEngine>
        label={ts.sectionReciteEngine}
        value={engine}
        onChange={choose}
        options={engines.map((e) => ({
          value: e,
          label: LABELS[e],
          disabled: unavailable(e),
        }))}
      />
      {engines.some(lacksKey) && <p className="settings-row-desc">{ts.reciteEngineNoKey}</p>}
      {engines.some(otherwiseUnavailable) && (
        <p className="settings-row-desc">{ts.reciteEngineUnavailable}</p>
      )}
      {engines.length === 1 && !isOnDeviceEngine(engine) && (
        <p className="settings-row-desc">{ts.reciteEnginePhoneOnly}</p>
      )}
      {percent !== null && (
        <p className="settings-row-desc">
          {ts.reciteEngineDownloading} {percent}%
        </p>
      )}
      {failed && <p className="settings-row-desc">{ts.reciteEngineFailed}</p>}
    </div>
  );
};
