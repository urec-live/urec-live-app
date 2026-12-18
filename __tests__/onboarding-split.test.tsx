import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { BackHandler } from "react-native";
import OnboardingSplit from "@/app/onboarding/split";
import OnboardingTrainingMode from "@/app/onboarding/training-mode";
import { findUrecGym, gymAPI } from "@/services/gymAPI";
import { buildWeeklyDraft, searchSplits, SPLITS } from "@/services/splits";
import type { Exercise } from "@/services/exerciseAPI";

const mockRouter = { push: jest.fn(), dismissTo: jest.fn(), back: jest.fn() };
const mockChangeGym = jest.fn();
let mockGym: { id: number; name: string } | null = null;
jest.mock("expo-router", () => ({
  useRouter: () => mockRouter,
    useFocusEffect: (effect: () => void) => jest.requireActual("react").useEffect(effect, [effect]),
}));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "sam" } }) }));
jest.mock("@/contexts/GymContext", () => ({ useGym: () => ({ gym: mockGym, changeGym: mockChangeGym }) }));
jest.mock("@/services/authAPI", () => ({ __esModule: true, default: {} }));
jest.mock("@/services/gymAPI", () => ({ ...jest.requireActual("@/services/gymAPI"), gymAPI: { list: jest.fn() } }));

beforeEach(() => { jest.clearAllMocks(); mockGym = null; });

it("recommends Push Pull Legs, ends with Custom Split, and shows Skip", () => {
  render(<OnboardingSplit />);
  const options = screen.getAllByRole("radio");
  expect(options).toHaveLength(6);
  expect(within(options[0]).getByText("Push Pull Legs")).toBeTruthy();
  expect(within(options[0]).getByText("Recommended")).toBeTruthy();
  expect(options[0].props.accessibilityState.selected).toBe(true);
  expect(within(options[5]).getByText("Custom Split")).toBeTruthy();
  expect(screen.getByLabelText("Page 5 of 5")).toBeTruthy();
  expect(screen.getByText("Skip")).toBeTruthy();
  fireEvent.press(screen.getByText("Back"));
  expect(mockRouter.back).toHaveBeenCalled();
});

it("search narrows the list, also by nicknames like PPL", () => {
  render(<OnboardingSplit />);
  const search = screen.getByLabelText("Search splits");
  fireEvent.changeText(search, "upper");
  expect(screen.getAllByRole("radio")).toHaveLength(1);
  expect(screen.getByText("Upper Lower")).toBeTruthy();
  fireEvent.changeText(search, " PPL ");
  expect(screen.getAllByRole("radio")).toHaveLength(1);
  expect(screen.getByText("Push Pull Legs")).toBeTruthy();
  fireEvent.changeText(search, "yoga");
  expect(screen.queryAllByRole("radio")).toHaveLength(0);
  expect(screen.getByText("No splits match “yoga”.")).toBeTruthy();
  fireEvent.changeText(search, "");
  expect(screen.getAllByRole("radio")).toHaveLength(6);
});

it("opens the weekly draft for the selected split and lets Skip exit to Workout", () => {
  render(<OnboardingSplit />);
  fireEvent.press(screen.getByRole("radio", { name: /Full Body/ }));
  fireEvent.press(screen.getByText("Next"));
  expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/onboarding/weekly-draft", params: { split: "full-body" } });
  fireEvent.press(screen.getByText("Skip"));
  expect(mockRouter.dismissTo).toHaveBeenCalledWith("/workout");
});

it("Android's back button on How will you train skips instead of returning to the sign-up steps", () => {
  const listen = jest.spyOn(BackHandler, "addEventListener");
  render(<OnboardingTrainingMode />);
  const onBack = listen.mock.calls[listen.mock.calls.length - 1][1] as () => boolean;
  expect(onBack()).toBe(true);
  expect(mockRouter.dismissTo).toHaveBeenCalledWith("/workout");
  listen.mockRestore();
});

it("offers Independent and UREC (no gym list), as page 4 with Skip and no Back", async () => {
  render(<OnboardingTrainingMode />);
  expect(screen.getByLabelText("Page 4 of 5")).toBeTruthy();
  expect(screen.getAllByRole("radio").map(option => within(option).getAllByText(/./)[0].props.children))
    .toEqual(["Independent training", "UREC"]);
  expect(screen.queryByText(/Choose a gym/)).toBeNull();
  expect(screen.queryByText("Back")).toBeNull();
  expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  fireEvent.press(screen.getByText("Skip"));
  expect(mockRouter.dismissTo).toHaveBeenCalledWith("/workout");
});

