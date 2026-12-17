import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import OnboardingGoals from "@/app/onboarding/goals";
import OnboardingExperience from "@/app/onboarding/experience";
import OnboardingAboutYou from "@/app/onboarding/about-you";
import { readMeasurements } from "@/services/bodyMeasurements";
import { readOnboardingAnswers } from "@/services/onboarding";
import { clearCache } from "@/services/resourceCache";

jest.mock("@react-native-async-storage/async-storage", () => jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"));

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "sam", email: "sam@example.com" } }) }));

beforeEach(async () => { await clearCache(); await AsyncStorage.clear(); jest.clearAllMocks(); mockParams = {}; });

it("puts Next above Back and marks the current page dot", () => {
  render(<OnboardingGoals />);
  const labels = screen.UNSAFE_root.findAll((node: { type: unknown; props: { children?: unknown } }) => typeof node.type === "string" && (node.props.children === "Next" || node.props.children === "Back"))
    .map((node: { props: { children?: unknown } }) => node.props.children);
  expect(labels).toEqual(["Next", "Back"]);
  expect(screen.getAllByTestId(/onboarding-dot/)).toHaveLength(3);
  expect(screen.getAllByTestId("onboarding-dot-current")).toHaveLength(1);
  expect(screen.getByLabelText("Page 1 of 3")).toBeTruthy();
});

it("goals page needs a choice for Next and has a Back that leaves for the app", () => {
  render(<OnboardingGoals />);
  fireEvent.press(screen.getByText("Next"));
  expect(mockRouter.push).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole("radio", { name: "Build strength" }));
  fireEvent.press(screen.getByText("Next"));
  expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/onboarding/experience", params: { goal: "Build strength" } });
  fireEvent.press(screen.getByText("Back"));
  expect(mockRouter.replace).toHaveBeenCalledWith("/(tabs)");
});

it("experience page carries the goal forward and goes back", () => {
  mockParams = { goal: "Lose weight" };
  render(<OnboardingExperience />);
  expect(screen.getByLabelText("Page 2 of 3")).toBeTruthy();
  fireEvent.press(screen.getByRole("radio", { name: "Experienced" }));
  fireEvent.press(screen.getByText("Next"));
  expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/onboarding/about-you", params: { goal: "Lose weight", experience: "Experienced" } });
  fireEvent.press(screen.getByText("Back"));
  expect(mockRouter.back).toHaveBeenCalled();
});

it("about-you page can be finished with everything blank", async () => {
  mockParams = { goal: "Lose weight", experience: "Experienced" };
  render(<OnboardingAboutYou />);
  expect(screen.getByLabelText("Page 3 of 3")).toBeTruthy();
  fireEvent.press(screen.getByText("Finish"));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/(tabs)"));
  expect(await readOnboardingAnswers("sam")).toEqual({ goal: "Lose weight", experience: "Experienced" });
  expect(await readMeasurements("sam")).toMatchObject({ weightKg: null, heightCm: null, gender: null, ageYears: null });
});

it("about-you page saves what was filled in and rejects impossible values", async () => {
  render(<OnboardingAboutYou />);
  fireEvent.press(screen.getByRole("radio", { name: "Woman" }));
  fireEvent.changeText(screen.getByLabelText("Age in years"), "9");
  fireEvent.press(screen.getByText("Finish"));
  await screen.findByText(/Enter your age in whole years/);
  expect(mockRouter.replace).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText("Age in years"), "21");
  fireEvent.changeText(screen.getByLabelText("Height in cm"), "170");
  fireEvent.press(screen.getByText("Finish"));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/(tabs)"));
  expect(await readMeasurements("sam")).toMatchObject({ heightCm: 170, weightKg: null, gender: "Woman", ageYears: 21 });
});
