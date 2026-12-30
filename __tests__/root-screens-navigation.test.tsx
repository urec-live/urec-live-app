import React, { useState } from "react";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { Pressable, Text, View } from "react-native";
import { router, usePathname } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor, type MockContextConfig } from "expo-router/testing-library";
import RootLayout from "@/app/_layout";
import * as TabLayout from "@/app/(tabs)/_layout";
import * as WorkoutLayout from "@/app/(tabs)/(workout)/_layout";
import * as WorkoutPagesLayout from "@/app/(tabs)/(workout)/workout/_layout";
import * as ProfileLayout from "@/app/(tabs)/(profile)/_layout";
import * as ProfilePagesLayout from "@/app/(tabs)/(profile)/profile/_layout";
import * as AuthLayout from "@/app/(tabs)/(profile)/(auth)/_layout";
import * as WorkoutSplitLayout from "@/app/(tabs)/(workout)/workout-splits/_layout";
import * as ProfileSplitLayout from "@/app/(tabs)/(profile)/workout-splits/_layout";
import * as OnboardingLayout from "@/app/onboarding/_layout";

// Exercise the real root and tab stacks: onboarding covers tabs; split screens keep them available.
let mockUser: { username: string } | null = null;
let mockGym: { id: number; name: string } | null = null;
const passThrough = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
jest.mock("@/contexts/AuthContext", () => ({ AuthProvider: passThrough, useAuth: () => ({ loading: false, user: mockUser }) }));
jest.mock("@/contexts/GymContext", () => ({ GymProvider: passThrough, useGym: () => ({ gym: mockGym, loading: false }) }));
jest.mock("@/contexts/DisplayProvider", () => ({ DisplayProvider: passThrough }));
jest.mock("@/contexts/WorkoutContext", () => ({ WorkoutProvider: passThrough }));
jest.mock("@/contexts/PlanContext", () => ({ PlanProvider: passThrough }));
jest.mock("@/contexts/HelpRequestContext", () => ({ HelpRequestProvider: passThrough }));
jest.mock("@/hooks/useLiveMachineUpdates", () => ({ useLiveMachineUpdates: () => {} }));
jest.mock("@/components/BackendUnreachableNotice", () => () => null);
jest.mock("@/components/HelpRequestBanner", () => () => null);
jest.mock("@/components/DailyWorkoutSummary", () => () => null);
jest.mock("@/components/ActiveExerciseTracker", () => () => null);
jest.mock("@/components/AssistantWorkoutPublisher", () => () => null);
jest.mock("@/components/WorkoutNudgeListener", () => () => null);
jest.mock("@/components/profile/GuestBackup", () => ({ GuestBackupWorker: () => null }));
jest.mock("@/components/matt/MattAvatar", () => ({ MattAvatar: () => null }));
jest.mock("@/hooks/use-color-scheme", () => ({ useColorScheme: () => "light" }));
jest.mock("@/utils/exerciseCatalogPreview", () => ({ exerciseCatalogPreviewEnabled: false }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("expo-blur", () => ({ BlurView: () => null }));
jest.mock("expo-status-bar", () => ({ StatusBar: () => null }));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"));

function Page() {
  return <Text>{`Screen ${usePathname()}`}</Text>;
}
// Stands in for the sign-up form: what's typed has to survive the trip to onboarding and back
function Login() {
  const [filled, setFilled] = useState(false);
  return <View>
    <Text>{filled ? "Form filled" : "Form empty"}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Fill form" onPress={() => setFilled(true)} />
  </View>;
}
const routes: Record<string, unknown> = {};
function addRoutes(directory: string, prefix = "") {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const key = prefix + entry.name;
    if (entry.isDirectory()) addRoutes(join(directory, entry.name), key + "/");
    else if (entry.name.endsWith(".tsx")) routes[key.slice(0, -4)] = Page;
  }
}
addRoutes(join(process.cwd(), "app"));
Object.assign(routes, {
  _layout: RootLayout,
  "(tabs)/_layout": TabLayout,
  "(tabs)/(workout)/_layout": WorkoutLayout,
  "(tabs)/(workout)/workout/_layout": WorkoutPagesLayout,
  "(tabs)/(profile)/_layout": ProfileLayout,
  "(tabs)/(profile)/profile/_layout": ProfilePagesLayout,
  "(tabs)/(profile)/(auth)/_layout": AuthLayout,
  "(tabs)/(profile)/(auth)/login": Login,
  "onboarding/_layout": OnboardingLayout,
  "(tabs)/(workout)/workout-splits/_layout": WorkoutSplitLayout,
  "(tabs)/(profile)/workout-splits/_layout": ProfileSplitLayout,
});
const start = (initialUrl: string) => renderRouter(routes as MockContextConfig, { initialUrl });
type Result = ReturnType<typeof start>;
const go = async (move: () => void) => { await act(async () => move()); };
async function expectAt(result: Result, pathname: string, segments: string[]) {
  await waitFor(() => expect(result.getPathname()).toBe(pathname));
  expect(result.getSegments().slice(0, segments.length)).toEqual(segments);
}
const rootRoutes = (result: Result) => result.getRouterState()!.routes[0].state!.routes.map((route) => route.name);

beforeEach(() => { mockUser = { username: "sam" }; mockGym = null; });

it("opens Workout Splits from Settings and comes back to Settings", async () => {
  const result = start("/profile/settings");
  await go(() => router.push("/(tabs)/(profile)/workout-splits"));
  await expectAt(result, "/workout-splits", ["(tabs)", "(profile)", "workout-splits"]);
  expect(screen.getByText("Workout")).toBeTruthy();
  expect(screen.getByText("Profile")).toBeTruthy();
  await go(() => router.back());
  await expectAt(result, "/profile/settings", ["(tabs)", "(profile)"]);
});

it("opens one split's plan from Workout Splits and comes back to the list", async () => {
  const result = start("/profile/settings");
  await go(() => router.push("/(tabs)/(profile)/workout-splits"));
  await go(() => router.push({ pathname: "/(tabs)/(profile)/workout-splits/[id]", params: { id: "2" } }));
  await expectAt(result, "/workout-splits/2", ["(tabs)", "(profile)", "workout-splits", "[id]"]);
  expect(screen.getByText("Workout")).toBeTruthy();
  expect(screen.getByText("Profile")).toBeTruthy();
  await go(() => router.back());
  await expectAt(result, "/workout-splits", ["(tabs)", "(profile)", "workout-splits"]);
  expect(screen.getByText("Workout")).toBeTruthy();
  expect(screen.getByText("Profile")).toBeTruthy();
  await go(() => router.back());
  await expectAt(result, "/profile/settings", ["(tabs)", "(profile)"]);
});

it.each(["/profile/plan", "/profile/sessions"] as const)("opens %s from Settings and comes back to Settings", async (page) => {
  const result = start("/profile");
  await go(() => router.push("/profile/settings"));
  await go(() => router.push(page));
  await expectAt(result, page, ["(tabs)", "(profile)"]);
  await go(() => router.back());
  await expectAt(result, "/profile/settings", ["(tabs)", "(profile)"]);
});

it("opens a guest's workout plan from Profile and comes back to Profile", async () => {
  mockUser = null;
  const result = start("/profile");
  await go(() => router.push("/profile/plan"));
  await expectAt(result, "/profile/plan", ["(tabs)", "(profile)"]);
  await go(() => router.back());
  await expectAt(result, "/profile", ["(tabs)", "(profile)"]);
});

it("opens Workout Splits from Today's workout, and Finalize then Back returns to the workout", async () => {
  const result = start("/workout");
  await go(() => router.push("/workout-session"));
  await expectAt(result, "/workout-session", ["(tabs)", "(workout)"]);
  await go(() => router.push("/(tabs)/(workout)/workout-splits"));
  await go(() => router.push("/(tabs)/(workout)/workout-splits/new"));
  await go(() => router.push({ pathname: "/(tabs)/(workout)/workout-splits/draft", params: { split: "ppl" } }));
  await expectAt(result, "/workout-splits/draft", ["(tabs)", "(workout)", "workout-splits"]);
  expect(screen.getByText("Workout")).toBeTruthy();
  expect(screen.getByText("Profile")).toBeTruthy();
  await go(() => router.dismissTo("/(tabs)/(workout)/workout-splits"));
  await expectAt(result, "/workout-splits", ["(tabs)", "(workout)", "workout-splits"]);
  expect(screen.getByText("Workout")).toBeTruthy();
  expect(screen.getByText("Profile")).toBeTruthy();
  await go(() => router.back());
  await expectAt(result, "/workout-session", ["(tabs)", "(workout)"]);
});

it("keeps Workout Splits for members", async () => {
  mockUser = null;
  const result = start("/workout");
  await go(() => router.push("/(tabs)/(workout)/workout-splits"));
  expect(result.getPathname()).not.toBe("/workout-splits");
  await go(() => router.push({ pathname: "/(tabs)/(workout)/workout-splits/[id]", params: { id: "2" } }));
  expect(result.getPathname()).not.toBe("/workout-splits/2");
});

it.each([
  ["Back on the goals page", ["/onboarding/goals"], () => router.back()],
  ["Change sign-up details", ["/onboarding/goals", "/onboarding/experience", "/onboarding/about-you"], () => router.dismissTo("/login")],
] as const)("returns to the filled sign-up form: %s", async (_name, pages, leave) => {
  mockUser = null;
  const result = start("/login");
  fireEvent.press(screen.getByRole("button", { name: "Fill form" }));
  for (const page of pages) await go(() => router.push(page));
  await expectAt(result, pages[pages.length - 1], ["onboarding"]);
  await go(leave);
  await expectAt(result, "/login", ["(tabs)", "(profile)"]);
  expect(screen.getByText("Form filled")).toBeTruthy();
});

it("finishes onboarding on the Workout tab, with the account created and UREC connected on the way", async () => {
  mockUser = null;
  const result = start("/login");
  for (const page of ["/onboarding/goals", "/onboarding/experience", "/onboarding/about-you"] as const) await go(() => router.push(page));
  // Page 3 creates the account and replaces itself with page 4
  mockUser = { username: "sam" };
  await go(() => router.replace("/onboarding/training-mode"));
  await expectAt(result, "/onboarding/training-mode", ["onboarding"]);
  // Page 4 connects the gym, which gives the root Stack a new key
  mockGym = { id: 7, name: "UREC" };
  await go(() => router.push("/onboarding/split"));
  await expectAt(result, "/onboarding/split", ["onboarding"]);
  await go(() => router.push({ pathname: "/onboarding/weekly-draft", params: { split: "ppl" } }));
  await go(() => router.dismissTo("/workout"));
  await expectAt(result, "/workout", ["(tabs)", "(workout)"]);
  // One tabs navigator, and nothing of onboarding left to go back to
  expect(rootRoutes(result)).toEqual(["(tabs)"]);
});
