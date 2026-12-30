import React from "react";
import { render, screen } from "@testing-library/react-native";
import WorkoutScreen from "@/app/(tabs)/(workout)/workout/index";

jest.mock("expo-router", () => ({
  Redirect: () => null,
  useFocusEffect: () => {},
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock("@react-navigation/native", () => ({ useIsFocused: () => true }));
jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@/components/matt/MattAvatar", () => ({ MattAvatar: () => null }));
jest.mock("@/components/WeeklyWorkoutGoal", () => () => null);
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "member" } }) }));
jest.mock("@/contexts/GymContext", () => ({ useGym: () => ({ gym: null }) }));
jest.mock("@/contexts/WorkoutContext", () => ({ useWorkout: () => ({ currentSession: null }) }));
jest.mock("@/hooks/useDaySessions", () => ({ useDaySessions: () => ({ live: null }) }));
jest.mock("@/hooks/useCachedResource", () => ({ useCachedResource: () => ({ data: 12, revalidate: () => {} }) }));
jest.mock("@/services/cachedResources", () => ({ cacheKeys: { workoutLibraryCount: () => "count" }, STALE_MS: { user: 1 } }));
jest.mock("@/services/exerciseAPI", () => ({ exerciseAPI: { list: jest.fn() } }));

let mockPlan: unknown = null;
let mockLoading = false;
jest.mock("@/contexts/PlanContext", () => ({ usePlan: () => ({ activePlan: mockPlan, loading: mockLoading }) }));
// The phone's day of the week (1 = Monday … 7 = Sunday)
let mockToday = 7;
jest.mock("@/utils/weekdays", () => ({ ...jest.requireActual("@/utils/weekdays"), dayOfWeekOf: () => mockToday }));

const item = (id: number, exerciseName: string) => ({ id, exerciseName, muscleGroup: "Chest", targetCount: 1, sortOrder: id });
// Push Pull Legs the way onboarding drafts it: Monday to Saturday, with Sunday off
const ppl = {
  id: 3, name: "Push Pull Legs", active: true, visibility: "PRIVATE", createdAt: "", updatedAt: "",
  days: [
    { id: 1, dayOfWeek: 1, label: "Push", items: [item(1, "Bench Press"), item(2, "Push Up")] },
    { id: 2, dayOfWeek: 2, label: "Pull", items: [item(3, "Lat Pulldown")] },
    { id: 3, dayOfWeek: 3, label: "Legs", items: [item(4, "Goblet Squat")] },
    { id: 4, dayOfWeek: 4, label: "Push", items: [item(5, "Bench Press")] },
    { id: 5, dayOfWeek: 5, label: "Pull", items: [item(6, "Lat Pulldown")] },
    { id: 6, dayOfWeek: 6, label: "Legs", items: [item(7, "Goblet Squat")] },
  ],
};

beforeEach(() => {
  mockPlan = ppl;
  mockLoading = false;
  mockToday = 7;
});

it("shows today's exercises from the current split, on the phone's day", () => {
  mockToday = 1;
  render(<WorkoutScreen />);
  expect(screen.getByText("Bench Press  ·  Push Up")).toBeTruthy();
});

it("says Rest day on a day the split has off, with the next workout", () => {
  render(<WorkoutScreen />);
  expect(screen.getByText("Rest day. Next workout: Monday (Push).")).toBeTruthy();
});

it("leaves the next workout's name out when that day has none", () => {
  mockPlan = { ...ppl, days: [{ id: 9, dayOfWeek: 3, label: null, items: [item(1, "Plank")] }] };
  render(<WorkoutScreen />);
  expect(screen.getByText("Rest day. Next workout: Wednesday.")).toBeTruthy();
});

it("says nothing is scheduled without a current split", () => {
  mockPlan = null;
  const view = render(<WorkoutScreen />);
  expect(screen.getByText("No exercises scheduled for today.")).toBeTruthy();
  // A plan that isn't current doesn't count either
  mockPlan = { ...ppl, active: false };
  view.rerender(<WorkoutScreen />);
  expect(screen.getByText("No exercises scheduled for today.")).toBeTruthy();
});

it("says it's loading only while there's no plan yet", () => {
  mockPlan = null;
  mockLoading = true;
  render(<WorkoutScreen />);
  expect(screen.getByText("Loading your plan…")).toBeTruthy();
});
