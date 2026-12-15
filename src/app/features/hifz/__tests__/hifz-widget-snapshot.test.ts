/**
 * What the Android Hifz streak widget is sent. The widget works "today" out
 * for itself (HifzWidgetState.evaluate), so the snapshot carries the run up
 * to the last active day, not the run ending today that the page shows.
 */
import { hifzWidgetSnapshot, recordStreakDay, type HifzPlan } from "../hifz.service";
import { daysAgoStr } from "../../../core/utils/local-date.util";

beforeEach(() => localStorage.clear());

function plan(sessions: HifzPlan["sessions"]): HifzPlan {
  return {
    memorized: [],
    goal: { quantity: 1, unit: "pages" },
    sessions,
    createdAt: "2026-12-01T00:00:00.000Z",
  };
}

describe("hifzWidgetSnapshot", () => {
  it("is empty with no plan and no history", () => {
    expect(hifzWidgetSnapshot(null)).toEqual({
      streak: 0,
      lastActive: null,
      freezes: 2,
      hasPlan: false,
      next: null,
    });
  });

  it("counts the run ending at the last active day, even when that was days ago", () => {
    recordStreakDay(daysAgoStr(6));
    recordStreakDay(daysAgoStr(5));
    recordStreakDay(daysAgoStr(4));
    const s = hifzWidgetSnapshot(null);
    expect(s.lastActive).toBe(daysAgoStr(4));
    expect(s.streak).toBe(3);
  });

  it("counts today when today is done", () => {
    recordStreakDay(daysAgoStr(1));
    recordStreakDay(daysAgoStr(0));
    const s = hifzWidgetSnapshot(null);
    expect(s.lastActive).toBe(daysAgoStr(0));
    expect(s.streak).toBe(2);
  });

  it("includes days bridged by a freeze, as the page's streak does", () => {
    recordStreakDay(daysAgoStr(3));
    localStorage.setItem("rafiq_hifz_streak_freeze_v1", JSON.stringify([daysAgoStr(2)]));
    recordStreakDay(daysAgoStr(1));
    expect(hifzWidgetSnapshot(null).streak).toBe(3);
  });

  it("names the next unfinished session's pages", () => {
    const s = hifzWidgetSnapshot(
      plan([
        { id: "a", label: "", fromPage: 1, toPage: 3, done: true, doneDate: daysAgoStr(1) },
        { id: "b", label: "", fromPage: 4, toPage: 6, done: false },
      ]),
    );
    expect(s.hasPlan).toBe(true);
    expect(s.next).toEqual({ from: 4, to: 6 });
    // A session done in the plan counts toward the streak too.
    expect(s.lastActive).toBe(daysAgoStr(1));
    expect(s.streak).toBe(1);
  });
});
