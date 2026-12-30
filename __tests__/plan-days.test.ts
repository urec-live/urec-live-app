import type { Exercise, LoggingMode } from "@/services/exerciseAPI";
import type { LoggerExercise } from "@/services/mattLogger";
import type { WorkoutPlanResponse } from "@/services/planAPI";
import { planWithExercisesOnDay, planWithWorkoutDay, syncChangesPlan, workoutShape } from "@/services/planDays";

const squat = { id: 5, name: "Back Squat", muscleGroup: "Quads" } as Exercise;
const plank = { id: 6, name: "Plank", muscleGroup: "Core" } as Exercise;

it("starts My Plan when there is no plan yet", () => {
  expect(planWithExercisesOnDay(null, 3, [squat])).toEqual({
    name: "My Plan",
    days: [{ dayOfWeek: 3, items: [{ exerciseId: 5, muscleGroup: "Quads", targetCount: 1, sortOrder: 0 }] }],
  });
});

it("keeps the other days and adds to the end of the day without repeating an exercise", () => {
  const plan = {
    id: 1, name: " Legs ", active: true, visibility: "PRIVATE", createdAt: "", updatedAt: "",
    days: [
      { id: 4, dayOfWeek: 4, label: "Push", restSeconds: 90, items: [
        { id: 41, exerciseId: 8, muscleGroup: "Chest", targetCount: 1, sortOrder: 0, plannedSets: 3, plannedReps: 10 },
      ] },
      { id: 3, dayOfWeek: 3, label: null, items: [
        { id: 31, exerciseId: 5, muscleGroup: "Quads", targetCount: 1, sortOrder: 0 },
      ] },
    ],
  } as WorkoutPlanResponse;
  expect(planWithExercisesOnDay(plan, 3, [squat, plank])).toEqual({
    name: "Legs",
    days: [
      { dayOfWeek: 4, label: "Push", restSeconds: 90, items: [
        { exerciseId: 8, muscleGroup: "Chest", targetCount: 1, sortOrder: 0, plannedSets: 3, plannedReps: 10 },
      ] },
      { dayOfWeek: 3, items: [
        { exerciseId: 5, muscleGroup: "Quads", targetCount: 1, sortOrder: 0 },
        { exerciseId: 6, muscleGroup: "Core", targetCount: 1, sortOrder: 1 },
      ] },
    ],
  });
});

// An exercise in a day's workout, with `sets` rows
const inWorkout = (exerciseId: number | undefined, name: string, sets: number, mode: LoggingMode = "WEIGHT_REPS", muscle = "Back"):
  LoggerExercise => ({
  key: `k-${name}`, exerciseId, name, muscle, mode, hasPreviousSets: false,
  rows: Array.from({ length: sets }, (_, key) => ({ key })),
});

const pplPlan = {
  id: 1, name: "PPL", active: true, visibility: "PRIVATE", createdAt: "", updatedAt: "",
  days: [
    { id: 1, dayOfWeek: 1, label: "Push", items: [
      { id: 11, exerciseId: 8, muscleGroup: "Chest", targetCount: 1, sortOrder: 0, plannedSets: 3 },
    ] },
    { id: 2, dayOfWeek: 2, label: "Pull", restSeconds: 90, items: [
      { id: 21, exerciseId: 10, muscleGroup: "Back", targetCount: 1, sortOrder: 0, plannedSets: 2, plannedReps: 8, weightLbs: 50 },
      { id: 22, exerciseId: 11, muscleGroup: "Back", targetCount: 1, sortOrder: 1,
        setTargets: [{ reps: 10, weightLbs: 40 }, { reps: 6, weightLbs: 60 }] },
      { id: 23, exerciseId: 12, muscleGroup: "Biceps", targetCount: 1, sortOrder: 2, plannedSets: 3 },
      { id: 24, exerciseId: null, muscleGroup: "Core", targetCount: 2, sortOrder: 3 },
      { id: 25, exerciseId: 40, muscleGroup: "Cardio", targetCount: 1, sortOrder: 4, plannedSets: 1 },
    ] },
  ],
} as WorkoutPlanResponse;

