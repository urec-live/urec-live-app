import type { DayPlanResponse, SplitList, SplitSwitch, WorkoutPlanResponse } from "@/services/planAPI";
import { dateFromIso } from "@/utils/weekdays";

/**
 * The day names a member gave a split, Monday first: "Push · Pull · Legs". Days without one are
 * left out, so a split with no named days shows nothing (Mario's pick for the Workout Splits page).
 */
export function splitDayLabels(plan: Pick<WorkoutPlanResponse, "days">): string {
  return [...plan.days]
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
    .map((day) => day.label?.trim() ?? "")
    .filter(Boolean)
    .join(" · ");
}

/**
 * Which split was current at `time` (milliseconds), from the switches since the start of the week
 * (oldest first): the one the last switch before then went to, or, with none before then, the one
 * the first switch came from. "current" when nothing has changed since then. null means no split.
 */
export function splitIdAt(switches: SplitSwitch[], time: number): number | null | "current" {
  let last: SplitSwitch | undefined;
  for (const change of switches) {
    if (Date.parse(change.at) < time) last = change;
  }
  if (last) return last.toPlanId;
  return switches.length ? switches[0].fromPlanId : "current";
}

/** What a day of the week follows: the current split, an earlier one, or one that's gone */
export type DaySplit =
  | { kind: "current" }
  | { kind: "earlier"; plan: WorkoutPlanResponse }
  | { kind: "deleted" };

/**
 * A switch changes today and the days after, and earlier days keep the split they had (Mario's pick),
 * so a day before today follows the split that was current when it ended. A switch made during that
 * day counts, since the day showed the new split from then on. A day that had no split follows the
 * current one, since there's nothing to keep: that way a new account sees its whole first week
 * (Mario's pick too). `date` and `today` are "2026-12-16" dates on the phone's calendar. Without the
 * list (still loading, or an older backend), every day follows the current split, as before.
 */
export function splitOnDay(date: string, today: string, currentId: number | null, list: SplitList | undefined): DaySplit {
  if (date >= today || !list) return { kind: "current" };
  const start = dateFromIso(date);
  // Midnight after that day, built from the calendar so daylight saving changes don't shift it
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1).getTime();
  const id = splitIdAt(list.switches, end);
  // id == null: no split then (before a new account's first one, or after deleting the current one)
  if (id === "current" || id == null || id === currentId) return { kind: "current" };
  const plan = list.splits.find((split) => split.id === id);
  return plan ? { kind: "earlier", plan } : { kind: "deleted" };
}

/**
 * Whether a day of the week is a day off in this split: the split has exercises on other days, but
 * none on this one (Push Pull Legs has Sunday off). A split with no exercises at all has no rest days.
 */
export function isRestDay(plan: Pick<WorkoutPlanResponse, "days"> | null, dayOfWeek: number): boolean {
  if (!plan) return false;
  const training = plan.days.filter((day) => day.items.length > 0);
  return training.length > 0 && !training.some((day) => day.dayOfWeek === dayOfWeek);
}

/** The split's next day with exercises after `dayOfWeek`, going round into next week; null when it has none */
export function nextWorkoutDay(plan: Pick<WorkoutPlanResponse, "days"> | null, dayOfWeek: number): DayPlanResponse | null {
  if (!plan) return null;
  for (let step = 1; step <= 7; step++) {
    const next = ((dayOfWeek - 1 + step) % 7) + 1;
    const day = plan.days.find((entry) => entry.dayOfWeek === next && entry.items.length > 0);
    if (day) return day;
  }
  return null;
}
