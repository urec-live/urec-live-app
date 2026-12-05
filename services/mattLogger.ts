import type { LoggingMode } from "./exerciseAPI";
import { reportedNumber, reportedTargetNumber, type MattSession } from "./mattWorkout";
import type { SessionSetDetail, SetDetail } from "./sessionAPI";

export interface LoggerRow extends SetDetail {
  key: number;
  loggedAt?: number;
  previous?: SessionSetDetail;
}

export interface LoggerExercise {
  key: string;
  exerciseId?: number;
  name: string;
  muscle: string;
  equipment?: string;
  instructions?: string | null;
  notes?: string;
  mode: LoggingMode;
  rows: LoggerRow[];
  hasPreviousSets: boolean;
}

export const loggerFields = {
  WEIGHT_REPS: [
    { key: "weightLbs", label: "Weight (lb)", max: 5000, decimal: true },
    { key: "reps", label: "Reps", min: 1, max: 1000, decimal: false },
  ],
  REPS: [{ key: "reps", label: "Reps", min: 1, max: 1000, decimal: false }],
  DURATION: [{ key: "durationSeconds", label: "Time (sec)", min: 1, max: 86400, decimal: false }],
  DISTANCE_DURATION: [
    { key: "distanceMeters", label: "Distance (m)", max: 1000000, decimal: true },
    { key: "durationSeconds", label: "Time (sec)", min: 1, max: 86400, decimal: false },
  ],
} as const;

export function rowValues(block: LoggerExercise, row: LoggerRow): SetDetail {
  return Object.fromEntries(loggerFields[block.mode].flatMap(({ key }) => {
    const value = row[key] ?? row.previous?.[key];
    return value == null ? [] : [[key, value]];
  })) as SetDetail;
}

export function logRow(block: LoggerExercise, row: LoggerRow, reported: SetDetail = {}): Partial<LoggerRow> {
  const values = { ...rowValues(block, row), ...reported };
  for (const field of loggerFields[block.mode]) {
    const value = values[field.key];
    if (value == null && "min" in field) {
      throw new Error(`Enter ${field.label.toLowerCase()} before logging this set.`);
    }
    if (value != null && (!Number.isFinite(value) || value > field.max ||
      value < ("min" in field ? field.min : 0) || (!field.decimal && !Number.isInteger(value)))) {
      throw new Error(`Enter a valid value for ${field.label.toLowerCase()}.`);
    }
  }
  return { ...values, loggedAt: Date.now() };
}

export interface LoggerCoach {
  revision: number;
  current?: string;
  skipped: string[];
  deferred: string[];
  announcement?: string;
}

export function coachQueue(blocks: LoggerExercise[], coach: LoggerCoach) {
  return blocks.filter((block) => block.exerciseId != null && !coach.skipped.includes(block.key) &&
    block.rows.some((row) => row.loggedAt == null))
    .sort((a, b) => Number(b.key === coach.current) - Number(a.key === coach.current) ||
      Number(coach.deferred.includes(a.key)) - Number(coach.deferred.includes(b.key)));
}

export function describeTargets(block: LoggerExercise) {
  const targets = block.rows.map((row) => {
    const { reps, weightLbs, durationSeconds, distanceMeters } = rowValues(block, row);
    return [
      reps != null && `${reps} reps`,
      weightLbs != null && `${weightLbs} pounds`,
      durationSeconds != null && `${durationSeconds} seconds`,
      distanceMeters != null && `${distanceMeters} meters`,
    ].filter(Boolean).join(" at ") || "no target entered";
  });
  const description = targets.every((target) => target === targets[0]) ? targets[0]
    : targets.map((target, index) => `set ${index + 1}, ${target}`).join(". ");
  return `${block.name}: ${targets.length} ${targets.length === 1 ? "set" : "sets"}${description ? `, ${description}` : ""}`;
}

