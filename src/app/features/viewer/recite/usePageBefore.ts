import { useEffect, useMemo, useRef } from "react";

/** The page the user was on before a saved session was shown on its own pages.
 *  Forgotten when the session closes, whichever way that happens. */
export function usePageBefore(savedOpen: boolean) {
  const ref = useRef<number | null>(null);
  useEffect(() => {
    if (!savedOpen) ref.current = null;
  }, [savedOpen]);
  return useMemo(
    () => ({
      /** The first page counts, until it is taken. */
      remember: (page: number) => {
        ref.current ??= page;
      },
      take: () => {
        const page = ref.current;
        ref.current = null;
        return page;
      },
    }),
    [],
  );
}
