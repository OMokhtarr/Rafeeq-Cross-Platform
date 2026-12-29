import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

interface Options {
  onPage: (page: number) => void;
  onVerse: (verseKey: string) => void;
}

/** Follows `/viewer?page=53&v=3:23`, each link once. The viewer stays mounted under
 *  other pages: coming back from one keeps the page the user had turned to. */
export function useViewerLink({ onPage, onVerse }: Options): void {
  const { pathname, search, key } = useLocation();
  const followedRef = useRef<string | undefined | null>(null);
  useEffect(() => {
    if (pathname !== "/viewer" || followedRef.current === key) return;
    followedRef.current = key;
    const params = new URLSearchParams(search);
    const page = parseInt(params.get("page") || "", 10);
    if (Number.isFinite(page) && page >= 1) onPage(page);
    const v = params.get("v");
    if (v && /^\d+:\d+$/.test(v)) onVerse(v);
  }, [pathname, search, key]);
}
