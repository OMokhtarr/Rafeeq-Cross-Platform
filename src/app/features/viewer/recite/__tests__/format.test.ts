import { dayLabel } from "../format";

const NOW = new Date(2026, 11, 29, 15, 0);
const at = (...args: [number, number, number, number?]) => new Date(...args).toISOString();

it("names a day as people do", () => {
  const ar = (iso: string) => dayLabel(iso, "ar", NOW);
  const en = (iso: string) => dayLabel(iso, "en", NOW);
  expect([ar(at(2026, 11, 29, 1)), en(at(2026, 11, 29, 1))]).toEqual(["اليوم", "Today"]);
  // Late last night is yesterday, though fewer than 24 hours ago.
  expect([ar(at(2026, 11, 28, 23)), en(at(2026, 11, 28, 23))]).toEqual(["أمس", "Yesterday"]);
  expect([ar(at(2026, 11, 25, 9)), en(at(2026, 11, 25, 9))]).toEqual(["الجمعة", "Friday"]);
  expect([ar(at(2026, 11, 3, 9)), en(at(2026, 11, 3, 9))]).toEqual(["٣ ديسمبر", "3 December"]);
  expect(en(at(2025, 11, 3, 9))).toBe("3 December 2025");
});
