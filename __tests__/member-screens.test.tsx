import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import React from "react";

import HistoryScreen from "@/app/(tabs)/history";
import League from "@/app/(tabs)/league";
import TrainingProgress from "@/components/profile/TrainingProgress";
import DMInboxScreen from "@/app/chat/dm/index";
import { clearCache, invalidateCached } from "@/services/resourceCache";

// useFocusEffect runs on mount like the real one; refocus() replays it, as when the tab is reopened
const mockFocusCallbacks = new Set<() => void>();
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
    useFocusEffect: (callback: () => void) => {
      useEffect(() => {
        mockFocusCallbacks.add(callback);
        callback();
        return () => {
          mockFocusCallbacks.delete(callback);
        };
      }, [callback]);
    },
  };
});
const refocus = () => act(() => mockFocusCallbacks.forEach((callback) => callback()));

const mockApi = {
  getMyStats: jest.fn(),
  getMyPRs: jest.fn(),
  getCalendar: jest.fn(),
  getMyHistory: jest.fn(),
  getMyBadges: jest.fn(),
  getMyLeagueInfo: jest.fn(),
  getLeaderboard: jest.fn(),
  getConversations: jest.fn(),
};
// A function declaration, so the (hoisted) mock factories below can use it
function mockForward(name: keyof typeof mockApi) {
  return (...args: unknown[]) => mockApi[name](...args);
}
jest.mock("@/services/sessionAPI", () => ({
  sessionAPI: {
    getMyStats: mockForward("getMyStats"),
    getMyPRs: mockForward("getMyPRs"),
    getCalendar: mockForward("getCalendar"),
    getMyHistory: mockForward("getMyHistory"),
  },
}));
jest.mock("@/services/badgeAPI", () => ({ badgeAPI: { getMyBadges: mockForward("getMyBadges") } }));
jest.mock("@/services/leagueAPI", () => ({
  leagueAPI: { getMyLeagueInfo: mockForward("getMyLeagueInfo"), getLeaderboard: mockForward("getLeaderboard") },
}));
jest.mock("@/services/messagingAPI", () => ({ messagingAPI: { getConversations: mockForward("getConversations") } }));
jest.mock("@/services/socialAPI", () => ({ socialAPI: { updateMyProfile: jest.fn() } }));
jest.mock("@/services/machineAPI", () => ({ machineAPI: {} }));

jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { username: "sam", email: "sam@example.com", communityRulesVersion: 1 }, signOut: jest.fn(), setCommunityRulesVersion: async () => {} }),
}));
const mockFlushPending = jest.fn();
let mockLocalHistory: unknown[] = [];
jest.mock("@/contexts/WorkoutContext", () => ({
  useWorkout: () => ({ resetWorkout: jest.fn(), workoutHistory: mockLocalHistory, flushPendingSessions: mockFlushPending }),
}));
jest.mock("@/contexts/PlanContext", () => ({ usePlan: () => ({ activePlan: null }) }));
// Profile shows the member's gym (from main's gym settings); none here
jest.mock("@/contexts/GymContext", () => ({ useGym: () => ({ gym: null }) }));

// Profile's cards print what they were given; the charts and calendars render nothing
jest.mock("@/components/StatsCard", () => function MockStatsCard({ label, value }: { label: string; value: unknown }) {
  const { Text: RNText } = jest.requireActual("react-native");
  return <RNText>{`${label}: ${value}`}</RNText>;
});
jest.mock("@/components/StreakDisplay", () => () => null);
jest.mock("@/components/WeeklyChart", () => () => null);
jest.mock("@/components/PRList", () => () => null);
jest.mock("@/components/BadgeGrid", () => () => null);
jest.mock("@/components/LeagueCard", () => () => null);
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("expo-linear-gradient", () => ({ LinearGradient: jest.requireActual("react-native").View }));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => (resolve = res));
  return { promise, resolve };
}

const stats = (totalSessions: number) => ({
  totalSessions,
  totalDurationSeconds: 3600,
  topExercises: [],
  sessionsPerWeek: {},
  currentStreak: 2,
  longestStreak: 5,
  totalVolumeLbs: 1000,
  volumePerWeek: {},
  muscleGroupBreakdown: { Chest: 4 },
});
const session = (id: number, exerciseName: string) => ({
  id,
  exerciseName,
  machineName: "Bench 1",
  machineCode: "BP001",
  muscleGroup: "Chest",
  startedAt: "2026-10-15T14:00:00Z",
  endedAt: "2026-10-15T14:10:00Z",
  durationSeconds: 600,
  setDetails: [],
});

let now = 1_700_000_000_000;