export function loggerVoiceState(blocks: LoggerExercise[], coach: LoggerCoach, id: string, startedAt: number) {
  const queue = coachQueue(blocks, coach);
  const project = (block: LoggerExercise) => {
    const next = block.rows.findIndex((row) => row.loggedAt == null);
    return {
      instance: block.key,
      id: block.exerciseId!,
      name: block.name,
      muscle: block.muscle,
      equipment: block.equipment,
      instructions: block.instructions,
      timed: block.mode === "DURATION" || block.mode === "DISTANCE_DURATION",
      sets: block.rows.slice(0, next < 0 ? undefined : next).filter((row) => row.loggedAt != null),
      setTargets: block.rows.map((row) => rowValues(block, row)),
    };
  };
  const session: MattSession = {
    id, queue: queue.map(project), revision: coach.revision, setStartedAt: startedAt,
    completed: blocks.filter((block) => block.exerciseId != null && block.rows.length &&
      block.rows.every((row) => row.loggedAt != null)).map(project),
    pending: [], restUntil: null, ended: !queue.length,
  };
  const current = queue[0];
  const index = current?.rows.findIndex((row) => row.loggedAt == null) ?? -1;
  const target = current && rowValues(current, current.rows[index]);
  const instruction = current
    ? `Next is ${current.name}, set ${index + 1} of ${current.rows.length}${target?.reps != null ? `, ${target.reps} reps` : ""}${target?.weightLbs != null ? ` at ${target.weightLbs} pounds` : ""}${target?.durationSeconds != null ? `, ${target.durationSeconds} seconds` : ""}${target?.distanceMeters != null ? ` for ${target.distanceMeters} meters` : ""}.`
    : "All planned exercises are complete or skipped. You can add another set or finish the workout.";
  const opening = current
    ? `Let's check your sets. ${describeTargets(current)}. Does that look right?`
    : instruction;
  return {
    session, current, opening,
    line: coach.announcement ? `${coach.announcement} ${instruction}` : opening,
  };
}

function normalize(line: string) {
  return line.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function findMention(text: string, blocks: LoggerExercise[]) {
  const line = ` ${normalize(text)} `;
  for (const field of ["name", "equipment"] as const) {
    const matches = blocks.flatMap((block) => {
      const label = normalize(block[field] ?? "");
      return label && (line.includes(` ${label} `) || line.includes(` ${label}s `))
        ? [{ block, length: label.length }] : [];
    }).sort((a, b) => b.length - a.length);
    if (matches.length) return matches[0].length !== matches[1]?.length ? matches[0].block : undefined;
  }
  return undefined;
}

export function spokenLoggerChange(text: string, queue: LoggerExercise[]) {
  const move = text.match(/\b(?:going with|going to (?:use|do)|switch(?:ing)? to|instead (?:i(?:'m| am) )?(?:will |do )?|(?:i (?:got|have|found)|let['’]s (?:do|start with)))\s+(.+)/i);
  if (move) {
    const exercise = findMention(move[1], queue);
    if (exercise) {
      const occupied = /\b(?:taken|occupied|busy|in use)\b/i.test(text.slice(0, move.index));
      const unavailable = occupied ? (findMention(text.slice(0, move.index), queue) ?? queue[0]) : undefined;
      return { type: "claim" as const, key: exercise.key, defer: unavailable?.key };
    }
    if (/\b(?:taken|occupied|busy|in use)\b/i.test(text.slice(0, move.index)))
      throw new Error("Say the name of an exercise or equipment from this workout.");
    return undefined;
  }

  if (!/\b(?:change|set|make|update|increase|decrease|add|remove|drop|do|use|switch|actually|instead)\b/i.test(text) ||
    /\b(?:done|finished|completed|logged|did)\b/i.test(text)) return undefined;
  const count = reportedTargetNumber(text, "sets");
  const delta = text.match(/\b(add|remove|drop)\s+(?:(?:a|an|another|one more)\s+sets?\b|.+?\bsets?\b)/i);
  const adjustment = delta ? (delta[1].toLowerCase() === "add" ? 1 : -1) * (reportedNumber(delta[0], "sets") ?? 1) : undefined;
  const reps = reportedTargetNumber(text, "reps");
  const weight = /\b(?:increase|decrease|reduce|raise|lower).+\bby\b/i.test(text)
    ? undefined : reportedTargetNumber(text, "weight");
  const index = text.match(/\bset\s+(\d+)\b/i)?.[1];
  const all = /\b(?:all|every|each)\s+(?:remaining\s+)?sets?\b/i.test(text) ||
    (count != null && /\bsets? of\b/i.test(text));
  const block = findMention(text, queue) ?? queue[0];
  if (block && (reps != null || weight != null || count != null || adjustment != null)) {
    return { type: "targets" as const, key: block.key, count, adjustment, reps, weight, index: index ? Number(index) - 1 : undefined, all };
  }
  return undefined;
}
