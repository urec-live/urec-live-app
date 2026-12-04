import type { CoachingTargets } from "./planAPI";
import type { SetDetail, CreateSessionRequest } from "./sessionAPI";

export interface MattExercise extends CoachingTargets {
  instance: string;
  id: number;
  name: string;
  muscle: string;
  instructions?: string | null;
  equipment?: string;
  timed: boolean;
  sets: SetDetail[];
  startedAt?: number;
}
export interface MattSession {
  id: string;
  queue: MattExercise[];
  completed: MattExercise[];
  setStartedAt: number;
  restUntil: number | null;
  pending: CreateSessionRequest[];
  ended: boolean;
  revision: number;
}

function currentSetTarget(exercise: MattExercise) {
  return exercise.setTargets?.[exercise.sets.length] ?? {
    reps: exercise.plannedReps,
    weightLbs: exercise.weightLbs,
  };
}

export function snapshot(s: MattSession) {
  const e = s.queue[0];
  const target = e && currentSetTarget(e);
  return {
    session_id: s.id,
    version: s.revision,
    preferences: {
      trainer: { name: "Matt", language: "en" },
      coaching: "standard",
    },
    phase: s.ended ? "completed" : s.restUntil ? "resting" : "exercising",
    current: e
      ? {
          id: String(e.id),
          instance_id: e.instance,
          name: e.name,
          equipment: e.equipment,
          set_targets: e.setTargets,
          planned_reps: target?.reps,
          weight_lb: target?.weightLbs,
          planned_sets: e.setTargets?.length ?? e.plannedSets,
          timed: e.timed,
        }
      : null,
    set_index: e ? e.sets.length + 1 : null,
    rest_deadline: s.restUntil ? new Date(s.restUntil).toISOString() : null,
    remaining: s.queue.map((x) => x.name),
    remaining_exercises: s.queue.map(({ instance, name, equipment }) => ({ instance_id: instance, name, equipment })),
    completed: s.completed.map((x) => x.name),
  };
}

export function cue(s: MattSession): string {
  const e = s.queue[0];
  if (s.ended || !e) return "Workout finished. Nice work showing up today!";
  if (s.restUntil)
    return `Rest for ${Math.max(0, Math.ceil((s.restUntil - Date.now()) / 1000))} seconds. Next up: ${e.name}.`;
  if (e.timed) return `Time for ${e.name}. Tell me when you finish.`;
  const target = currentSetTarget(e);
  const setNumber = e.sets.length + 1;
  const total = e.setTargets?.length ?? e.plannedSets ?? setNumber;
  const reps = target.reps != null ? `Aim for ${target.reps} reps` : "Confirm your rep target";
  const weight = target.weightLbs != null ? ` at ${target.weightLbs} pounds` : "";
  return `${e.name}, set ${setNumber} of ${total}. ${reps}${weight}. Ready?`;
}

export type MattAction =
  | "set_completed"
  | "equipment_taken"
  | "equipment_claimed"
  | "skip_exercise"
  | "weight_updated"
  | "end_session"
  | "rest_finished";

