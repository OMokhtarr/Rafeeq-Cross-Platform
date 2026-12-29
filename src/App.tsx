import React, { useEffect, useRef, useState } from "react";
import { IonApp, IonRouterOutlet, setupIonicReact } from "@ionic/react";
import { IonReactRouter } from "@ionic/react-router";
import { Route, Redirect, useLocation, useHistory } from "react-router-dom";
import { App as CapApp } from "@capacitor/app";
import { initMetadata } from "./app/core/services/data/metadata.service";
import {
  preloadAllPages,
  seedTextCorpus,
  reconcileMushafSelection,
} from "./app/core/services/data/quran.service";
import {
  preloadAllPageFonts,
  forgetRetiredFonts,
} from "./app/core/services/api/font.loader";
import { useSyncRefresh } from "./app/core/hooks/useSyncRefresh";
import { isNetworkReachable } from "./app/core/services/api/network.service";
import { useDoubleSwipeExit } from "./app/core/hooks/useDoubleSwipeExit";
import { useContentSync } from "./app/core/hooks/useContentSync";
import { closeTopOverlay } from "./app/core/utils/overlay-registry";
import { warmReciteEngine } from "./app/core/services/audio/stt/recite-engine.setting";
import { Capacitor } from "@capacitor/core";

import "@ionic/react/css/core.css";
import "@ionic/react/css/normalize.css";
import "@ionic/react/css/structure.css";
import "@ionic/react/css/typography.css";

import "./App.css";

import Home from "./app/features/home/pages/Home";
import Azkar from "./app/features/azkar/Azkar";
import AzkarReference from "./app/features/azkar/AzkarReference";
import PageViewer from "./app/features/viewer/PageViewer";
import SurahJuzSelection from "./app/features/viewer/pages/SurahJuzSelection";
import Search from "./app/features/viewer/pages/Search";
import SearchResults from "./app/features/viewer/pages/SearchResults";
import QuizList from "./app/features/quiz/pages/quiz-list/QuizList";
import AkmelAlAyahSetup from "./app/features/quiz/quizzes/akmel-alayah/pages/setup/AkmelAlAyahSetup";
import AkmelAlAyah from "./app/features/quiz/quizzes/akmel-alayah/pages/test/AkmelAlAyah";
import MutashabihatSetup from "./app/features/quiz/quizzes/mutashabihat/pages/setup/MutashabihatSetup";
import MutashabihatTest from "./app/features/quiz/quizzes/mutashabihat/pages/test/MutashabihatTest";
import AkmelAlNehayatSetup from "./app/features/quiz/quizzes/akmel-alnehayat/pages/setup/AkmelAlNehayatSetup";
import AkmelAlNehayat from "./app/features/quiz/quizzes/akmel-alnehayat/pages/test/AkmelAlNehayat";
import Settings from "./app/features/settings/Settings";
import MushafSettings from "./app/features/settings/MushafSettings";
import Widgets from "./app/features/settings/Widgets";
import PlaybackSettings from "./app/features/playback/PlaybackSettings";
import Account from "./app/features/account/Account";
import Bookmarks from "./app/features/bookmarks/Bookmarks";
import SavedRecitations from "./app/features/viewer/pages/SavedRecitations";
import TafsirSettings from "./app/features/tafsir/TafsirSettings";
import Hifz from "./app/features/hifz/Hifz";
import More from "./app/features/more/More";
import Feelings from "./app/features/feelings/Feelings";
import PrayerTimes from "./app/features/prayer-times/PrayerTimes";
import WorshipTracker from "./app/features/tracker/WorshipTracker";
import { ensureSince } from "./app/features/tracker/trackerStore";
import { toDayKey } from "./app/features/tracker/trackerLogic";
import { startWidgetBridge, widgetViewerPath } from "./app/core/services/native/widget-bridge";
import { TourProvider } from "./app/features/onboarding/TourProvider";
import UpdateNote from "./app/features/update/UpdateNote";
import { initOnboarding } from "./app/features/onboarding/onboardingStore";
import { RELEASE_FEATURE_KEYS } from "./app/features/onboarding/tourCatalog";

