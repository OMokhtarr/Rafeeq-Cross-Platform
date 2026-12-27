import React from "react";
import "./LiveWords.css";

/**
 * The recited words on one line, as they are heard. When the line is full the
 * oldest words leave it, so the newest are always in view.
 */
const LiveWords: React.FC<{ text: string }> = ({ text }) => (
  <span className="live-words">
    <span className="live-words-text">{text}</span>
  </span>
);

export default LiveWords;
