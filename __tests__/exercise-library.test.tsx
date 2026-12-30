import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import WorkoutLibrary from "@/app/(tabs)/(workout)/workout/library";

const mockList = jest.fn();
let mockGuestCatalog: unknown[];
const mockUseAuth = jest.fn((): { user: { username: string } | null } => ({ user: { username: "sam" } }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: (effect: React.EffectCallback) => jest.requireActual("react").useEffect(effect, [effect]),
}));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@/contexts/GymContext", () => ({ useGym: () => ({ gym: null }) }));
jest.mock("@/contexts/WorkoutContext", () => ({ useWorkout: () => ({ currentSession: null }) }));
jest.mock("@/services/exerciseAPI", () => ({
  exerciseAPI: { list: (params: unknown) => mockList(params) },
}));

it("skips a page of overview entries and shows the equipment-specific exercises", async () => {
  const exercise = { muscleGroup: "Chest", loggingMode: "WEIGHT_REPS", equipmentType: "MACHINE" };
  mockList.mockResolvedValueOnce({
    totalPages: 2,
    content: [
      { ...exercise, id: 1, name: "Chest Press" },
      { ...exercise, id: 2, name: "Incline Chest Press" },
    ],
  }).mockResolvedValueOnce({
    totalPages: 2,
    content: [
      { ...exercise, id: 3, name: "Machine Chest Press" },
      { ...exercise, id: 4, name: "Incline Chest Press Machine" },
    ],
  });

  render(<WorkoutLibrary />);

  expect(await screen.findByText("Incline Chest Press Machine")).toBeTruthy();
  expect(screen.getByText("Machine Chest Press")).toBeTruthy();
  expect(screen.queryByText("Chest Press", { exact: true })).toBeNull();
  expect(screen.queryByText("Incline Chest Press", { exact: true })).toBeNull();
  expect(mockList).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 }));
});

jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => mockUseAuth(),
}));

it("shows public exercises while signed out", async () => {
  mockUseAuth.mockReturnValue({ user: null });
  const exercise = { muscleGroup: "Chest", loggingMode: "WEIGHT_REPS", equipmentType: "DUMBBELL" };
  mockGuestCatalog = [{ ...exercise, id: 1, name: "Dumbbell Press", custom: false }];

  render(<WorkoutLibrary />);

  expect(await screen.findByText("Dumbbell Press")).toBeTruthy();
  expect(screen.queryByText("Private Press")).toBeNull();
});

jest.mock("@/services/guestWorkouts", () => ({
  useGuestCatalog: () => ({ data: mockGuestCatalog, loading: false }),
}));

it("puts a Stretching category next to Mobility and loads stretches from the catalog", async () => {
  mockUseAuth.mockReturnValue({ user: { username: "sam" } });
  mockList.mockReset();
  mockList.mockResolvedValue({ totalPages: 1, content: [] });

  render(<WorkoutLibrary />);

  expect(screen.getAllByText(/^(All|Strength|Cardio|Mobility|Stretching)$/).map(label => label.props.children))
    .toEqual(["All", "Strength", "Cardio", "Mobility", "Stretching"]);
  expect(await screen.findByText("Explore the library (0)")).toBeTruthy();
  expect(screen.getByText("Find a movement that works for you")).toBeTruthy();
  mockList.mockResolvedValue({
    totalPages: 1,
    totalElements: 1,
    content: [{ id: 9, name: "Butterfly Stretch", muscleGroup: "Glutes", equipmentType: "BODYWEIGHT", trainingType: "STRETCHING", loggingMode: "DURATION" }],
  });
  fireEvent.press(screen.getByText("Stretching"));

  expect(await screen.findByText("Butterfly Stretch")).toBeTruthy();
  expect(screen.getByText("Explore the library (1)")).toBeTruthy();
  expect(screen.getByText("Find a movement that works for you")).toBeTruthy();
  await waitFor(() => expect(mockList).toHaveBeenLastCalledWith(expect.objectContaining({ trainingType: "STRETCHING" })));
});

it("shows canonical API catalog names and searches aliases while signed out", () => {
  mockUseAuth.mockReturnValue({ user: null });
  mockGuestCatalog = [{ id: 9, name: "Original pulldown", muscleGroup: "Back", loggingMode: "WEIGHT_REPS", equipmentType: "CABLE", custom: false,
    catalog: { name: "Lat Pulldown", aliases: ["Lat Pull-Down"] } }];
  render(<WorkoutLibrary />);
  fireEvent.changeText(screen.getByLabelText("Search exercises"), "lat pull down");
  expect(screen.getByText("Lat Pulldown")).toBeTruthy();
  expect(screen.queryByText("Original pulldown")).toBeNull();
});

it("switches categories immediately without stale cards or a loading spinner", async () => {
  mockUseAuth.mockReturnValue({ user: { username: "sam" } });
  mockList.mockReset();
  mockList.mockResolvedValueOnce({ totalPages: 1, content: [
    { id: 9, name: "Dumbbell Press", muscleGroup: "Chest", equipmentType: "DUMBBELL", trainingType: "STRENGTH", loggingMode: "WEIGHT_REPS" },
  ] });
  render(<WorkoutLibrary />);
  expect(await screen.findByText("Dumbbell Press")).toBeTruthy();

  mockList.mockImplementation(() => new Promise(() => {}));
  fireEvent.press(screen.getByText("Cardio"));
  expect(screen.queryByText("Dumbbell Press")).toBeNull();
  expect(screen.getByText("Explore the library (1)")).toBeTruthy();
  expect(screen.getByText("Select an exercise to start")).toBeTruthy();
  expect(screen.queryByText("Finding your exercises…")).toBeNull();
});

it("uses the latest category when switching quickly", async () => {
  mockUseAuth.mockReturnValue({ user: { username: "sam" } });
  mockList.mockReset();
  mockList.mockResolvedValue({ totalPages: 1, totalElements: 0, content: [] });
  render(<WorkoutLibrary />);
  expect(await screen.findByText("Explore the library (0)")).toBeTruthy();
  fireEvent.press(screen.getByText("Strength"));
  fireEvent.press(screen.getByText("Cardio"));
  await waitFor(() => expect(mockList).toHaveBeenLastCalledWith(expect.objectContaining({ trainingType: "CARDIO" })));
  expect(mockList.mock.calls.some(([params]) => params.trainingType === "STRENGTH")).toBe(false);
});