import { useKeyboardFit } from "./app/core/hooks/useKeyboardFit";
import { ThemeProvider } from "./app/core/context/ThemeContext";
import { LanguageProvider } from "./app/core/context/LanguageContext";
import { VerseVisibilityProvider } from "./app/core/context/VerseVisibilityContext";
import { PlaybackProvider } from "./app/core/context/PlaybackContext";
import { AuthProvider } from "./app/core/context/AuthContext";
import { completeOAuthRedirect } from "./app/core/services/auth/auth.service";
import { isAuthConfigured } from "./app/core/services/auth/supabase.client";
import {
  onReminderOpened,
  refreshReminders,
} from "./app/core/services/prayer/prayer-times.service";
import { SyncProvider } from "./app/core/context/SyncContext";
import { installWriteHook } from "./app/core/services/sync/local-changes";
import SignInSheet from "./app/features/account/SignInSheet";
import PhoneDataSheet from "./app/features/account/PhoneDataSheet";
import SyncConsentSheet from "./app/features/account/SyncConsentSheet";

// `hardwareBackButton: false` is load-bearing, not cosmetic.
//
// Capacitor's AppPlugin fires TWO things for a single back press: it notifies
// the "backButton" listeners (the ladder below) AND dispatches a "backbutton"
// DOM event. On a hybrid build Ionic listens for that DOM event and runs its
// own handler, which calls history.goBack(). So one press produced both the
// exit toast and a navigation — which is why backing out of a search-opened
// verse showed "press again to exit" and simultaneously returned to the
// results page.
//
// Turning it off leaves the ladder as the sole owner of back, which is what it
// was always written to be. Nothing here depends on Ionic's handling: the app
// uses no IonModal/IonAlert/IonActionSheet/IonMenu, and its own sheets close
// through the overlay registry.
setupIonicReact({ mode: "md", hardwareBackButton: false });

// Records which synced store each write touches, so cloud sync knows what changed.
installWriteHook();

// Main tab destinations that never go back: Back there counts toward exiting
// the app instead (two in a row), so it can't pop the user to whatever pushed
// the tab (e.g. a quiz).
const ROOT_TAB_PATHS = new Set<string>([
  "/",
  "/viewer",
  "/quiz-list",
  "/azkar",
  "/hifz",
  "/more",
]);