it("makes one weekday match a day's workout: its exercises, their order and set counts", () => {
  // Pulldown moved first with a third set, Row down to one set, Curl removed, the Core goal and the bike
  // kept (the bike's extra row doesn't count: a timed exercise is one row), and Push-up added
  const workout = [
    inWorkout(11, "Pulldown", 3), inWorkout(10, "Row", 1), inWorkout(undefined, "Core", 1, "WEIGHT_REPS", "Core"),
    inWorkout(40, "Bike", 2, "DURATION", "Cardio"), inWorkout(30, "Push-up", 2, "REPS", "Chest"),
  ];
  expect(planWithWorkoutDay(pplPlan, 2, workout)).toEqual({
    name: "PPL",
    days: [
      // Untouched
      { dayOfWeek: 1, label: "Push", items: [{ exerciseId: 8, muscleGroup: "Chest", targetCount: 1, sortOrder: 0, plannedSets: 3 }] },
      // Targets stay; a third set repeats the last one, and Push-up has no targets
      { dayOfWeek: 2, label: "Pull", restSeconds: 90, items: [
        { exerciseId: 11, muscleGroup: "Back", targetCount: 1, sortOrder: 0, plannedSets: 3,
          setTargets: [{ reps: 10, weightLbs: 40 }, { reps: 6, weightLbs: 60 }, { reps: 6, weightLbs: 60 }] },
        { exerciseId: 10, muscleGroup: "Back", targetCount: 1, sortOrder: 1, plannedSets: 1, plannedReps: 8, weightLbs: 50 },
        { exerciseId: null, muscleGroup: "Core", targetCount: 2, sortOrder: 2 },
        { exerciseId: 40, muscleGroup: "Cardio", targetCount: 1, sortOrder: 3, plannedSets: 1 },
        { exerciseId: 30, muscleGroup: "Chest", targetCount: 1, sortOrder: 4, plannedSets: 2 },
      ] },
    ],
  });
});

it("starts Custom Split with just that day when there's no plan, and an empty workout takes the day off", () => {
  expect(planWithWorkoutDay(null, 3, [inWorkout(30, "Push-up", 2, "REPS", "Chest")])).toEqual({
    name: "Custom Split",
    days: [{ dayOfWeek: 3, items: [{ exerciseId: 30, muscleGroup: "Chest", targetCount: 1, sortOrder: 0, plannedSets: 2 }] }],
  });
  // Every set removed still leaves one: a split's exercise has at least one
  expect(planWithWorkoutDay(null, 3, [inWorkout(30, "Push-up", 0, "REPS", "Chest")]).days[0].items[0].plannedSets).toBe(1);
  // No exercises: the day leaves the plan, name and all, and the other days stay
  expect(planWithWorkoutDay(pplPlan, 2, [])).toEqual({ name: "PPL", days: [expect.objectContaining({ dayOfWeek: 1 })] });
});

it("tells whether Sync would change the split, leaving out what a day's workout doesn't show", () => {
  const asPlanned = [
    inWorkout(10, "Row", 2), inWorkout(11, "Pulldown", 2), inWorkout(12, "Curl", 3),
    inWorkout(undefined, "Core", 1, "WEIGHT_REPS", "Core"), inWorkout(40, "Bike", 4, "DURATION", "Cardio"),
  ];
  expect(syncChangesPlan(pplPlan, 2, asPlanned)).toBe(false);
  expect(syncChangesPlan(pplPlan, 2, [...asPlanned].reverse())).toBe(true);
  expect(syncChangesPlan(pplPlan, 2, asPlanned.map((exercise) => exercise.name === "Row" ? inWorkout(10, "Row", 3) : exercise))).toBe(true);
  expect(syncChangesPlan(pplPlan, 2, asPlanned.slice(1))).toBe(true);
  // With no plan, any exercise would start one; none wouldn't
  expect(syncChangesPlan(null, 2, asPlanned)).toBe(true);
  expect(syncChangesPlan(null, 2, [])).toBe(false);

  // What Sync carries: a timed exercise's rows don't count, other exercises' do
  expect(workoutShape([inWorkout(40, "Bike", 1, "DURATION", "Cardio")])).toBe(workoutShape([inWorkout(40, "Bike", 4, "DURATION", "Cardio")]));
  expect(workoutShape([inWorkout(10, "Row", 1)])).not.toBe(workoutShape([inWorkout(10, "Row", 2)]));
});
