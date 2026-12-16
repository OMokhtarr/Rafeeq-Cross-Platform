/**
 * The app icon's long-press shortcuts are declared twice, in Android's
 * xml/shortcuts.xml and iOS's Info.plist. Same shortcuts, same order, same
 * links, same names in both languages.
 */
import fs from "fs";
import path from "path";

const read = (file: string) => fs.readFileSync(path.join(process.cwd(), file), "utf8");
const all = (text: string, re: RegExp) => Array.from(text.matchAll(re), (m) => m[1]);

const RES = "android/app/src/main/res";
const androidXml = read(`${RES}/xml/shortcuts.xml`);
const plist = read("ios/App/App/Info.plist");
const iosArabic = read("ios/App/App/ar.lproj/InfoPlist.strings");

const iosValues = (key: string) =>
  all(plist, new RegExp(`<key>${key}</key>\\s*<string>([^<]+)</string>`, "g"));
const iosTitles = iosValues("UIApplicationShortcutItemTitle");

const androidLabels = (values: string) => {
  const strings = read(`${RES}/${values}/strings.xml`);
  return all(androidXml, /shortcutLongLabel="@string\/([^"]+)"/g).map(
    (name) => strings.match(new RegExp(`name="${name}">([^<]+)<`))?.[1],
  );
};

it("opens the same links in the same order as Android", () => {
  const links = all(androidXml, /android:data="([^"]+)"/g);
  expect(links).toHaveLength(4);
  expect(all(plist, /<string>(rafeeq:\/\/[^<]+)<\/string>/g)).toEqual(links);
  expect(iosValues("UIApplicationShortcutItemType")).toEqual(
    all(androidXml, /shortcutId="([^"]+)"/g).map((id) => `com.rafeeq.quranquiz.${id}`),
  );
});

it("has Android's English and Arabic names", () => {
  expect(iosTitles).toEqual(androidLabels("values"));
  expect(
    iosTitles.map((title) => iosArabic.match(new RegExp(`"${title}" = "([^"]+)";`))?.[1]),
  ).toEqual(androidLabels("values-ar"));
});
