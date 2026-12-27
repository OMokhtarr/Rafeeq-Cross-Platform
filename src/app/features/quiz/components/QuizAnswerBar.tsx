import React, { RefObject } from "react";
import LiveWords from "../../../shared/components/live-words/LiveWords";
import type { UseQuizReciteResult } from "../hooks/useQuizRecite";
import "./QuizAnswerBar.css";

interface Props {
  inputRef: RefObject<HTMLInputElement>;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onFocus: () => void;
  answered: boolean;
  recite: Pick<
    UseQuizReciteResult,
    "isArmed" | "recordingSeconds" | "noMatchHint" | "lastChunkText"
  >;
  onReciteToggle: () => void;
  labels: {
    inputPlaceholder: string;
    recite: string;
    reciteStop: string;
    reciteListening: string;
    reciteNoMatch: string;
  };
}

function formatDuration(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Where a quiz question is answered, by typing or by reciting. While
 *  reciting it looks like the page viewer's recording bar (PageViewer.css
 *  .recite-recording-bar): pulsing mic, time, live words. The mic is the same
 *  button in both states, so it stops from where it was started. */
const QuizAnswerBar: React.FC<Props> = ({
  inputRef,
  value,
  onChange,
  onSubmit,
  onFocus,
  answered,
  recite,
  onReciteToggle,
  labels,
}) => {
  const listening = recite.isArmed;
  return (
    <div
      className={`quiz-answer-bar${answered ? " quiz-answer-bar--answered" : ""}`}
    >
      <button
        type="button"
        className={`quiz-answer-mic${listening ? " quiz-answer-mic--listening" : ""}`}
        onClick={onReciteToggle}
        disabled={answered && !listening}
        aria-label={listening ? labels.reciteStop : labels.recite}
      >
        {listening && <span className="quiz-answer-mic-dot" aria-hidden="true" />}
        <svg
          viewBox="0 0 24 24"
          width="22"
          height="22"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M12 1a4 4 0 014 4v7a4 4 0 01-8 0V5a4 4 0 014-4z" />
          <path d="M19 10v2a7 7 0 01-14 0v-2" />
          <line x1="12" y1="19" x2="12" y2="23" />
          <line x1="8" y1="23" x2="16" y2="23" />
        </svg>
      </button>
      {listening ? (
        <>
          <span className="quiz-answer-duration">
            {formatDuration(recite.recordingSeconds)}
          </span>
          <span
            className={`quiz-answer-transcript${
              recite.noMatchHint ? " quiz-answer-transcript--warn" : ""
            }`}
          >
            {recite.noMatchHint ? (
              labels.reciteNoMatch
            ) : recite.lastChunkText ? (
              <LiveWords text={recite.lastChunkText} />
            ) : (
              labels.reciteListening
            )}
          </span>
        </>
      ) : (
        <input
          ref={inputRef}
          type="text"
          dir="rtl"
          inputMode="text"
          enterKeyHint={answered ? "done" : "send"}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !answered && onSubmit()}
          onFocus={onFocus}
          readOnly={answered}
          placeholder={labels.inputPlaceholder}
          className="quiz-answer-input"
        />
      )}
    </div>
  );
};

export default QuizAnswerBar;
