/**
 * Preview images for the Mushaf type screen: page 597 of each mushaf, captured
 * from the app's own renderer in both themes, with and without tajweed colours.
 * Static files, so the screen works offline and never fetches a page of a
 * mushaf that is not selected.
 */

import { layoutFor, type MushafKind } from "../../core/services/api/mushaf.config";

/** The page shown: At-Tin and Al-Alaq, where the 1405 and 1421 lines differ. */
export const PREVIEW_PAGE = 597;

export function mushafPreviewSrc(kind: MushafKind, night: boolean, tajweed: boolean): string {
  const theme = night ? "night" : "day";
  const colours = tajweed ? "tajweed" : "plain";
  return `/images/mushaf-preview/${layoutFor(kind)}-${theme}-${colours}.webp`;
}
