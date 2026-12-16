// On iOS the same plugin methods are answered by AlarmMethods.swift; what
// differs is asking for permission and sharing the notifications iOS keeps.
jest.mock("@capacitor/core", () => {
  const plugin = {
    getAlarms: jest.fn(),
    saveAlarm: jest.fn(),
    deleteAlarm: jest.fn(),
    requestAlarmPermission: jest.fn(),
    requestNotificationPermission: jest.fn(),
    requestExactAlarm: jest.fn(),
  };
  return {
    registerPlugin: () => plugin,
    Capacitor: { isNativePlatform: () => true, getPlatform: () => "ios" },
  };
});
jest.mock("@capacitor/geolocation", () => ({ Geolocation: {} }));
jest.mock("../ios-reminders", () => ({ refreshRemindersInBackground: jest.fn() }));

import { registerPlugin } from "@capacitor/core";
import * as alarms from "../prayer-alarms.service";
import { refreshRemindersInBackground } from "../ios-reminders";

const plugin = registerPlugin("RafeeqPrayer") as unknown as Record<string, jest.Mock>;
const suhoor = { ...alarms.newAlarm("fajr"), offsetMinutes: -90 };

test("alarms are supported", () => {
  expect(alarms.alarmsSupported()).toBe(true);
});

test("settings iOS does not have take their defaults", async () => {
  plugin.getAlarms.mockResolvedValue({ alarms: [], settings: { snoozeMinutes: 5 } });
  expect((await alarms.loadAlarms()).settings).toMatchObject({ snoozeMinutes: 5, vibrate: true });
});

test("permission is asked for once, for alarms", async () => {
  plugin.requestAlarmPermission.mockResolvedValue({ granted: true });
  expect(await alarms.prepareAlarmPermissions()).toBe(true);
  expect(plugin.requestNotificationPermission).not.toHaveBeenCalled();
  expect(plugin.requestExactAlarm).not.toHaveBeenCalled();
});

test("saving and deleting an alarm fit the reminders around it", async () => {
  plugin.saveAlarm.mockResolvedValue({ alarm: { ...suhoor, nextAt: null } });
  await alarms.saveAlarm(suhoor);
  expect(refreshRemindersInBackground).toHaveBeenCalledTimes(1);
  plugin.deleteAlarm.mockResolvedValue(undefined);
  await alarms.deleteAlarm(suhoor.id);
  expect(refreshRemindersInBackground).toHaveBeenCalledTimes(2);
});