beforeEach(async () => {
  jest.clearAllMocks();
  await clearCache();
  mockFocusCallbacks.clear();
  mockLocalHistory = [];
  now = 1_700_000_000_000;
  jest.spyOn(Date, "now").mockImplementation(() => now);
  mockApi.getMyStats.mockResolvedValue(stats(12));
  mockApi.getMyPRs.mockResolvedValue([]);
  mockApi.getCalendar.mockResolvedValue({ workoutDates: [] });
  mockApi.getMyBadges.mockResolvedValue({ earned: [], available: [] });
  mockApi.getMyLeagueInfo.mockResolvedValue({ tier: "BRONZE", weeklyScore: 500, rankInTier: 1, totalInTier: 2, weekStart: "2026-10-12", nextTierThreshold: 1000 });
  mockApi.getLeaderboard.mockResolvedValue({
    tier: "BRONZE",
    weekStart: "2026-10-12",
    entries: [{ rank: 1, username: "alex", weeklyScore: 900, me: false }],
    myEntry: { rank: 2, username: "sam", weeklyScore: 500, me: true },
  });
  mockApi.getConversations.mockResolvedValue([
    { partnerUsername: "alex", lastMessage: "See you at 6", lastSentAt: "2026-10-15T12:00:00Z", unread: true },
  ]);
  mockApi.getMyHistory.mockResolvedValue({ content: [session(1, "Bench Press")], totalPages: 1, totalElements: 1, number: 0 });
  mockFlushPending.mockResolvedValue(undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe("Profile training progress", () => {
  it("doesn't reload when reopened soon after", async () => {
    render(<TrainingProgress />);
    expect(await screen.findByText("Workouts: 12")).toBeTruthy();
    expect(screen.queryByText("Workout Calendar")).toBeNull();
    expect(mockApi.getMyStats).toHaveBeenCalledTimes(1);

    now += 10_000;
    refocus();

    expect(screen.getByText("Workouts: 12")).toBeTruthy();
    await act(async () => {});
    expect(mockApi.getMyStats).toHaveBeenCalledTimes(1);
    expect(mockApi.getMyBadges).toHaveBeenCalledTimes(1);
  });

  it("after a workout, keeps the stats on screen while it fetches the new ones", async () => {
    render(<TrainingProgress />);
    await screen.findByText("Workouts: 12");
    const newer = deferred<ReturnType<typeof stats>>();
    mockApi.getMyStats.mockReturnValueOnce(newer.promise);

    now += 1_000;
    invalidateCached("user:sam:"); // what WorkoutContext does once a session is saved
    now += 1_000;
    refocus();

    // No spinner in between: the old numbers stay until the new ones arrive
    expect(screen.getByText("Workouts: 12")).toBeTruthy();
    await act(async () => newer.resolve(stats(13)));
    expect(screen.getByText("Workouts: 13")).toBeTruthy();
    expect(mockApi.getMyStats).toHaveBeenCalledTimes(2);
  });

  it("opens straight from the saved copy after leaving and coming back", async () => {
    const first = render(<TrainingProgress />);
    await screen.findByText("Workouts: 12");
    first.unmount();

    render(<TrainingProgress />);

    expect(screen.getByText("Workouts: 12")).toBeTruthy();
    await act(async () => {});
    expect(mockApi.getMyStats).toHaveBeenCalledTimes(1);
  });
});

describe("League", () => {
  it("refetches in the background once the saved copy is 30 s old, without a spinner", async () => {
    render(<League />);
    expect(await screen.findByText("alex")).toBeTruthy();

    now += 10_000;
    refocus();
    await act(async () => {});
    expect(mockApi.getLeaderboard).toHaveBeenCalledTimes(1);

    now += 30_000;
    refocus();
    expect(screen.getByText("alex")).toBeTruthy();
    await waitFor(() => expect(mockApi.getLeaderboard).toHaveBeenCalledTimes(2));
  });
});

describe("DM inbox", () => {
  it("checks for new messages on every visit, showing the saved list meanwhile", async () => {
    render(<DMInboxScreen />);
    expect(await screen.findByText("See you at 6")).toBeTruthy();
    expect(mockApi.getConversations).toHaveBeenCalledTimes(1);

    mockApi.getConversations.mockReturnValueOnce(new Promise(() => {}));
    refocus();

    expect(screen.getByText("See you at 6")).toBeTruthy();
    await waitFor(() => expect(mockApi.getConversations).toHaveBeenCalledTimes(2));
  });

  it("previews GIFs, stickers and deleted messages with the server's label", async () => {
    mockApi.getConversations.mockResolvedValue([
      { partnerUsername: "alex", lastMessage: "GIF", lastKind: "GIF", lastSentAt: "2026-11-03T12:00:00Z", unread: true },
      { partnerUsername: "jo", lastMessage: "Sticker", lastKind: "STICKER", lastSentAt: "2026-11-03T11:00:00Z", unread: false },
      { partnerUsername: "kim", lastMessage: "Message deleted", lastKind: "TEXT", lastSentAt: "2026-11-03T10:00:00Z", unread: false },
    ]);
    render(<DMInboxScreen />);
    expect(await screen.findByText("GIF")).toBeTruthy();
    expect(screen.getByText("Sticker")).toBeTruthy();
    expect(screen.getByText("Message deleted")).toBeTruthy();
  });
});

describe("History", () => {
  it("selects a different week and shows only its detailed workouts", async () => {
    mockApi.getMyHistory.mockResolvedValue({ content: [
      { ...session(1, "Bench Press"), notes: "Pause at the bottom.", startedAt: "2026-11-09T14:00:00Z", endedAt: "2026-11-09T14:10:00Z" },
      { ...session(2, "Row"), startedAt: "2026-11-02T14:00:00Z", endedAt: "2026-11-02T14:10:00Z" },
    ], totalPages: 1, totalElements: 2, number: 0 });
    render(<HistoryScreen />);
    const latestDay = await screen.findByLabelText("November 9, 2026, workout day");
    expect(screen.queryByText("Weekly summary")).toBeNull();
    fireEvent.press(latestDay);
    expect(screen.getByText("Bench Press")).toBeTruthy();
    expect(screen.getByText("Pause at the bottom.")).toBeTruthy();
    expect(screen.queryByText("Row")).toBeNull();
    expect(screen.getByLabelText("November 9, 2026, workout day")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("November 2, 2026, workout day"));
    expect(screen.getByText("Row")).toBeTruthy();
    expect(screen.queryByText("Bench Press")).toBeNull();
    expect(screen.getByText("Nov 1 – Nov 7, 2026")).toBeTruthy();
    expect(screen.queryByLabelText("November 15, 2026")).toBeNull();
    expect(screen.queryByText("No workouts")).toBeNull();
    expect(screen.getAllByText("0 days").length).toBeGreaterThan(0);
    expect(screen.getAllByText("0 muscle groups").length).toBeGreaterThan(0);
    expect(screen.getByText("Row")).toBeTruthy();
  });

  it("navigates months across years and returns to today", async () => {
    render(<HistoryScreen />);
    await screen.findByText("October 2026");
    fireEvent.press(screen.getByLabelText("Previous month"));
    expect(screen.getByText("September 2026")).toBeTruthy();
    for (let i = 0; i < 4; i++) fireEvent.press(screen.getByLabelText("Next month"));
    expect(screen.getByText("January 2027")).toBeTruthy();
    fireEvent.press(screen.getByText("Today"));
    expect(screen.getByText(new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" }))).toBeTruthy();
  });

  it("keeps the calendar usable with no history", async () => {
    mockApi.getMyHistory.mockResolvedValue({ content: [], totalPages: 1, totalElements: 0, number: 0 });
    render(<HistoryScreen />);
    fireEvent.press((await screen.findAllByRole("button", { name: /^Week / }))[0]);
    expect(screen.getByText("No workout history yet")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Previous month"));
    expect(screen.getByText("No workout history yet")).toBeTruthy();
  });

  it("shows a session saved after the tab was first opened", async () => {
    render(<HistoryScreen />);
    fireEvent.press(await screen.findByLabelText("October 15, 2026, workout day"));
    expect(screen.getByText("Bench Press")).toBeTruthy();

    // The tab stays mounted while the member works out and ends a session
    mockApi.getMyHistory.mockResolvedValue({
      content: [session(2, "Chest Fly"), session(1, "Bench Press")],
      totalPages: 1,
      totalElements: 2,
      number: 0,
    });
    now += 5_000;
    invalidateCached("user:sam:");
    now += 1_000;
    refocus();

    expect(await screen.findByText("Chest Fly")).toBeTruthy();
    expect(mockApi.getMyHistory).toHaveBeenCalledTimes(2);
    // Sessions saved offline go up before each fetch
    expect(mockFlushPending).toHaveBeenCalledTimes(2);
  });

  it("offline, shows the saved history with the offline note", async () => {
    const first = render(<HistoryScreen />);
    await screen.findByText("October 2026");
    first.unmount();
    mockApi.getMyHistory.mockRejectedValue(new Error("offline"));
    now += 60_000;

    render(<HistoryScreen />);

    fireEvent.press(await screen.findByLabelText("October 15, 2026, workout day"));
    expect(screen.getByText("Bench Press")).toBeTruthy();
    expect(await screen.findByText("Showing local data — offline")).toBeTruthy();
  });

  it("offline with nothing saved, falls back to this session's workouts", async () => {
    mockApi.getMyHistory.mockRejectedValue(new Error("offline"));
    mockLocalHistory = [
      {
        date: "2026-10-15",
        muscleGroups: ["Back"],
        sessions: [{ exerciseName: "Lat Pulldown", machineCode: "LP001", muscleGroup: "Back", startTime: 0, endTime: 60_000 }],
      },
    ];

    render(<HistoryScreen />);

    fireEvent.press(await screen.findByLabelText("October 15, 2026, workout day"));
    expect(screen.getByText("Lat Pulldown")).toBeTruthy();
    expect(screen.getByText("Showing local data — offline")).toBeTruthy();
  });
});
