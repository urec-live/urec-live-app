import { AxiosError, AxiosHeaders } from "axios";

import { planAPI, type SplitList, type WorkoutPlanResponse } from "@/services/planAPI";
import { isPlanGone, isSplitLimit } from "@/services/planErrors";
import { isRestDay, nextWorkoutDay, splitDayLabels, splitIdAt, splitOnDay } from "@/utils/splitDays";

const mockGet = jest.fn();
const mockPost = jest.fn();
jest.mock("@/services/authAPI", () => ({
  __esModule: true,
  default: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

const plan = (id: number, labels: (string | null)[], active = false) => ({
  id, name: `Split ${id}`, active, visibility: "PRIVATE", createdAt: "", updatedAt: "",
  days: labels.map((label, index) => ({ id: id * 10 + index, dayOfWeek: index + 1, label, items: [] })),
}) as WorkoutPlanResponse;

// An error the way axios reports an answer from the server
function answered(status: number, data: unknown) {
  const config = { headers: new AxiosHeaders() };
  return new AxiosError("Request failed", "ERR_BAD_REQUEST", config, null,
    { status, statusText: "", headers: {}, config, data });
}

// Monday 21 to Sunday 27 December 2026, on the phone's calendar
const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();

describe("splitDayLabels", () => {
  it("joins the day names a member gave, Monday first, and leaves out days without one", () => {
    const split = plan(1, [" Push ", null, "Pull", "", "Legs"]);
    split.days.reverse();
    expect(splitDayLabels(split)).toBe("Push · Pull · Legs");
  });

  it("shows nothing for a split with no named days", () => {
    expect(splitDayLabels(plan(2, [null, ""]))).toBe("");
  });
});

describe("splitIdAt", () => {
  const switches = [
    { fromPlanId: 1, toPlanId: 2, at: at(22, 9) },
    { fromPlanId: 2, toPlanId: null, at: at(23, 9) },
  ];

  it("follows the last switch before the time, or the first switch's old split before any", () => {
    expect(splitIdAt(switches, new Date(2026, 11, 22).getTime())).toBe(1);
    expect(splitIdAt(switches, new Date(2026, 11, 23).getTime())).toBe(2);
    expect(splitIdAt(switches, new Date(2026, 11, 24).getTime())).toBeNull();
  });

  it("says current when nothing changed this week", () => {
    expect(splitIdAt([], Date.now())).toBe("current");
  });
});

describe("splitOnDay", () => {
  const earlier = plan(1, ["Upper"]);
  const current = plan(2, ["Push"], true);
  const list: SplitList = { limit: 10, splits: [earlier, current], switches: [{ fromPlanId: 1, toPlanId: 2, at: at(23, 9) }] };

  it("uses the current split from today on, and while the list isn't there", () => {
    expect(splitOnDay("2026-12-23", "2026-12-23", 2, list)).toEqual({ kind: "current" });
    expect(splitOnDay("2026-12-26", "2026-12-23", 2, list)).toEqual({ kind: "current" });
    expect(splitOnDay("2026-12-21", "2026-12-23", 2, undefined)).toEqual({ kind: "current" });
  });

  it("keeps earlier days on the split they had, counting a switch made during the day", () => {
    expect(splitOnDay("2026-12-22", "2026-12-24", 2, list)).toEqual({ kind: "earlier", plan: earlier });
    // Switched on the 23rd, so the 23rd showed the new split from then on
    expect(splitOnDay("2026-12-23", "2026-12-24", 2, list)).toEqual({ kind: "current" });
  });

  it("says when the split a day had was deleted", () => {
    expect(splitOnDay("2026-12-22", "2026-12-24", 2, { ...list, splits: [current] })).toEqual({ kind: "deleted" });
  });

  it("gives a day that had no split the current one, so a new account sees its whole first week", () => {
    // The account's first split, made on Sunday the 27th: Monday to Saturday had none
    const first = { limit: 10, splits: [current], switches: [{ fromPlanId: null, toPlanId: 2, at: at(27, 9) }] };
    expect(splitOnDay("2026-12-21", "2026-12-27", 2, first)).toEqual({ kind: "current" });
    expect(splitOnDay("2026-12-26", "2026-12-27", 2, first)).toEqual({ kind: "current" });
    // The current split deleted on the 22nd, and a new one made on the 23rd: the 22nd had none
    const gap = { limit: 10, splits: [current], switches: [
      { fromPlanId: 1, toPlanId: null, at: at(22, 9) },
      { fromPlanId: null, toPlanId: 2, at: at(23, 9) },
    ] };
    expect(splitOnDay("2026-12-21", "2026-12-24", 2, gap)).toEqual({ kind: "deleted" });
    expect(splitOnDay("2026-12-22", "2026-12-24", 2, gap)).toEqual({ kind: "current" });
  });
});

describe("rest days", () => {
  // Monday to Saturday with exercises, Sunday off, like Push Pull Legs
  const day = (dayOfWeek: number, label: string | null, exercises: number) => ({
    id: dayOfWeek, dayOfWeek, label,
    items: Array.from({ length: exercises }, (_, index) => ({ id: index + 1, muscleGroup: "Chest", targetCount: 1, sortOrder: index })),
  });
  const ppl = { days: [day(1, "Push", 2), day(2, "Pull", 2), day(3, "Legs", 2), day(4, "Push", 2), day(5, "Pull", 2), day(6, "Legs", 2)] };

  it("calls a day the split has off a rest day, but not one with exercises", () => {
    expect(isRestDay(ppl, 7)).toBe(true);
    expect(isRestDay(ppl, 1)).toBe(false);
    // A day that's listed but empty is off too
    expect(isRestDay({ days: [day(1, "Push", 2), day(2, "Pull", 0)] }, 2)).toBe(true);
  });

  it("has no rest days without a split, or in one with no exercises at all", () => {
    expect(isRestDay(null, 7)).toBe(false);
    expect(isRestDay({ days: [day(1, "Push", 0)] }, 2)).toBe(false);
  });

  it("finds the next day with exercises, going round into next week", () => {
    expect(nextWorkoutDay(ppl, 7)?.dayOfWeek).toBe(1);
    expect(nextWorkoutDay(ppl, 7)?.label).toBe("Push");
    expect(nextWorkoutDay({ days: [day(2, "Pull", 0), day(3, null, 1)] }, 1)?.dayOfWeek).toBe(3);
    expect(nextWorkoutDay({ days: [day(5, "Arms", 1)] }, 6)?.dayOfWeek).toBe(5);
    expect(nextWorkoutDay({ days: [day(1, "Push", 0)] }, 1)).toBeNull();
    expect(nextWorkoutDay(null, 1)).toBeNull();
  });
});

describe("plan errors", () => {
  it("tells the 10-split limit from the guest import's other conflict", () => {
    expect(isSplitLimit(answered(409, { code: "SPLIT_LIMIT", limit: 10 }))).toBe(true);
    expect(isSplitLimit(answered(409, { message: "An active workout plan already exists" }))).toBe(false);
    expect(isSplitLimit(new Error("offline"))).toBe(false);
  });

  it("counts a 404 as a plan that's gone", () => {
    expect(isPlanGone(answered(404, {}))).toBe(true);
    expect(isPlanGone(answered(500, {}))).toBe(false);
  });
});

describe("planAPI splits calls", () => {
  beforeEach(() => {
    mockGet.mockReset().mockResolvedValue({ data: { limit: 10, splits: [], switches: [] } });
    mockPost.mockReset().mockResolvedValue({ data: { id: 3 } });
  });

  it("asks for switches since the given time", async () => {
    await planAPI.getSplits(new Date(2026, 11, 21));
    expect(mockGet).toHaveBeenCalledWith("/plans/splits", { params: { since: new Date(2026, 11, 21).getTime() } });
  });

  it("sends makeCurrent=false only when the new split shouldn't become current", async () => {
    const request = { name: "Upper Lower", days: [] };
    await planAPI.createPlan(request);
    expect(mockPost).toHaveBeenLastCalledWith("/plans", request, undefined);
    await planAPI.createPlan(request, { makeCurrent: false });
    expect(mockPost).toHaveBeenLastCalledWith("/plans", request, { params: { makeCurrent: false } });
    await planAPI.activatePlan(4);
    expect(mockPost).toHaveBeenLastCalledWith("/plans/4/activate");
  });
});
