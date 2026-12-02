import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { ScreenOrientation } from "@capacitor/screen-orientation";
import { useIonViewDidEnter, useIonViewWillLeave } from "@ionic/react";

/**
 * Lets the phone rotate while this page is on screen, and puts it back to
 * portrait when the page leaves.
 *
 * The app is portrait-locked in AndroidManifest.xml. The Mushaf page viewer is
 * the one exception: turning the phone sideways gives a full-width page that
 * scrolls, which is how the reader gets bigger Quran text (it replaces zoom).
 *
 * Unlocking hands rotation back to the OS, so the system auto-rotate switch
 * still decides: with auto-rotate off the viewer simply stays in portrait.
 * Native only — a browser can't lock orientation outside fullscreen, and a
 * desktop window doesn't rotate anyway.
 */
export function useViewerRotation(): void {
  useIonViewDidEnter(() => {
    if (Capacitor.isNativePlatform()) ScreenOrientation.unlock().catch(() => {});
  });

  useIonViewWillLeave(() => {
    lockPortrait();
  });

  // Ionic's leave hook doesn't run if the page is torn down some other way.
  useEffect(() => lockPortrait, []);
}

function lockPortrait(): void {
  if (!Capacitor.isNativePlatform()) return;
  ScreenOrientation.lock({ orientation: "portrait" }).catch(() => {});
}
