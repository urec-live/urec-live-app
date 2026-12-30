import { dateFromIso, dayName, dayOfWeekOf, isoDate, monthDay, weekDates } from "@/utils/weekdays";

it("counts Sunday as day 7 and Monday as day 1", () => {
  expect(dayOfWeekOf(new Date(2026, 11, 20))).toBe(7);
  expect(dayOfWeekOf(new Date(2026, 11, 14))).toBe(1);
  expect(dayName(2)).toBe("Tuesday");
});

it("lists the week Monday to Sunday, across a month end", () => {
  const dates = weekDates(new Date(2026, 11, 31, 18, 30));
  expect(dates.map(monthDay)).toEqual([
    "December 28", "December 29", "December 30", "December 31", "January 1", "January 2", "January 3",
  ]);
  expect(weekDates(new Date(2026, 11, 20)).map((date) => date.getDate())).toEqual([14, 15, 16, 17, 18, 19, 20]);
});

it("writes a day as YYYY-MM-DD on the phone's calendar, and reads it back as that day's midnight", () => {
  // Late in the evening is still the same day, whatever the time zone
  expect(isoDate(new Date(2026, 11, 20, 23, 59))).toBe("2026-12-20");
  expect(isoDate(new Date(2027, 0, 5, 0, 1))).toBe("2027-01-05");
  const date = dateFromIso("2026-12-16");
  expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()]).toEqual([2026, 11, 16, 0]);
  expect(isoDate(dateFromIso("2026-02-28"))).toBe("2026-02-28");
});
