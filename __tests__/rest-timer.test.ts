import { addRestTime, continueRest, pauseRest, restLeftMs } from "@/utils/restTimer";

const rest = { key: "a", startedAt: 0, deadline: 120_000 };

it("stands still while paused and carries on from the same second", () => {
  expect(restLeftMs(rest, 20_000)).toBe(100_000);
  const paused = pauseRest(rest, 20_000);
  expect(paused.pausedAt).toBe(20_000);
  expect(restLeftMs(paused, 500_000)).toBe(100_000);
  // Pausing twice changes nothing, and neither does pausing a rest that's over
  expect(pauseRest(paused, 30_000)).toBe(paused);
  expect(pauseRest(rest, 130_000)).toEqual(rest);

  // Play moves the start and the end on by the paused time, so the bar's share stays the same too
  const playing = continueRest(paused, 80_000);
  expect(playing).toEqual({ key: "a", startedAt: 60_000, deadline: 180_000, pausedAt: null });
  expect(restLeftMs(playing, 80_000)).toBe(100_000);
  expect(continueRest(playing, 90_000)).toBe(playing);
});

it("adds and takes off 15 seconds while running or paused, within 0 and the longest rest", () => {
  // Running: the same as before rests could pause
  expect(addRestTime(rest, -15_000, 20_000, 300_000)).toEqual({ ...rest, deadline: 105_000, pausedAt: null });
  expect(addRestTime(rest, 15_000, 20_000, 300_000).deadline).toBe(135_000);
  expect(addRestTime(rest, 900_000, 20_000, 300_000).deadline).toBe(320_000);

  // Paused: what's left changes and stays still
  const paused = pauseRest(rest, 20_000);
  const added = addRestTime(paused, 15_000, 60_000, 300_000);
  expect(added).toEqual({ ...paused, deadline: 135_000 });
  expect(restLeftMs(added, 99_000)).toBe(115_000);
  expect(restLeftMs(addRestTime(paused, 900_000, 60_000, 300_000), 99_000)).toBe(300_000);

  // Taken down to 0, a paused rest is over and no longer paused
  const over = addRestTime(pauseRest({ ...rest, deadline: 30_000 }, 20_000), -15_000, 60_000, 300_000);
  expect(over).toEqual({ key: "a", startedAt: 0, deadline: 60_000, pausedAt: null });
  expect(restLeftMs(over, 60_000)).toBe(0);
});
