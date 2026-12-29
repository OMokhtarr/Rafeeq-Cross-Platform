import React from "react";
import { useLang } from "../../../core/context/LanguageContext";
import { playRange } from "../../../core/hooks/recite/shared/ayahTimeline";
import type { ReviewItem } from "../../../core/hooks/recite/shared/reciteReview";
import { isTajweed } from "../../../core/hooks/recite/shared/tajweedNotes";
import { toHindiNumbers } from "../../../core/utils/arabic.util";
import { pillSide, SlipIcon } from "../ReciteCountersPill";
import { slipClass, slipLabel } from "../slipLabel";
import PlayIcon from "./PlayIcon";
import RecitationTrack from "./RecitationTrack";
import { ReviewTop } from "./ReciteReview";
import type { ReviewSession } from "./reviewSession";
import type { RecitationPlayer } from "./useRecitationPlayer";

interface Props {
  session: ReviewSession;
  player: RecitationPlayer;
  picked: ReviewItem | null;
  page: number;
  /** The `sura:aya` whose reciter is loading or playing. */
  hearing: string | null;
  loadingReciter: boolean;
  onHearReciter: (sura: number, aya: number) => void;
  onStopReciter: () => void;
  onBack: () => void;
}

/** The bars around the page in a review. The bottom one holds the player, or the
 *  slip that was picked, and stays beside the page number: no ayah is covered. */
const ReviewMushafPills: React.FC<Props> = ({
  session,
  player,
  picked,
  page,
  hearing,
  loadingReciter,
  onHearReciter,
  onStopReciter,
  onBack,
}) => {
  const { t, lang } = useLang();
  const sound = player.missing ? "none" : session.sound;

  const pickedSlip = ({ sura, aya, kind }: ReviewItem) => {
    const key = `${sura}:${aya}`;
    const range = sound === "ready" && playRange(session.spans, sura, aya, session.durationMs);
    const mine = player.playing && player.ayah === key;
    const reciter = hearing === key;
    return (
      <>
        <SlipIcon kind={isTajweed(kind) ? "tajweed" : "mistake"} />
        <p className="rec-picked-what" role="status">
          <span className={slipClass(kind)}>{slipLabel(kind, t)}</span>
          <span className="rec-pill-sub">
            {t.mushaf.mistakeAyah(lang === "ar" ? toHindiNumbers(aya) : String(aya))}
          </span>
        </p>
        {range && (
          <button
            type="button"
            className="rf-btn rf-btn--primary rec-picked-btn"
            onClick={() => (mine ? player.stop() : player.play(range))}
            aria-label={mine ? t.mushaf.stopAyah : t.mushaf.hearMe}
          >
            <PlayIcon playing={mine} />
            {t.mushaf.me}
          </button>
        )}
        <button
          type="button"
          className="rf-btn rf-btn--secondary rec-picked-btn"
          onClick={() => (reciter ? onStopReciter() : onHearReciter(sura, aya))}
          aria-label={reciter ? t.mushaf.stopAyah : t.mushaf.hearReciter}
          aria-busy={reciter && loadingReciter}
        >
          <PlayIcon playing={reciter} />
          {t.mushaf.reciter}
        </button>
      </>
    );
  };

  return (
    <>
      <div className="rec-pill rec-pill--top">
        <ReviewTop session={session} onBack={onBack} />
      </div>
      {(picked || sound !== "unsupported") && (
        <div
          className={`rec-pill rec-pill--bottom ${picked ? "rec-pill--picked" : "rec-pill--track"} ${pillSide(page)}`}
        >
          {picked ? (
            pickedSlip(picked)
          ) : sound === "ready" ? (
            <RecitationTrack session={session} player={player} />
          ) : (
            <p className="rec-pill-note" role="status">
              {sound === "preparing" ? t.mushaf.soundPreparing : t.mushaf.soundMissing}
            </p>
          )}
        </div>
      )}
    </>
  );
};

export default ReviewMushafPills;
