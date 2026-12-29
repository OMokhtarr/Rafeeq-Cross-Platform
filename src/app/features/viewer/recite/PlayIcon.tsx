import React from "react";

/** Play, or stop while it sounds. */
const PlayIcon: React.FC<{ playing: boolean }> = ({ playing }) => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
    {playing ? (
      <rect x="6" y="6" width="12" height="12" rx="1.5" />
    ) : (
      <polygon points="7 4 20 12 7 20" />
    )}
  </svg>
);

export default PlayIcon;
