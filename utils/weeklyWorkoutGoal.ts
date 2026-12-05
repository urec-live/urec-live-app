export const DEFAULT_WEEKLY_TARGET = 2;
export const MILESTONE_WEEKS = 4;
export const WEEKLY_TARGETS = [1, 2, 3, 4, 5, 6, 7];

export type WeeklyTargets = Record<string, number>;

function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function weekKey(date: Date): string {
  const monday = new Date(date);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return dayKey(monday);
}

export function getWeeklyWorkoutGoal(
  completions: (string | number)[],
  targets: WeeklyTargets,
  now: Date,
  includeDays = false,
) {
  const currentWeek = weekKey(now);
  const targetWeeks = Object.keys(targets).sort().reverse();
  const targetFor = (week: string) =>
    targets[targetWeeks.find((start) => start <= week) ?? ""] ?? DEFAULT_WEEKLY_TARGET;
  const daysByWeek = new Map<string, Set<string>>();

  for (const completion of completions) {
    const date = new Date(completion);
    if (!Number.isFinite(date.getTime()) || date > now) continue;
    const week = weekKey(date);
    const days = daysByWeek.get(week) ?? new Set<string>();
    days.add(dayKey(date));
    daysByWeek.set(week, days);
  }

  const target = targetFor(currentWeek);
  const thisWeek = daysByWeek.get(currentWeek);
  const days = thisWeek?.size ?? 0;
  const completedDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now);
    date.setDate(now.getDate() - ((now.getDay() + 6) % 7) + index);
    return thisWeek?.has(dayKey(date)) ?? false;
  });
  const metWeeks = [...daysByWeek]
    .filter(([week, workoutDays]) => workoutDays.size >= targetFor(week))
    .map(([week]) => week)
    .sort();
  const thisWeekMet = days >= target;
  const milestoneWeeks = metWeeks.length - Number(thisWeekMet);
  const previousWeek = (week: string) => {
    const date = new Date(`${week}T12:00:00`);
    date.setDate(date.getDate() - 7);
    return dayKey(date);
  };

  let bestStreak = 0;
  let run = 0;
  let lastMetWeek: string | undefined;
  for (const week of metWeeks) {
    run = lastMetWeek === previousWeek(week) ? run + 1 : 1;
    bestStreak = Math.max(bestStreak, run);
    lastMetWeek = week;
  }
  // An unfinished current week leaves the previous streak active until Sunday ends.
  const currentStreak = lastMetWeek === (thisWeekMet ? currentWeek : previousWeek(currentWeek)) ? run : 0;

  return { target, days, milestoneWeeks, currentStreak, bestStreak, ...(includeDays && { completedDays }) };
}
