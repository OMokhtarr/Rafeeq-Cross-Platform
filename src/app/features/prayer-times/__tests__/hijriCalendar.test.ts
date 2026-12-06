import {
  hijriMonthOf,
  monthDays,
  monthOccasions,
  nextOccasion,
  occasionDays,
  shiftHijriMonth,
  toHijri,
} from "../hijriCalendar";

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);
const ymd = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];

describe("toHijri", () => {
  it("reads the Umm al-Qura date", () => {
    expect(toHijri(at(2026, 2, 18))).toEqual({ year: 1447, month: 9, day: 1 });
    expect(toHijri(at(2026, 12, 6))).toEqual({ year: 1448, month: 6, day: 26 });
  });
});

describe("hijriMonthOf", () => {
  it("finds the month's first day and its length from any day inside it", () => {
    const ramadan = hijriMonthOf(at(2026, 3, 1));
    expect(ramadan).toMatchObject({ year: 1447, month: 9, length: 30 });
    expect(ymd(ramadan.start)).toEqual([2026, 2, 18]);
  });

  it("lists every day of the month in order", () => {
    const days = monthDays(hijriMonthOf(at(2026, 3, 1)));
    expect(days).toHaveLength(30);
    expect(ymd(days[0])).toEqual([2026, 2, 18]);
    expect(ymd(days[29])).toEqual([2026, 3, 19]);
  });
});

describe("shiftHijriMonth", () => {
  it("steps across the year boundary both ways", () => {
    const dhulHijjah = hijriMonthOf(at(2026, 6, 1));
    expect(dhulHijjah).toMatchObject({ year: 1447, month: 12 });

    const muharram = shiftHijriMonth(dhulHijjah, 1);
    expect(muharram).toMatchObject({ year: 1448, month: 1 });
    expect(ymd(muharram.start)).toEqual([2026, 6, 16]);

    expect(shiftHijriMonth(muharram, -1)).toEqual(dhulHijjah);
  });
});

describe("monthOccasions", () => {
  it("places Dhul Hijjah's occasions, overlaps included, in day order", () => {
    const list = monthOccasions(hijriMonthOf(at(2026, 5, 20)));
    expect(list.map((o) => [o.key, o.fromDay, o.toDay])).toEqual([
      ["dhulHijjahTen", 1, 10],
      ["arafah", 9, 9],
      ["eidAdha", 10, 10],
      ["tashreeq", 11, 13],
      ["whiteDays", 14, 15],
    ]);
    const eid = list.find((o) => o.key === "eidAdha")!;
    expect(ymd(eid.start)).toEqual([2026, 5, 27]);
  });

  it("runs the last ten days to the end of a 29-day Ramadan", () => {
    const month = hijriMonthOf(at(2027, 2, 10));
    expect(month).toMatchObject({ month: 9, length: 29 });
    const lastTen = monthOccasions(month).find((o) => o.key === "lastTen")!;
    expect(lastTen.toDay).toBe(month.length);
    expect(ymd(lastTen.end)).toEqual(ymd(monthDays(month)[month.length - 1]));
  });

  it("gives Ramadan no White Days, since the whole month is fasted", () => {
    const keys = monthOccasions(hijriMonthOf(at(2026, 3, 1))).map((o) => o.key);
    expect(keys).toEqual(["ramadanStart", "lastTen"]);
  });

  it("gives an ordinary month only its White Days", () => {
    const keys = monthOccasions(hijriMonthOf(at(2026, 12, 6))).map((o) => o.key);
    expect(keys).toEqual(["whiteDays"]);
  });
});

describe("occasionDays", () => {
  it("marks each day an occasion covers", () => {
    const marked = occasionDays(hijriMonthOf(at(2026, 12, 6)));
    expect([...marked].sort((a, b) => a - b)).toEqual([13, 14, 15]);
  });
});

describe("nextOccasion", () => {
  it("skips the monthly White Days and finds the next real occasion", () => {
    const next = nextOccasion(at(2026, 12, 6))!;
    expect(next.key).toBe("ramadanStart");
    expect(ymd(next.start)).toEqual([2027, 2, 8]);
    expect(next.daysAway).toBe(64);
  });

  it("counts an occasion already under way as today", () => {
    const next = nextOccasion(at(2026, 5, 22))!;
    expect(next.key).toBe("dhulHijjahTen");
    expect(next.daysAway).toBe(0);
  });

  it("is today on the day itself", () => {
    const next = nextOccasion(at(2026, 3, 20))!;
    expect(next).toMatchObject({ key: "eidFitr", daysAway: 0 });
  });
});
