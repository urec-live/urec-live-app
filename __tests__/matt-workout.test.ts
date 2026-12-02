import {
  reportedNumber,
  snapshot,
  transition,
  type MattSession,
} from "@/services/mattWorkout";

const exercise = {
  instance: "p-1",
  id: 2,
  name: "Bench",
  muscle: "Chest",
  timed: false,
  sets: [],
  plannedSets: 2,
  plannedReps: 8,
  restSeconds: 10,
};
const start: MattSession = {
  id: "test",
  queue: [exercise],
  completed: [],
  pending: [],
  restUntil: null,
  ended: false,
  setStartedAt: 1000,
  revision: 1,
};
test("set, persisted rest and finish produce a single history entry with actual reps and weight", () => {
  const first = transition(start, "set_completed", 3000, "test", {
    reps: 7,
    weight: 25,
  });
  expect(first.restUntil).toBe(13000);
  expect(() => transition(first, "set_completed", 3100, "test")).toThrow(
    "rest",
  );
  const next = transition(
    JSON.parse(JSON.stringify(first)),
    "rest_finished",
    13000,
    "test",
  );
  const done = transition(next, "set_completed", 15000, "test");
  expect(done.ended).toBe(true);
  expect(done.pending).toMatchObject([
    {
      clientSessionId: "test-p-1",
      setDetails: [{ reps: 7, weightLbs: 25 }, { reps: 8 }],
    },
  ]);
  expect(() => transition(done, "set_completed", 16000, "test")).toThrow();
});
test("a busy machine moves to the end without logging a set", () => {
  const s = {
    ...start,
    queue: [exercise, { ...exercise, name: "Row", instance: "p-2" }],
  };
  const deferred = transition(s, "equipment_taken", 2000, "test");
  expect(deferred.queue.map((e) => e.name)).toEqual(["Row", "Bench"]);
  expect(deferred.pending).toHaveLength(0);
  expect(s.queue[0].name).toBe("Bench");
});
test("cardio follows the existing one minute minimum and records duration", () => {
  const cardio = {
    ...start,
    queue: [{ ...exercise, muscle: "Cardio", timed: true, plannedSets: 1 }],
  };
  expect(() => transition(cardio, "set_completed", 2000, "test")).toThrow(
    "minute",
  );
  expect(
    transition(cardio, "set_completed", 61000, "test").pending[0].setDetails,
  ).toEqual([{ durationSeconds: 60 }]);
});

test("spoken and numeric reports keep actual reps and load distinct", () => {
  expect(reportedNumber("eight reps at twenty-five pounds", "reps")).toBe(8);
  expect(reportedNumber("eight reps at twenty-five pounds", "weight")).toBe(25);
  expect(reportedNumber("7 reps at 32.5 lb", "weight")).toBe(32.5);
  expect(reportedNumber("set done", "reps")).toBeUndefined();
});

test("each guided set uses its own reps and load across a shared rest", () => {
  const workout = {
    ...start,
    queue: [{
      ...exercise,
      setTargets: [{ reps: 12, weightLbs: 20 }, { reps: 8, weightLbs: 30 }],
    }],
  };
  expect(snapshot(workout).current).toMatchObject({ planned_reps: 12, weight_lb: 20 });
  const resting = transition(workout, "set_completed", 3000, "test");
  expect(resting.restUntil).toBe(13000);
  expect(snapshot(resting).current).toMatchObject({ planned_reps: 8, weight_lb: 30 });
  const ready = transition(resting, "rest_finished", 13000, "test");
  const done = transition(ready, "set_completed", 15000, "test");
  expect(done.pending[0].setDetails).toEqual([
    { reps: 12, weightLbs: 20 }, { reps: 8, weightLbs: 30 },
  ]);
});
