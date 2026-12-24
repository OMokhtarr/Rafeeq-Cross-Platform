import React, { useEffect, useState } from "react";
import { ensureSurahNamesFont } from "../../../core/services/api/font.loader";
import { getSurahNameArabic } from "../../../core/services/data/metadata.service";
import "./SurahCalligraphy.css";

/**
 * Whether the calligraphic font is usable. Until then show the name as plain
 * text: the glyphs are picked by typing digits, which would be visible.
 */
export function useSurahNamesFontReady(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let cancelled = false;
    ensureSurahNamesFont().then((loaded) => {
      if (!cancelled) setReady(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return ready;
}

/**
 * A surah's name in the mushaf's calligraphy: the font turns the three-digit
 * surah number into the name. Render only once the font is ready.
 */
const SurahCalligraphy: React.FC<{ sura: number; className?: string }> = ({
  sura,
  className = "",
}) => (
  <span
    className={`surah-calligraphy ${className}`.trim()}
    role="img"
    aria-label={getSurahNameArabic(sura)}
    lang="ar"
    translate="no"
  >
    {String(sura).padStart(3, "0")}
  </span>
);

export default SurahCalligraphy;