it("Independent training goes on to the split page without touching gyms", async () => {
  render(<OnboardingTrainingMode />);
  fireEvent.press(screen.getByRole("radio", { name: /Independent training/ }));
  fireEvent.press(screen.getByText("Next"));
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/onboarding/split"));
  expect(gymAPI.list).not.toHaveBeenCalled();
  expect(mockChangeGym).not.toHaveBeenCalled();
});

it("UREC connects to the UREC gym straight away, then opens the split page", async () => {
  jest.mocked(gymAPI.list).mockResolvedValue([{ id: 3, name: "Other" }, { id: 8, name: "UREC" }]);
  mockChangeGym.mockResolvedValue(undefined);
  render(<OnboardingTrainingMode />);
  fireEvent.press(screen.getByRole("radio", { name: /UREC/ }));
  fireEvent.press(screen.getByText("Next"));
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/onboarding/split"));
  expect(mockChangeGym).toHaveBeenCalledWith(8);
});

it("UREC shows an error and stays put when it can't connect", async () => {
  jest.mocked(gymAPI.list).mockRejectedValue(new Error("Offline"));
  render(<OnboardingTrainingMode />);
  fireEvent.press(screen.getByRole("radio", { name: /UREC/ }));
  fireEvent.press(screen.getByText("Next"));
  expect(await screen.findByText(/Couldn’t connect to UREC/)).toBeTruthy();
  expect(mockRouter.push).not.toHaveBeenCalled();
  expect(mockChangeGym).not.toHaveBeenCalled();
});

it("choosing Independent after coming back from UREC disconnects the gym", async () => {
  mockGym = { id: 8, name: "UREC" };
  mockChangeGym.mockResolvedValue(undefined);
  render(<OnboardingTrainingMode />);
  fireEvent.press(screen.getByRole("radio", { name: /Independent training/ }));
  fireEvent.press(screen.getByText("Next"));
  await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith("/onboarding/split"));
  expect(mockChangeGym).toHaveBeenCalledWith(null);
});

it("finds the UREC gym by name, or the only gym", () => {
  expect(findUrecGym([{ id: 1, name: "North" }, { id: 2, name: " urec " }])?.id).toBe(2);
  expect(findUrecGym([{ id: 5, name: "University Recreation" }])?.id).toBe(5);
  expect(findUrecGym([{ id: 1, name: "North" }, { id: 2, name: "South" }])).toBeUndefined();
});

it("uses real catalog IDs and distinct training days, with Custom Split starting blank", () => {
  const exercises = ["Decline Push Up", "Bench Press", "Chest Fly", "Machine Shoulder Press", "Shoulder Press",
    "Cable Lateral Raise", "Tricep Pushdown", "Tricep Dips", "One Arm Dumbbell Row", "Lat Pulldown", "Dumbbell Curl",
    "Goblet Squat", "Dumbbell Romanian Deadlift", "Bodyweight Calf Raise"];
  const catalog = exercises.map((name, index) => ({ name, id: index + 1 }) as Exercise);
  const plan = buildWeeklyDraft(SPLITS[0], catalog);
  expect(plan.days.map(day => [day.dayOfWeek, day.label, day.items.map(item => item.exerciseId)])).toEqual([
    [1, "Push", [1, 2, 3, 4, 5, 6, 7, 8]], [3, "Pull", [9, 10, 11]], [5, "Legs", [12, 13, 14]],
  ]);
  expect(plan.days[0].items.map(item => item.plannedSets)).toEqual([3, 3, 2, 3, 3, 3, 3, 2]);
  expect(buildWeeklyDraft(SPLITS[5], catalog)).toEqual({ name: "Custom Split", days: [] });
});

it("keeps the split list in the order asked for", () => {
  expect(SPLITS.map(split => split.name)).toEqual(["Push Pull Legs", "Full Body", "Upper Lower", "Push Pull", "Bro Split", "Custom Split"]);
  expect(searchSplits("  bro ").map(split => split.name)).toEqual(["Bro Split"]);
});
