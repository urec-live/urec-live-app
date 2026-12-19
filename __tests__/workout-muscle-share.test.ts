import { workoutMuscleShare, workoutWindowStart } from "@/utils/workout-muscle-share";

const now = Date.parse("2026-12-19T12:00:00Z");
const cutoff = workoutWindowStart(now);
const log = (muscleGroup: string | null, start = now, complete = true) => ({
  muscleGroup,
  startedAt: new Date(start).toISOString(),
  endedAt: complete ? new Date(start + 1000).toISOString() : null,
});

it("includes the 30-day boundary and excludes older, future, and unfinished logs", () => {
  const result = workoutMuscleShare([
    log("Chest", cutoff),
    log("Back", cutoff - 1),
    log("Glutes", now + 1),
    log("Biceps", now, false),
  ], now);

  expect(result.mapped).toBe(1);
  expect(result.muscles.find(entry => entry.muscle === "Chest")?.share).toBe(1);
  expect(result.muscles.find(entry => entry.muscle === "Back")?.share).toBe(0);
});

it("normalizes specific muscle labels and counts broad or missing labels separately", () => {
  const result = workoutMuscleShare([
    log(" ABS "), log("Core"), log("quadriceps"), log("Full Body"), log("Cardio"), log(null),
  ], now);

  expect(result).toMatchObject({ mapped: 3, other: 3 });
  expect(result.muscles).toEqual(expect.arrayContaining([
    { muscle: "Core", count: 2, share: 2 / 3 },
    { muscle: "Quads", count: 1, share: 1 / 3 },
    { muscle: "Hamstrings", count: 0, share: 0 },
  ]));
});

it("leaves every region neutral when no logs have a specific muscle", () => {
  const result = workoutMuscleShare([log("Full Body")], now);
  expect(result.muscles.every(entry => entry.share === 0)).toBe(true);
});