const MainRouterOutlet: React.FC = () => {
  const location = useLocation();
  const exit = useDoubleSwipeExit();
  // Keep a live ref to whether the *current* route is a root tab. The back
  // listener is registered once, so it reads this ref rather than re-binding
  // on every navigation.
  const isRootTabRef = useRef(false);
  isRootTabRef.current = ROOT_TAB_PATHS.has(location.pathname);

  // Keep the exit helpers in a ref for the same reason: the listener is
  // registered once, so it must not close over this render's callbacks.
  const exitRef = useRef(exit);
  exitRef.current = exit;

  const history = useHistory();
  const historyRef = useRef(history);
  historyRef.current = history;

  // A swipe that lands on a different route means the user went somewhere
  // rather than exiting, so the armed first swipe should not carry over.
  // Keyed on the path alone and dispatched through the ref: depending on `exit`
  // here would re-run this on every render — including the one the toast itself
  // causes — and disarm the swipe that was just armed.
  useEffect(() => {
    exitRef.current.reset();
  }, [location.pathname]);

  // Android's edge-swipe back and its 3-button Back both arrive here as one
  // event — Ionic's own swipe-back never fires, because swipeBackEnabled
  // defaults to `mode === "ios"` and this app runs in "md". Registering a
  // listener also replaces Capacitor's default (WebView goBack), so this
  // ladder owns the whole back behaviour.
  //
  // Don't hook the outlet's swipeHandler.canStart for this: Ionic asks it on
  // every touch-start within 50 px of the leading edge (the right edge in
  // Arabic), so a plain tap there — the Home tab in the bottom nav — would
  // count as a back swipe.
  useEffect(() => {
    const handle = CapApp.addListener("backButton", ({ canGoBack }) => {
      // 1. An open sheet/dialog swallows it.
      if (closeTopOverlay()) return;
      // 2. A main tab has nowhere to go: two in a row exit.
      if (isRootTabRef.current) {
        exitRef.current.attempt();
        return;
      }
      // 3. Anywhere else, go back.
      if (canGoBack) historyRef.current.goBack();
    });
    return () => {
      handle.then((h) => h.remove());
    };
  }, []);

  // Tapping an azkar reminder opens the app with rafeeq://azkar/<slot>
  // (AzkarReminderReceiver), a fasting reminder with rafeeq://tracker
  // (FastingReminderReceiver), and a streak reminder with rafeeq://hifz
  // (HifzStreakReminderReceiver). A cold start carries it as the launch URL; a
  // running app receives it as appUrlOpen. iOS reminders carry the same
  // links, delivered through onReminderOpened. rafeeq://auth/… is the end of
  // Android's Apple sign-in in the browser; a cold start there means the
  // app was killed while the tab was open, and the code still signs in.
  // A build without sign-in configured has nothing to finish, so it is ignored.
  useEffect(() => {
    const open = (url: string | undefined) => {
      if (url?.startsWith("rafeeq://auth/")) {
        if (isAuthConfigured()) void completeOAuthRedirect(url);
        return;
      }
      // A fasting reminder (FastingReminderReceiver) opens the Worship Tracker.
      if (url === "rafeeq://tracker") {
        historyRef.current.push("/tracker");
        return;
      }
      // A streak reminder (HifzStreakReminderReceiver) opens the Hifz page.
      if (url === "rafeeq://hifz") {
        historyRef.current.push("/hifz");
        return;
      }
      // The home-screen widgets (android/…/widgets) and the "continue
      // reading" app-icon shortcut open the Mushaf:
      // rafeeq://verse/<surah>:<ayah> at a verse, rafeeq://page/<n> at a
      // page, rafeeq://page where the reader left off.
      const viewer = widgetViewerPath(url);
      if (viewer) {
        historyRef.current.push(viewer);
        return;
      }
      // The app icon's long-press shortcuts (android/…/xml/shortcuts.xml).
      if (url === "rafeeq://azkar") {
        historyRef.current.push("/azkar");
        return;
      }
      if (url === "rafeeq://prayer-times") {
        historyRef.current.push("/prayer-times");
        return;
      }
      const m = url?.match(/^rafeeq:\/\/azkar\/(morning|evening)$/);
      if (m) historyRef.current.push(`/azkar/${m[1]}`);
    };
    CapApp.getLaunchUrl()
      .then((launch) => open(launch?.url))
      .catch(() => {});
    const handle = CapApp.addListener("appUrlOpen", ({ url }) => open(url));
    const stopReminderTaps = onReminderOpened(open);
    return () => {
      handle.then((h) => h.remove());
      stopReminderTaps();
    };
  }, []);

  // The Hifz and tracker home-screen widgets: take the prayers ticked on the
  // tracker widget, and keep both fed with the app's data (Android only).
  useEffect(() => startWidgetBridge(), []);

  // iOS books only a week or two of reminders ahead, so every launch and
  // every return to the app tops them up (a no-op on Android).
  useEffect(() => {
    refreshReminders();
    const handle = CapApp.addListener("resume", refreshReminders);
    return () => {
      handle.then((h) => h.remove());
    };
  }, []);

  return (
    <IonRouterOutlet id="main">
      <Route exact path="/" component={Home} />
      <Route exact path="/viewer" component={PageViewer} />
      <Route exact path="/surah-juz" component={SurahJuzSelection} />
      <Route exact path="/search" component={Search} />
      <Route exact path="/search/results" component={SearchResults} />
      <Route exact path="/azkar" component={Azkar} />
      <Route exact path="/azkar/:categoryId" component={Azkar} />
      <Route exact path="/azkar/:categoryId/ref/:zikrId" component={AzkarReference} />
      <Route exact path="/quiz-list" component={QuizList} />
      <Route exact path="/akmel-alayah-setup" component={AkmelAlAyahSetup} />
      <Route exact path="/akmel-alayah" component={AkmelAlAyah} />
      <Route exact path="/mutashabihat-setup" component={MutashabihatSetup} />
      <Route exact path="/mutashabihat-test" component={MutashabihatTest} />
      <Route exact path="/akmel-alnehayat-setup" component={AkmelAlNehayatSetup} />
      <Route exact path="/akmel-alnehayat" component={AkmelAlNehayat} />
      <Route exact path="/hifz" component={Hifz} />
      <Route exact path="/more" component={More} />
      <Route exact path="/feelings" component={Feelings} />
      <Route exact path="/feelings/:feelingId" component={Feelings} />
      <Route exact path="/prayer-times" component={PrayerTimes} />
      <Route exact path="/tracker" component={WorshipTracker} />
      <Route exact path="/account" component={Account} />
      <Route exact path="/bookmarks" component={Bookmarks} />
      <Route exact path="/saved-recitations" component={SavedRecitations} />
      <Route exact path="/settings" component={Settings} />
      <Route exact path="/mushaf-settings" component={MushafSettings} />
      <Route exact path="/widgets" component={Widgets} />
      <Route exact path="/playback" component={PlaybackSettings} />
      <Route exact path="/tafsir-settings" component={TafsirSettings} />
      <Redirect exact from="/home" to="/" />
    </IonRouterOutlet>
  );
};

