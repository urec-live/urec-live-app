import { mockMeasurementRequests } from "@/__mocks__/measurementRequests";
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import OnboardingGoals from "@/app/onboarding/goals";
import OnboardingExperience from "@/app/onboarding/experience";
import OnboardingAboutYou from "@/app/onboarding/about-you";
import { readMeasurements } from "@/services/bodyMeasurements";
import { readOnboardingAnswers } from "@/services/onboarding";
import { clearCache } from "@/services/resourceCache";
import { clearPendingSignUp, getPendingSignUp, setPendingSignUp } from "@/services/pendingSignUp";
import { AxiosError, AxiosHeaders } from "axios";

jest.mock("@react-native-async-storage/async-storage", () => jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"));

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissTo: jest.fn() };
let mockParams: Record<string, string> = {};
jest.mock("expo-router", () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));
const mockSignUp = jest.fn();
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ signUp: mockSignUp }) }));
// Weight and height are saved on the server
jest.mock("@/services/authAPI", () => ({ __esModule: true, default: { get: jest.fn(), put: jest.fn() } }));

const DETAILS = { username: "sam", email: "sam@example.com", password: "secret" };
const answered = (status: number, data: unknown = {}) =>
  new AxiosError(`Request failed with status code ${status}`, "ERR_BAD_REQUEST", { headers: new AxiosHeaders() }, null,
    { status, statusText: "", data, headers: {}, config: { headers: new AxiosHeaders() } });

beforeEach(async () => {
  await clearCache(); await AsyncStorage.clear(); jest.clearAllMocks(); mockMeasurementRequests();
  mockParams = {}; mockSignUp.mockResolvedValue(undefined); setPendingSignUp(DETAILS);
});

it("puts Next above Back and marks the current page dot", () => {
  render(<OnboardingGoals />);
  const labels = screen.UNSAFE_root.findAll((node: { type: unknown; props: { children?: unknown } }) => typeof node.type === "string" && (node.props.children === "Next" || node.props.children === "Back"))
    .map((node: { props: { children?: unknown } }) => node.props.children);
  expect(labels).toEqual(["Next", "Back"]);
  expect(screen.getAllByTestId(/onboarding-dot/)).toHaveLength(5);
  expect(screen.getAllByTestId("onboarding-dot-current")).toHaveLength(1);
  expect(screen.getByLabelText("Page 1 of 5")).toBeTruthy();
});

it("goals page is optional, and its Back returns to the sign-up form", () => {
  render(<OnboardingGoals />);
  expect(screen.getByText("Optional. Pick one, or tap Next to skip.")).toBeTruthy();
  // Nothing picked: Next still works and carries no goal
  expect(screen.getByRole("button", { name: "Next" })).not.toBeDisabled();
  fireEvent.press(screen.getByText("Next"));
  expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: "/onboarding/experience", params: { goal: "" } });
  fireEvent.press(screen.getByRole("radio", { name: "Build strength" }));
  fireEvent.press(screen.getByText("Next"));
  expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: "/onboarding/experience", params: { goal: "Build strength" } });
  // Tapping the picked answer again clears it
  fireEvent.press(screen.getByRole("radio", { name: "Build strength" }));
  fireEvent.press(screen.getByText("Next"));
  expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: "/onboarding/experience", params: { goal: "" } });
  fireEvent.press(screen.getByText("Back"));
  expect(mockRouter.back).toHaveBeenCalled();
  expect(mockRouter.replace).not.toHaveBeenCalled();
});

it("experience page carries the goal forward and goes back", () => {
  mockParams = { goal: "Lose weight" };
  render(<OnboardingExperience />);
  expect(screen.getByLabelText("Page 2 of 5")).toBeTruthy();
  expect(screen.getByText("Optional. Pick one, or tap Next to skip.")).toBeTruthy();
  fireEvent.press(screen.getByRole("radio", { name: "Experienced" }));
  fireEvent.press(screen.getByText("Next"));
  expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/onboarding/about-you", params: { goal: "Lose weight", experience: "Experienced" } });
  fireEvent.press(screen.getByText("Back"));
  expect(mockRouter.back).toHaveBeenCalled();
});