export function transition(
  before: MattSession,
  action: MattAction,
  now: number,
  username: string,
  values: { reps?: number; weight?: number } = {},
): MattSession {
  const e = before.queue[0];
  if (before.ended || !e) throw new Error("This workout is finished.");
  const s = {
    ...before,
    queue: before.queue.map((item) => ({ ...item, sets: [...item.sets] })),
    completed: [...before.completed],
    pending: [...before.pending],
    revision: before.revision + 1,
  };
  const current = s.queue[0];
  current.startedAt ??= before.setStartedAt;
  function finish(item: MattExercise) {
    if (!item.sets.length) return;
    const start = item.startedAt ?? before.setStartedAt;
    s.completed.push(item);
    s.pending.push({
      ownerUsername: username,
      clientSessionId: s.id + "-" + item.instance,
      exerciseId: item.id,
      exerciseName: item.name,
      muscleGroup: item.muscle,
      startTime: start,
      endTime: now,
      durationSeconds: Math.max(0, Math.floor((now - start) / 1000)),
      setDetails: item.sets,
    });
  }
  if (action === "end_session") {
    for (const item of s.queue) finish(item);
    s.queue = [];
  } else if (action === "equipment_claimed") {
    return s;
  } else if (action === "rest_finished") {
    if (!s.restUntil) throw new Error("There is no active rest.");
    s.setStartedAt = now;
  } else {
    if (s.restUntil) throw new Error("Finish your rest first.");
    if (action === "weight_updated") {
      if (
        values.weight == null ||
        !Number.isFinite(values.weight) ||
        values.weight < 0 ||
        values.weight > 5000 ||
        current.timed
      )
        throw new Error("Please give a valid load in pounds.");
      const weightLbs = values.weight;
      if (current.setTargets) {
        current.setTargets = current.setTargets.map((target, index) =>
          index === current.sets.length ? { ...target, weightLbs } : target,
        );
      } else {
        current.weightLbs = weightLbs;
      }
      return s;
    }
    if (action === "equipment_taken") {
      if (s.queue.length < 2)
        throw new Error(
          "This is your only remaining exercise. Wait, skip it or finish.",
        );
      s.queue.push(s.queue.shift()!);
    } else if (action === "skip_exercise") {
      finish(s.queue.shift()!);
    } else {
      const elapsed = Math.max(0, Math.floor((now - s.setStartedAt) / 1000));
      if (
        current.timed &&
        elapsed < 60 &&
        current.muscle.toLowerCase() === "cardio"
      )
        throw new Error("Log at least one minute of cardio.");
      const target = currentSetTarget(current);
      const reps = values.reps ?? target.reps;
      if (
        !current.timed &&
        (!reps || !Number.isInteger(reps) || reps < 1 || reps > 1000)
      )
        throw new Error("Enter the reps you completed.");
      const weight = values.weight ?? target.weightLbs;
      if (
        weight != null &&
        (!Number.isFinite(weight) || weight < 0 || weight > 5000)
      )
        throw new Error("Enter a valid load.");
      current.sets.push(
        current.timed
          ? { durationSeconds: elapsed }
          : { reps: reps!, weightLbs: weight ?? undefined },
      );
      if (current.sets.length >= (!current.timed ? current.setTargets?.length ?? current.plannedSets ?? 1 : 1))
        finish(s.queue.shift()!);
      if (s.queue.length && current.restSeconds) {
        s.restUntil = now + current.restSeconds * 1000;
        return s;
      }
    }
    s.setStartedAt = now;
  }
  s.restUntil = null;
  s.ended = !s.queue.length;
  if (s.queue[0]) s.queue[0].startedAt ??= now;
  return s;
}

const spokenUnits =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const spokenTens = [
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];

const reportedUnits = { reps: "reps?|repetitions?", weight: "pounds?|lbs?", sets: "sets?" };
type ReportedUnit = keyof typeof reportedUnits;
const numberWords = [...spokenUnits, ...spokenTens, "hundred", "and"].join("|");
const numberPattern = `(?:\\d+(?:\\.\\d+)?|(?:${numberWords})(?:[ -](?:${numberWords}))*)`;

// Completion reports describe what was done, as in "set two, eight reps".
export function reportedNumber(line: string, unit: ReportedUnit): number | undefined {
  const pattern = new RegExp(`\\b(${numberPattern})\\s+(?:${reportedUnits[unit]})\\b`, "i");
  return parseReportedNumber(line.toLowerCase().match(pattern)?.[1]);
}

export function reportedTargetNumber(line: string, unit: ReportedUnit): number | undefined {
  const label = unit === "weight" ? `${reportedUnits.weight}|weight|load` : reportedUnits[unit];
  const pattern = new RegExp(
    `\\b(?:${label})\\s+(?:from\\s+${numberPattern}\\s+)?to\\s+(${numberPattern})\\b`,
    "i",
  );
  return parseReportedNumber(line.toLowerCase().match(pattern)?.[1]) ?? reportedNumber(line, unit);
}

function parseReportedNumber(raw?: string): number | undefined {
  if (!raw) return undefined;
  if (/^\d/.test(raw)) return Number(raw);
  let total = 0;
  for (const word of raw.split(/[ -]/)) {
    if (word === "hundred") total *= 100;
    else if (spokenUnits.includes(word)) total += spokenUnits.indexOf(word);
    else if (spokenTens.includes(word))
      total += (spokenTens.indexOf(word) + 2) * 10;
  }
  return total;
}
