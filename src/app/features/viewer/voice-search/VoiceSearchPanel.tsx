/**
 * What Search shows in place of the recents while a voice search runs, and
 * when it ends without a verse.
 */

import React from "react";
import { useLang } from "../../../core/context/LanguageContext";
import { MicIcon } from "./MicIcon";
import type { VoiceSearchState } from "./useVoiceSearch";
import "./VoiceSearchPanel.css";

interface Props {
  state: Exclude<VoiceSearchState, { status: "idle" } | { status: "found" }>;
  onStop: () => void;
  onRetry: () => void;
}

const VoiceSearchPanel: React.FC<Props> = ({ state, onStop, onRetry }) => {
  const { t } = useLang();
  const tv = t.voiceSearch;
  const micOn = state.status === "starting" || state.status === "listening";

  const copy = (): { title: string; hint: string } => {
    switch (state.status) {
      case "starting":
        return { title: tv.starting, hint: tv.hint };
      case "listening":
        return {
          title: tv.listening,
          hint: state.keepReciting ? tv.keepReciting : tv.hint,
        };
      case "not-found":
        return { title: tv.notFound, hint: tv.notFoundHint };
      case "error":
        return state.reason === "mic-denied"
          ? { title: tv.micDenied, hint: tv.micDeniedHint }
          : { title: tv.failed, hint: tv.failedHint };
    }
  };
  const { title, hint } = copy();

  return (
    <section className="voice-panel">
      <span
        className={`voice-panel-mic${state.status === "listening" ? " is-listening" : ""}`}
      >
        <MicIcon size={34} />
      </span>
      <div className="voice-panel-copy" role="status">
        <h2 className="voice-panel-title">{title}</h2>
        <p className="voice-panel-hint">{hint}</p>
      </div>
      <button
        type="button"
        className={`rf-btn ${micOn ? "rf-btn--secondary" : "rf-btn--primary"}`}
        onClick={micOn ? onStop : onRetry}
      >
        {micOn ? tv.stop : tv.retry}
      </button>
    </section>
  );
};

export default VoiceSearchPanel;
