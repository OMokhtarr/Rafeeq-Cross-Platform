/**
 * Play update check.
 *
 * Asks Google Play (through the in-project RafeeqUpdate plugin) whether a
 * newer Rafeeq is offered to this user, and keeps the once-per-version rule:
 * a version the user has already seen the "new version" card for — whether
 * they tapped Update or Later — is not offered again. Android only; elsewhere,
 * and whenever Play can't answer (sideloaded build, no Play, offline), there
 * is simply no update.
 */

import { Capacitor, registerPlugin } from "@capacitor/core";

interface RafeeqUpdatePlugin {
  check(): Promise<{ available: boolean; availableVersionCode?: number }>;
  openStore(): Promise<void>;
}

const RafeeqUpdate = registerPlugin<RafeeqUpdatePlugin>("RafeeqUpdate");

/** The versionCode the user last saw the card for. */
export const DISMISSED_KEY = "rafiq_update_dismissed_v1";

/** The versionCode Play offers this user, or null when there is none to offer. */
export async function checkForUpdate(): Promise<number | null> {
  if (Capacitor.getPlatform() !== "android") return null;
  try {
    const { available, availableVersionCode } = await RafeeqUpdate.check();
    return available && typeof availableVersionCode === "number" ? availableVersionCode : null;
  } catch {
    return null;
  }
}

/** Opens Rafeeq's Play Store page. */
export async function openStore(): Promise<void> {
  try {
    await RafeeqUpdate.openStore();
  } catch {
    // Nothing more to do — the card is already closed.
  }
}

function dismissedCode(): number | null {
  const n = Number.parseInt(localStorage.getItem(DISMISSED_KEY) ?? "", 10);
  return Number.isFinite(n) ? n : null;
}

/** True when `offered` is newer than the version the user last saw the card for. */
export function shouldOffer(offered: number | null): boolean {
  if (offered === null) return false;
  const seen = dismissedCode();
  return seen === null || offered > seen;
}

/** Records that the user has seen the card for `code`. */
export function markOffered(code: number): void {
  localStorage.setItem(DISMISSED_KEY, String(code));
}
