import React from "react";
import "./PageEdgeMark.css";

interface PageEdgeMarkProps {
  page: number;
}

/**
 * A faded gold hairline on the page's outer edge, so the reader can tell a
 * right-hand page from a left-hand one, as in a printed mushaf. Odd pages are
 * right-hand pages (line on the right), even pages left-hand.
 *
 * Absolutely positioned: the parent must be `position: relative`. It sits
 * inside the parent's side padding and takes no layout space.
 */
const PageEdgeMark: React.FC<PageEdgeMarkProps> = ({ page }) => (
  <div
    aria-hidden="true"
    className={`page-edge-mark page-edge-mark--${page % 2 === 1 ? "right" : "left"}`}
  />
);

export default PageEdgeMark;
