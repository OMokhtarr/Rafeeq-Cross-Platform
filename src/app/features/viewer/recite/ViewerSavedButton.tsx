import React from "react";
import { useLang } from "../../../core/context/LanguageContext";
import { recordingSupported } from "../../../core/services/audio/recitations.service";
import { tourAttr } from "../../onboarding/tourCatalog";

interface Props {
  reciteMode: boolean;
  /** The open page is bookmarked. */
  pageSaved: boolean;
  onOpen: (path: string) => void;
}

const ICON = {
  viewBox: "0 0 24 24",
  width: 22,
  height: 22,
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

/** The toolbar's way to what the user kept: the bookmarks, or the saved
 *  recitations while Recite Mode is on. */
const ViewerSavedButton: React.FC<Props> = ({ reciteMode, pageSaved, onOpen }) => {
  const { t } = useLang();
  if (reciteMode && recordingSupported()) {
    return (
      <button
        type="button"
        {...tourAttr("viewer.savedRecitations.button")}
        className="toolbar-button saved-recitations-button"
        onClick={() => onOpen("/saved-recitations")}
        title={t.mushaf.savedRecitations}
        aria-label={t.mushaf.savedRecitations}
      >
        <svg {...ICON} fill="none">
          <path d="M4 6h16M4 12h7M4 18h7" />
          <path d="M15 11.500v8l6-4z" fill="currentColor" />
        </svg>
      </button>
    );
  }
  return (
    <button
      type="button"
      {...tourAttr("viewer.nav")}
      className={`toolbar-button bookmark-button${pageSaved ? " bookmark-button--active" : ""}`}
      onClick={() => onOpen("/bookmarks")}
      title="Bookmarks"
      aria-label="Bookmarks"
    >
      <svg {...ICON} fill={pageSaved ? "currentColor" : "none"}>
        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />
      </svg>
    </button>
  );
};

export default ViewerSavedButton;
