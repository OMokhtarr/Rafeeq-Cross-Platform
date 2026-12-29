import React, { useEffect, useMemo, useState } from "react";
import { isTajweed, type SlipKind } from "../../../core/hooks/recite/shared/tajweedNotes";
import { useLang } from "../../../core/context/LanguageContext";
import { getCorpusAyahWords } from "../../../core/services/data/quran.service";
import { clock } from "./format";
import type { ReviewSession } from "./reviewSession";
import type { RecitationPlayer } from "./useRecitationPlayer";
import "./RecitationTrack.css";

interface Tick {
  key: string;
  kind: SlipKind;
  percent: number;
}

/** Where each slip is in the sound. Only the times of whole ayahs are known, so
 *  a slip is placed inside its ayah by its place among the words. */
function useSlipTicks({ slips, spans, durationMs }: ReviewSession): Tick[] {
  const [counts, setCounts] = useState<ReadonlyMap<string, number>>(new Map());
  const ayahs = useMemo(
    () => [...new Set(slips.map(({ sura, aya }) => `${sura}:${aya}`))],
    [slips],
  );
  useEffect(() => {
    let gone = false;
    void Promise.all(
      ayahs.map(async (key): Promise<[string, number]> => {
        const [sura, aya] = key.split(":").map(Number);
        const words = await getCorpusAyahWords(sura, aya).catch(() => []);
        return [key, words.length];
      }),
    ).then((entries) => {
      if (!gone) setCounts(new Map(entries));
    });
    return () => {
      gone = true;
    };
  }, [ayahs]);

  return useMemo(
    () =>
      slips.flatMap(({ key, kind, sura, aya, wordIndex }) => {
        const span = spans.find((s) => s.sura === sura && s.aya === aya);
        const count = counts.get(`${sura}:${aya}`);
        if (!span || !count || durationMs <= 0) return [];
        const inside = Math.min((wordIndex + 0.5) / count, 1);
        const at = span.startMs + inside * (span.endMs - span.startMs);
        return [{ key, kind, percent: Math.min(100, (at / durationMs) * 100) }];
      }),
    [slips, spans, counts, durationMs],
  );
}

interface Props {
  session: ReviewSession;
  player: RecitationPlayer;
}

/** Play, the whole session as a line with a mark for each slip, and its time.
 *  It runs from left to right in both languages, like every player. */
const RecitationTrack: React.FC<Props> = ({ session, player }) => {
  const { t } = useLang();
  const { durationMs } = session;
  const { playing, timeMs } = player;
  const ticks = useSlipTicks(session);
  return (
    <div className="rec-track" dir="ltr">
      <button
        type="button"
        className="rec-pill-play"
        onClick={() => (playing ? player.stop() : player.play())}
        aria-label={playing ? t.mushaf.pause : t.mushaf.play}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
          {playing ? (
            <path d="M7 5h3.5v14H7zM13.500 5H17v14h-3.500z" />
          ) : (
            <polygon points="8 4 20 12 8 20" />
          )}
        </svg>
      </button>
      <div className="rec-track-line">
        <i style={{ width: `${durationMs > 0 ? Math.min(100, (timeMs / durationMs) * 100) : 0}%` }} />
        {ticks.map(({ key, kind, percent }) => (
          <span
            key={key}
            className={`rec-track-tick${isTajweed(kind) ? " rec-track-tick--tajweed" : ""}`}
            style={{ left: `${percent}%` }}
          />
        ))}
        <input
          type="range"
          min={0}
          max={durationMs}
          step={100}
          value={Math.min(timeMs, durationMs)}
          onChange={(e) => player.seek(Number(e.target.value))}
          aria-label={t.mushaf.timeline}
          aria-valuetext={clock(timeMs)}
        />
      </div>
      <span className="rec-track-time">{clock(timeMs > 0 ? timeMs : durationMs)}</span>
    </div>
  );
};

export default RecitationTrack;
