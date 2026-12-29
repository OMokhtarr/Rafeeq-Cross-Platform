import { useEffect, useState } from "react";
import { listRecitations } from "../../../core/services/audio/recitations.service";
import { logText } from "../../../core/services/audio/stt/log-text";
import { fromSaved, type ReviewSession } from "./reviewSession";

/** The saved session with this id, once it is read. */
export function useSavedSession(id: string | null): ReviewSession | null {
  const [session, setSession] = useState<ReviewSession | null>(null);
  useEffect(() => {
    if (id === null) return;
    let gone = false;
    listRecitations()
      .then((all) => {
        const saved = all.find((it) => it.id === id);
        if (!gone && saved) setSession(fromSaved(saved));
      })
      .catch((err) => console.log("[recitations] open failed", logText(err)));
    return () => {
      gone = true;
    };
  }, [id]);
  return session?.id === id ? session : null;
}
