import React from "react";
import { render, screen } from "@testing-library/react-native";
import WorkoutLibrary from "@/app/(tabs)/workout/library";

const mockList = jest.fn();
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
