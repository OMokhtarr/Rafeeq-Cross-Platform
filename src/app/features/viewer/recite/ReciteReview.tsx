import React, { useEffect, useMemo, useState } from "react";
import { useLang } from "../../../core/context/LanguageContext";
import { playRange } from "../../../core/hooks/recite/shared/ayahTimeline";
import { reviewWord, type ReviewItem } from "../../../core/hooks/recite/shared/reciteReview";
import { countKinds } from "../../../core/hooks/recite/shared/slipCounts";
import { isTajweed } from "../../../core/hooks/recite/shared/tajweedNotes";
import { SlipCount, SlipIcon } from "../ReciteCountersPill";
import { tourAttr } from "../../onboarding/tourCatalog";
import { slipClass, slipLabel } from "../slipLabel";
import { ayahLabel, rangeLabel } from "./format";
import PlayIcon from "./PlayIcon";
import RecitationTrack from "./RecitationTrack";
import type { ReviewSession } from "./reviewSession";
import type { RecitationPlayer } from "./useRecitationPlayer";
import "./ReciteReview.css";

interface ReviewTopProps {
  session: ReviewSession;
  onBack: () => void;
  children?: React.ReactNode;
}

/** The top pill of a review: back, what was recited, and both counts. */
export const ReviewTop: React.FC<ReviewTopProps> = ({ session, onBack, children }) => {
  const { t, lang, isRTL } = useLang();
  const counts = countKinds(session.slips);
  return (
    <>
      <button
        type="button"
        className="rec-review-icon"
        onClick={onBack}
        aria-label={t.mushaf.goBack}
      >
        <svg
          viewBox="0 0 24 24"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d={isRTL ? "M9 5l7 7-7 7" : "M15 5l-7 7 7 7"} />
        </svg>
      </button>
      <h2 className="rec-review-title">{rangeLabel(session.from, session.to, lang)}</h2>
      <span className="rec-counts">
        <SlipCount kind="mistake" count={counts.mistakes} />
        <SlipCount kind="tajweed" count={counts.tajweed} />
      </span>
      {children}
    </>
  );
};

interface Props {
  session: ReviewSession;
  player: RecitationPlayer;
  /** The `sura:aya` whose reciter is loading or playing. */
  hearing: string | null;
  loadingReciter: boolean;
  onHearReciter: (sura: number, aya: number) => void;
  onStopReciter: () => void;
  /** Show the session on the mushaf, at this word if one was tapped. */
  onShowPage: (item?: ReviewItem) => void;
  onBack: () => void;
  /** Out of sight behind the mushaf, but still there, so it keeps its place. */
  behind?: boolean;
  footer?: React.ReactNode;
}

/** The review of a session: its sound and its slips, by ayah. Hints and no score:
 *  it ends by saying that the app does not check everything. */
const ReciteReview: React.FC<Props> = ({
  session,
  player,
  hearing,
  loadingReciter,
  onHearReciter,
  onStopReciter,
  onShowPage,
  onBack,
  behind = false,
  footer,
}) => {
  const { t, lang, isRTL } = useLang();
  const { slips, spans, durationMs } = session;
  const sound = player.missing ? "none" : session.sound;

  const [words, setWords] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    let gone = false;
    void Promise.all(
      slips.map(async (item): Promise<[string, string]> => [item.key, await reviewWord(item)]),
    ).then((entries) => {
      if (!gone) setWords(new Map(entries));
    });
    return () => {
      gone = true;
    };
  }, [slips]);

  const ayahs = useMemo(() => {
    const byAyah = new Map<string, ReviewItem[]>();
    for (const item of slips) {
      const key = `${item.sura}:${item.aya}`;
      byAyah.set(key, [...(byAyah.get(key) ?? []), item]);
    }
    return [...byAyah];
  }, [slips]);

  return (
    <section
      className={`rec-review${behind ? " rec-review--behind" : ""}`}
      role="dialog"
      aria-label={t.mushaf.reviewTitle}
      dir={isRTL ? "rtl" : "ltr"}
    >
      <header className="rec-pill rec-pill--review">
        <ReviewTop session={session} onBack={onBack}>
          <button
            type="button"
            className="rec-review-icon"
            onClick={() => onShowPage()}
            aria-label={t.mushaf.showOnMushaf}
          >
            <svg
              viewBox="0 0 24 24"
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 6c-2-1.500-5-2-9-2v14c4 0 7 .5 9 2 2-1.500 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14" />
            </svg>
          </button>
        </ReviewTop>
      </header>

      <div className="rec-review-scroll">
        <div className="rec-review-content">
          <div className="rec-review-sound">
            {sound === "ready" && <RecitationTrack session={session} player={player} />}
            {(sound === "preparing" || sound === "none") && (
              <p role="status">
                {sound === "preparing" ? t.mushaf.soundPreparing : t.mushaf.soundMissing}
              </p>
            )}
          </div>

          {ayahs.map(([key, items]) => {
            const { sura, aya } = items[0];
            const range = playRange(spans, sura, aya, durationMs);
            const mine = player.playing && player.ayah === key;
            const reciter = hearing === key;
            return (
              <section key={key} className="rec-review-ayah">
                <h3>{ayahLabel(items[0], lang)}</h3>
                <ul>
                  {items.map((item) => (
                    <li key={item.key}>
                      <button
                        type="button"
                        className="rec-review-row"
                        onClick={() => onShowPage(item)}
                      >
                        <SlipIcon kind={isTajweed(item.kind) ? "tajweed" : "mistake"} />
                        <span className="rec-review-what">{slipLabel(item.kind, t)}</span>
                        <span
                          className={`rec-review-word ${slipClass(item.kind)}`}
                          lang="ar"
                          dir="rtl"
                        >
                          {words.get(item.key)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="rec-review-hear">
                  {range && (sound === "ready" || sound === "preparing") && (
                    <button
                      type="button"
                      className="rf-btn rf-btn--primary rec-review-me"
                      {...tourAttr("viewer.review.hearMe")}
                      disabled={sound === "preparing"}
                      onClick={() => (mine ? player.stop() : player.play(range))}
                    >
                      <PlayIcon playing={mine} />
                      {mine ? t.mushaf.stopAyah : t.mushaf.hearMe}
                    </button>
                  )}
                  <button
                    type="button"
                    className="rf-btn rf-btn--secondary rec-review-reciter"
                    onClick={() => (reciter ? onStopReciter() : onHearReciter(sura, aya))}
                    aria-busy={reciter && loadingReciter}
                  >
                    <PlayIcon playing={reciter} />
                    {reciter ? t.mushaf.stopAyah : t.mushaf.hearReciter}
                  </button>
                </div>
              </section>
            );
          })}

          {slips.length === 0 && <p className="rec-review-clean">{t.mushaf.noSlipsNoticed}</p>}
          <p className="rec-review-limits">{t.mushaf.reviewLimits}</p>
        </div>
      </div>
      {footer}
    </section>
  );
};

export default ReciteReview;
