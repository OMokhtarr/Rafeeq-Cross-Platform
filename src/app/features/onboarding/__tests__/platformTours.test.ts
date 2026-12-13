/**
 * What each platform is shown. The catalog filters itself for the platform it
 * loads on, so each case loads a fresh copy with Capacitor reporting that one.
 */
type Catalog = typeof import("../tourCatalog");

function catalogOn(platform: string): Catalog {
  let catalog: Catalog | undefined;
  jest.isolateModules(() => {
    jest.doMock("@capacitor/core", () => ({ Capacitor: { getPlatform: () => platform } }));
    catalog = require("../tourCatalog");
  });
  return catalog as Catalog;
}

const stepKeys = (c: Catalog, id: keyof Catalog["TOURS"]) => c.TOURS[id].map((s) => s.key);
const featureKeys = (c: Catalog) => c.RELEASES.flatMap((r) => r.features.map((f) => f.key));

describe("on iOS", () => {
  const ios = catalogOn("ios");

  it("asks for the compass first and leaves the widget out of the prayer options", () => {
    expect(stepKeys(ios, "prayerTimes")).toEqual(["next", "compass", "qibla", "options"]);
  });

  it("says reminders need the app opened weekly", () => {
    expect(stepKeys(ios, "settings")).toEqual(["look", "sync", "remindersIos", "tours"]);
  });

  it("welcomes without the Android widget", () => {
    const ids = ios.WELCOME_SLIDES.map((s) => s.id);
    expect(ids).toContain("prayerNoWidget");
    expect(ids).not.toContain("prayer");
  });

  it("announces fasting reminders but not prayer alarms", () => {
    expect(featureKeys(ios)).toContain("fastingReminders");
    expect(featureKeys(ios)).not.toContain("prayerAlarms");
  });
});

describe("on Android", () => {
  const android = catalogOn("android");

  it("keeps the widget settings and no compass step", () => {
    expect(stepKeys(android, "prayerTimes")).toEqual(["next", "qibla", "menu"]);
  });

  it("keeps the plain reminders step", () => {
    expect(stepKeys(android, "settings")).toEqual(["look", "sync", "reminders", "tours"]);
  });

  it("welcomes with the widget", () => {
    const ids = android.WELCOME_SLIDES.map((s) => s.id);
    expect(ids).toContain("prayer");
    expect(ids).not.toContain("prayerNoWidget");
  });

  it("announces prayer alarms and fasting reminders", () => {
    expect(featureKeys(android)).toEqual(expect.arrayContaining(["prayerAlarms", "fastingReminders"]));
  });
});
