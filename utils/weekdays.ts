// Weekdays the way plans store them: 1 = Monday … 7 = Sunday (the backend's ISO numbering)
export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July",
  "August", "September", "October", "November", "December"];

export function dayName(dayOfWeek: number) {
  return DAY_NAMES[dayOfWeek - 1] ?? "";
}

// JavaScript's getDay() counts Sunday as 0 and Monday as 1; plans count Sunday as 7
export function dayOfWeekOf(date: Date) {
  return date.getDay() || 7;
}

// The seven dates of the week `now` is in, Monday first. Building each date from year, month and day
// (instead of adding 24 hours) keeps it right across month ends and daylight saving changes.
export function weekDates(now: Date): Date[] {
  const mondayDate = now.getDate() - (dayOfWeekOf(now) - 1);
  return Array.from({ length: 7 }, (_, index) => new Date(now.getFullYear(), now.getMonth(), mondayDate + index));
}

// "December 15", for screen readers
export function monthDay(date: Date) {
  return `${MONTH_NAMES[date.getMonth()]} ${date.getDate()}`;
}

// "2026-12-16": a date on the phone's calendar, the way day sessions and the backend store it.
// Built from the local year, month and day, not toISOString(), which would use UTC and can be a day off.
export function isoDate(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

// The other way round: "2026-12-16" → midnight at the start of that day on the phone's calendar
export function dateFromIso(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day);
}
