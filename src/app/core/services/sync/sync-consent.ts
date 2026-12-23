/**
 * Whether an account's person agreed to sync from this phone.
 *
 * Synced data includes religious activity (worship tracker, Hifz), so it is
 * never sent until they say yes (see sync.service.ts). Kept per account, on
 * this phone only. A "no" is remembered too, so they are not asked on every
 * launch; the Account page can ask again.
 *
 * Storage errors are thrown, not swallowed: a sync that can't tell whether it
 * may run must fail rather than guess. The key belongs to no collection.
 */

const CONSENT_KEY = "rafiq_sync_consent_v1";

export type SyncConsent = "yes" | "no";

function readAll(): Record<string, unknown> {
  const raw = localStorage.getItem(CONSENT_KEY);
  if (!raw) return {};
  try {
    const saved: unknown = JSON.parse(raw);
    return saved && typeof saved === "object" ? (saved as Record<string, unknown>) : {};
  } catch {
    // Unreadable answers count as none: they are asked again.
    return {};
  }
}

/** The answer `userId` gave on this phone; null when they were never asked. */
export function getSyncConsent(userId: string): SyncConsent | null {
  const answer = readAll()[userId];
  return answer === "yes" || answer === "no" ? answer : null;
}

export function setSyncConsent(userId: string, answer: SyncConsent): void {
  localStorage.setItem(CONSENT_KEY, JSON.stringify({ ...readAll(), [userId]: answer }));
}