it("about-you page creates the account on Next, even with everything blank", async () => {
  mockParams = { goal: "Lose weight", experience: "Experienced" };
  render(<OnboardingAboutYou />);
  expect(screen.getByLabelText("Page 3 of 5")).toBeTruthy();
  fireEvent.press(screen.getByText("Next"));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/onboarding/training-mode"));
  expect(mockSignUp).toHaveBeenCalledWith("sam", "sam@example.com", "secret");
  expect(getPendingSignUp()).toBeNull();
  expect(await readOnboardingAnswers("sam")).toEqual({ goal: "Lose weight", experience: "Experienced" });
  expect(await readMeasurements("sam")).toMatchObject({ weightKg: null, heightCm: null, gender: null, ageYears: null });
});

it("experience page is optional: Next works with nothing picked", () => {
  mockParams = { goal: "" };
  render(<OnboardingExperience />);
  expect(screen.getByRole("button", { name: "Next" })).not.toBeDisabled();
  fireEvent.press(screen.getByText("Next"));
  expect(mockRouter.push).toHaveBeenCalledWith({ pathname: "/onboarding/about-you", params: { goal: "", experience: "" } });
});

it("about-you page saves no goal or experience when both pages were skipped", async () => {
  mockParams = { goal: "", experience: "" };
  render(<OnboardingAboutYou />);
  fireEvent.press(screen.getByText("Next"));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/onboarding/training-mode"));
  expect(await readOnboardingAnswers("sam")).toEqual({ goal: null, experience: null });
});

it("about-you page saves what was filled in and rejects impossible values", async () => {
  render(<OnboardingAboutYou />);
  fireEvent.press(screen.getByRole("radio", { name: "Woman" }));
  fireEvent.changeText(screen.getByLabelText("Age in years"), "9");
  fireEvent.press(screen.getByText("Next"));
  await screen.findByText(/Enter your age in whole years/);
  expect(mockRouter.replace).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText("Age in years"), "21");
  fireEvent.changeText(screen.getByLabelText("Height in cm"), "170");
  fireEvent.press(screen.getByText("Next"));
  await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith("/onboarding/training-mode"));
  expect(await readMeasurements("sam")).toMatchObject({ heightCm: 170, weightKg: null, gender: "Woman", ageYears: 21 });
});

it("about-you page shows the server's reason and links back to the sign-up form", async () => {
  mockSignUp.mockRejectedValue(answered(400, { error: "Username is already taken" }));
  render(<OnboardingAboutYou />);
  fireEvent.press(screen.getByText("Next"));
  expect(await screen.findByText("Username is already taken")).toBeTruthy();
  expect(mockRouter.replace).not.toHaveBeenCalled();
  expect(getPendingSignUp()).toEqual(DETAILS);
  fireEvent.press(screen.getByText("Change sign-up details"));
  expect(mockRouter.dismissTo).toHaveBeenCalledWith("/login");
});

it("about-you page says when the server can't be reached", async () => {
  mockSignUp.mockRejectedValue(answered(503));
  render(<OnboardingAboutYou />);
  fireEvent.press(screen.getByText("Next"));
  expect(await screen.findByText("UREC Live isn't responding right now. Try again in a minute.")).toBeTruthy();
  expect(screen.queryByText("Change sign-up details")).toBeNull();
});

it("about-you page asks to sign up again when the form's details were lost", async () => {
  clearPendingSignUp();
  render(<OnboardingAboutYou />);
  fireEvent.press(screen.getByText("Next"));
  expect(await screen.findByText(/Your sign-up details were cleared/)).toBeTruthy();
  expect(mockSignUp).not.toHaveBeenCalled();
});
