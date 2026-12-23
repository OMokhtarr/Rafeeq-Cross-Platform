import { useEffect, useRef } from "react";

/**
 * Surfaces a recite session's error once, when it occurs, through the page's
 * own handler (each recite surface words its errors differently).
 */
export function useReciteMicError(
  micError: string | null,
  onError: (message: string) => void,
): void {
  // The page's handler is usually an inline closure; reading it through a
  // ref keeps the effect keyed on the error alone, so it fires once per error.
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    if (micError) onErrorRef.current(micError);
  }, [micError]);
}
