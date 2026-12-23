/**
 * Which account this phone's synced data belongs to.
 *
 * Data stays on the phone after sign-out, so the next person to sign in may
 * not be its owner. Sync never runs for an account other than the owner until
 * that person has chosen what happens to the data (see sync.service.ts).
 *
 * Storage errors are thrown, not swallowed: a sync that can't tell whose data
 * it holds must fail rather than guess. The key belongs to no collection.
 */

const OWNER_KEY = "rafiq_sync_owner_v1";

export const getDataOwner = (): string | null => localStorage.getItem(OWNER_KEY);

export const setDataOwner = (userId: string): void => localStorage.setItem(OWNER_KEY, userId);
