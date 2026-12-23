/**
 * SYNC CONTEXT
 *
 * Runs cloud sync while someone is signed in (and sign-in is configured) and
 * tells the UI how it is going. Triggers: becoming active, the app coming
 * back to the foreground, the network coming back, and local edits (debounced).
 *
 * When the person signs out the provider simply stops; the sync state and the
 * cloud data are left alone, so signing in again merges normally.
 *
 * One sync runs at a time. A trigger that arrives while one is running (a
 * local edit, or a different account becoming active) schedules one more run
 * after it settles, so the running result is never trusted for later changes.
 *
 * When the phone holds another account's data, sync waits (status "choose")
 * and the person is asked what to do with it, once per sign-in or launch; the
 * Account page can ask again (PhoneDataSheet).
 *
 * Before an account's first sync on this phone the person is asked to agree
 * (status "consent", SyncConsentSheet). "Not now" is remembered: only the
 * Account page asks again.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { App as CapApp } from "@capacitor/app";
import { useAuth } from "./AuthContext";
import { onLocalChange } from "../services/sync/local-changes";
import {
  addPhoneDataToAccount,
  getLastSyncedAt,
  mustChoose,
  replaceWithAccountData,
  syncNow as runSync,
} from "../services/sync/sync.service";
import { getSyncConsent, setSyncConsent, type SyncConsent } from "../services/sync/sync-consent";

export type SyncStatus = "off" | "syncing" | "synced" | "offline" | "error" | "choose" | "consent";
/** What to do with another account's data: merge it into this account, or remove it from the phone. */
export type PhoneDataChoice = "add" | "replace";

interface SyncCtx {
  active: boolean;
  status: SyncStatus;
  lastSyncedAt: string | null;
  /** Starts a sync now; does nothing while sync is not active. */
  syncNow: () => void;
  /** The question about another account's data is on screen. */
  choiceOpen: boolean;
  openChoice: () => void;
  closeChoice: () => void;
  /** Carries out the answer; resolves false when it failed and can be tried again. */
  choosePhoneData: (choice: PhoneDataChoice) => Promise<boolean>;
  /** The question whether to sync at all is on screen. */
  consentOpen: boolean;
  openConsent: () => void;
  /** Saves the answer and closes the question; "yes" starts the first sync. */
  answerConsent: (answer: SyncConsent) => void;
}

/** Quiet time after the last local edit before it is synced. */
const DEBOUNCE_MS = 5000;

const Ctx = createContext<SyncCtx>({
  active: false,
  status: "off",
  lastSyncedAt: null,
  syncNow: () => {},
  choiceOpen: false,
  openChoice: () => {},
  closeChoice: () => {},
  choosePhoneData: async () => false,
  consentOpen: false,
  openConsent: () => {},
  answerConsent: () => {},
});

export const SyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { enabled, user } = useAuth();
  const userId = user?.id ?? null;
  const active = enabled && !!userId;

  const [status, setStatus] = useState<SyncStatus>("off");
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [choiceOpen, setChoiceOpen] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);

  const activeUserRef = useRef<string | null>(null);
  /** The account already asked since it signed in: closing the question must not bring it back on every trigger. */
  const askedRef = useRef<string | null>(null);
  const running = useRef(false);
  const again = useRef(false);
  // Starts a sync for the user active right now; null while inactive.
  const startRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!active || !userId) {
      activeUserRef.current = null;
      startRef.current = null;
      askedRef.current = null;
      setChoiceOpen(false);
      setConsentOpen(false);
      setStatus("off");
      return;
    }
    activeUserRef.current = userId;
    setLastSyncedAt(getLastSyncedAt(userId));

    const start = () => {
      if (running.current) {
        again.current = true;
        setStatus("syncing");
        return;
      }
      running.current = true;
      setStatus("syncing");
      void runSync(userId).then((result) => {
        running.current = false;
        // Not active any more: the result belongs to nobody on screen.
        if (activeUserRef.current === null) {
          again.current = false;
          return;
        }
        if (again.current) {
          again.current = false;
          startRef.current?.();
          return;
        }
        if (result.status === "synced") {
          setLastSyncedAt(getLastSyncedAt(activeUserRef.current));
        }
        setStatus(result.status);
        if (result.status === "choose" && askedRef.current !== activeUserRef.current) {
          askedRef.current = activeUserRef.current;
          setChoiceOpen(true);
        }
        if (result.status === "consent" && getSyncConsent(activeUserRef.current) === null) {
          setConsentOpen(true);
        }
      });
    };
    startRef.current = start;
    // A run left over from before this effect (signed out, another account) was
    // not for this activation: run once more when it settles.
    start();

    let timer: ReturnType<typeof setTimeout> | null = null;
    const onChange = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(start, DEBOUNCE_MS);
    };
    const unsubscribe = onLocalChange(onChange);
    const onOnline = () => start();
    window.addEventListener("online", onOnline);
    const resume = CapApp.addListener("resume", () => start());

    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
      window.removeEventListener("online", onOnline);
      resume.then((h) => h.remove()).catch(() => {});
    };
  }, [active, userId]);

  const syncNow = useCallback(() => startRef.current?.(), []);

  const openChoice = useCallback(() => setChoiceOpen(true), []);
  const closeChoice = useCallback(() => setChoiceOpen(false), []);

  const openConsent = useCallback(() => setConsentOpen(true), []);
  const answerConsent = useCallback((answer: SyncConsent) => {
    setConsentOpen(false);
    const id = activeUserRef.current;
    if (!id) return;
    try {
      setSyncConsent(id, answer);
    } catch (err) {
      // Not saved: sync stays off, and they are asked again.
      console.error("[sync] could not save the sync answer", err);
      return;
    }
    if (answer === "yes") startRef.current?.();
  }, []);

  const choosePhoneData = useCallback(async (choice: PhoneDataChoice): Promise<boolean> => {
    const id = activeUserRef.current;
    if (!id) return false;
    // Triggers that arrive meanwhile wait for one more run, as during a sync.
    running.current = true;
    setStatus("syncing");
    const result = await (choice === "add" ? addPhoneDataToAccount(id) : replaceWithAccountData(id));
    running.current = false;
    // Signed out, or another account by now: its own run was held back above.
    if (activeUserRef.current !== id) {
      again.current = false;
      startRef.current?.();
      return false;
    }
    if (mustChoose(id)) {
      again.current = false;
      setStatus("choose");
      return false;
    }
    setChoiceOpen(false);
    setLastSyncedAt(getLastSyncedAt(id));
    setStatus(result.status);
    if (again.current) {
      again.current = false;
      startRef.current?.();
    }
    return true;
  }, []);

  const value = useMemo<SyncCtx>(
    () => ({
      active,
      status: active ? status : "off",
      lastSyncedAt,
      syncNow,
      choiceOpen,
      openChoice,
      closeChoice,
      choosePhoneData,
      consentOpen,
      openConsent,
      answerConsent,
    }),
    [active, status, lastSyncedAt, syncNow, choiceOpen, openChoice, closeChoice, choosePhoneData, consentOpen, openConsent, answerConsent],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};

export const useSync = (): SyncCtx => useContext(Ctx);
