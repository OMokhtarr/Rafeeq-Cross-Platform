import { useEffect, useState } from "react";
import { App } from "@capacitor/app";

export interface AppInfo {
  /** Android versionName / iOS CFBundleShortVersionString, e.g. "1.1.0". */
  version: string;
  /** Android versionCode / iOS CFBundleVersion, e.g. "29". May be empty. */
  build: string;
}

/**
 * The installed app's version and build number, read live from the native
 * app, so nothing here needs bumping with a release. Null where there is no
 * installed app to ask (the web build) or until the answer arrives.
 */
export function useAppInfo(): AppInfo | null {
  const [info, setInfo] = useState<AppInfo | null>(null);
  useEffect(() => {
    let live = true;
    App.getInfo()
      .then((i) => {
        if (live && i.version) setInfo({ version: i.version, build: i.build ?? "" });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return info;
}

/** "1.1.0 (29)": the version, then the build number when it adds anything. */
export function versionLabel({ version, build }: AppInfo): string {
  return build && build !== version ? `${version} (${build})` : version;
}
