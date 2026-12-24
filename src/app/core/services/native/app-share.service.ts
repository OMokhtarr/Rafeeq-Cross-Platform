/**
 * Sharing and rating Rafeeq from the Account page.
 *
 * Each platform links to its own store; the web build links to Google Play,
 * where the app is live.
 */

import { Capacitor } from "@capacitor/core";
import { Share } from "@capacitor/share";
import { openStore } from "./app-update.service";

export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.rafeeq.quranquiz";
export const APP_STORE_URL = "https://apps.apple.com/app/id6849807442";

export type ShareOutcome = "shared" | "cancelled" | "copied" | "failed";

function storeUrl(): string {
  return Capacitor.getPlatform() === "ios" ? APP_STORE_URL : PLAY_STORE_URL;
}

/**
 * True when the share sheet did open: the user closed it, or tapped twice.
 * Browsers report closing as an AbortError; the native plugins only by message.
 */
function sheetWasOpen(err: unknown): boolean {
  const { name, message } = (err ?? {}) as { name?: string; message?: string };
  return name === "AbortError" || /cancell?ed|in progress/i.test(message ?? "");
}

/** Opens the system share sheet; where there is none, copies the store link. */
export async function shareApp(text: string): Promise<ShareOutcome> {
  const url = storeUrl();
  try {
    await Share.share({ title: "Rafeeq", text, url });
    return "shared";
  } catch (err) {
    if (sheetWasOpen(err)) return "cancelled";
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
}

/** Opens the app's store page, where it can be rated. */
export async function rateApp(): Promise<void> {
  if (Capacitor.getPlatform() === "android") {
    await openStore();
    return;
  }
  const url = storeUrl();
  window.open(url === APP_STORE_URL ? `${url}?action=write-review` : url, "_blank");
}