const App: React.FC = () => {
  // Must run before the effect below that calls ensureSince(): the tracker's
  // launch-time write is one of the keys detectExistingUser() looks for.
  const [onboarding] = useState(() => initOnboarding(RELEASE_FEATURE_KEYS));
  const [preloadProgress, setPreloadProgress] = useState({
    done: 0,
    total: 604,
  });
  // Only true once a preload is genuinely under way, so the progress bar is
  // never left stranded at 0% on an offline launch where it never starts.
  const [preloading, setPreloading] = useState(false);

  useKeyboardFit();
  useContentSync();

  // Cloud sync can change the mushaf while Settings isn't open; the page
  // layout (JS and Android Auto) must follow it.
  useSyncRefresh(["settings"], reconcileMushafSelection);

  useEffect(() => {
    let cancelled = false;

    // Recorded at launch rather than on first opening the tracker, so the
    // calendar's floor is the first day the app ran with the tracker.
    ensureSince(toDayKey(new Date()));

    (async () => {
      // Seed Quran text corpus (works offline from bundled JSON)
      seedTextCorpus().catch(() => {});

      // Metadata is cache-first and falls back to static page starts, so it is
      // safe to start regardless of connectivity. (The page layout is already
      // set: index.tsx does it before the first render.)
      initMetadata().catch(() => {});
      forgetRetiredFonts().catch(() => {});

      // Android: load the on-device recite engine now, so the first recite session does not wait for it with the mic open.
      void warmReciteEngine();

      // Only the *preloads* need the network. navigator.onLine can't be trusted
      // when true (WiFi with no internet, captive portals and dead mobile data
      // all report online), so verify with a short probe before committing to
      // 604 pages of fetches. Offline, this costs ~2 s in the background and
      // never blocks the UI.
      const online = await isNetworkReachable();
      if (cancelled || !online) return;

      // Start page preload
      setPreloading(true);
      preloadAllPages((done, total) => {
        if (!cancelled) setPreloadProgress({ done, total });
      });
      // Start font preload in background (doesn't block UI)
      preloadAllPageFonts().catch(() => {});
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <ThemeProvider>
      <LanguageProvider>
        <VerseVisibilityProvider>
          <PlaybackProvider>
            <AuthProvider>
              <SyncProvider>
                <IonApp>
                  {preloading && preloadProgress.done < preloadProgress.total && (
                    <div className="global-preload-bar">
                      <div
                        className="global-preload-fill"
                        style={{
                          width: `${
                            (preloadProgress.done / preloadProgress.total) * 100
                          }%`,
                        }}
                      />
                    </div>
                  )}
                  <IonReactRouter>
                    <TourProvider initial={onboarding}>
                      <MainRouterOutlet />
                      <UpdateNote />
                    </TourProvider>
                    <SignInSheet />
                    <PhoneDataSheet />
                    <SyncConsentSheet />
                  </IonReactRouter>
                </IonApp>
              </SyncProvider>
            </AuthProvider>
          </PlaybackProvider>
        </VerseVisibilityProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
};

export default App;
