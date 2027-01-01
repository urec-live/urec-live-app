import { useMachineDetailPathname, useMachineExercisePathname } from "@/components/navigation/exercise-navigation-context";
import React from "react";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { Pressable, Text, View } from "react-native";
import { router, Stack, usePathname } from "expo-router";
import { fireEvent, renderRouter, screen, waitFor, type MockContextConfig } from "expo-router/testing-library";
import TabIndex from "@/app/(tabs)/index";
import * as TabLayout from "@/app/(tabs)/_layout";
import * as EquipmentLayout from "@/app/(tabs)/(equipment)/_layout";
import * as WorkoutLayout from "@/app/(tabs)/(workout)/_layout";
import * as WorkoutPagesLayout from "@/app/(tabs)/(workout)/workout/_layout";
import * as HistoryLayout from "@/app/(tabs)/(history)/_layout";
import * as LeagueLayout from "@/app/(tabs)/(league)/_layout";
import * as AiLayout from "@/app/(tabs)/(ai)/_layout";
import * as ProfileLayout from "@/app/(tabs)/(profile)/_layout";
import * as ProfilePagesLayout from "@/app/(tabs)/(profile)/profile/_layout";
import * as AuthLayout from "@/app/(tabs)/(profile)/(auth)/_layout";
import * as WorkoutSplitLayout from "@/app/(tabs)/(workout)/workout-splits/_layout";
import * as ProfileSplitLayout from "@/app/(tabs)/(profile)/workout-splits/_layout";
import EquipmentActionSheet from "@/components/equipment/EquipmentActionSheet";

let mockUser: { username: string } | null = { username: "sam" };
let mockGym: { id: number; name: string } | null = { id: 7, name: "UREC" };
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ loading: false, user: mockUser }) }));
jest.mock("@/contexts/GymContext", () => ({ useGym: () => ({ gym: mockGym, loading: false }) }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@/components/matt/MattAvatar", () => ({ MattAvatar: () => null }));
jest.mock("expo-blur", () => ({ BlurView: () => null }));
jest.mock("@/utils/exerciseCatalogPreview", () => ({ exerciseCatalogPreviewEnabled: false }));

function Root() {
  return <Stack screenOptions={{ headerShown: false }}><Stack.Screen name="(tabs)" /></Stack>;
}
import { useMachineActionPathnames } from "@/components/navigation/exercise-navigation-context";

function FixtureScreen() {
  const actionPaths = useMachineActionPathnames();
  const pathname = usePathname();
  const machinePathname = useMachineDetailPathname();
  const machineExercisePathname = useMachineExercisePathname();
  const content = <View>
    <Text>{`Screen ${pathname}`}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Open equipment in current tab" onPress={() => router.push({ pathname: machinePathname, params: { id: 12 } })}><Text>Current tab equipment</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Open linked machine exercise" onPress={() => router.push({ pathname: machineExercisePathname, params: { id: 3 } })}><Text>Linked exercise</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Open machine" onPress={() => router.push({ pathname: "/machine/[id]", params: { id: 12 } })}><Text>Machine</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Open equipment exercise" onPress={() => router.push({ pathname: "/(tabs)/(equipment)/exercise/[id]", params: { id: 3 } })}><Text>Exercise</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Open workout exercise" onPress={() => router.push({ pathname: "/(tabs)/(workout)/exercise/[id]", params: { id: 3 } })}><Text>Workout exercise</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Explore AI exercise" onPress={() => router.push({ pathname: "/(tabs)/(ai)/explore/exercise/[id]", params: { id: 3 } })}><Text>AI exercise</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Explore AI equipment" onPress={() => router.push({ pathname: "/(tabs)/(ai)/explore/machine/[id]", params: { id: 12 } })}><Text>AI equipment</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Call staff" onPress={() => router.push(actionPaths.help)}><Text>Help</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Watch demo" onPress={() => router.push(actionPaths.demo)}><Text>Demo</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Report problem" onPress={() => router.push(actionPaths.report)}><Text>Report</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Open profile settings" onPress={() => router.push("/profile/settings")}><Text>Settings</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Open workout gym" onPress={() => router.push("/(tabs)/(workout)/settings/gym")}><Text>Gym</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Open profile gym" onPress={() => router.push("/(tabs)/(profile)/settings/gym")}><Text>Profile gym</Text></Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => router.back()}><Text>Back</Text></Pressable>
  </View>;
  return pathname === "/help-request" || pathname === "/report-issue"
    ? <EquipmentActionSheet label={pathname === "/help-request" ? "help request" : "report a problem"}>{content}</EquipmentActionSheet>
    : content;
}
// Use the actual route inventory and layout modules. Only leaf data/UI is stubbed.
const routes: Record<string, unknown> = {};
function addRoutes(directory: string, prefix = "") {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const key = prefix + entry.name;
    if (entry.isDirectory()) addRoutes(join(directory, entry.name), key + "/");
    else if (entry.name.endsWith(".tsx")) routes[key.slice(0, -4)] = FixtureScreen;
  }
}
addRoutes(join(process.cwd(), "app"));
Object.assign(routes, {
  _layout: Root,
  "(tabs)/_layout": TabLayout,
  "(tabs)/(workout)/workout-splits/_layout": WorkoutSplitLayout,
  "(tabs)/(profile)/workout-splits/_layout": ProfileSplitLayout,
  "(tabs)/index": TabIndex,
  "(tabs)/(equipment)/_layout": EquipmentLayout,
  "(tabs)/(workout)/_layout": WorkoutLayout,
  "(tabs)/(workout)/workout/_layout": WorkoutPagesLayout,
  "(tabs)/(history)/_layout": HistoryLayout,
  "(tabs)/(league)/_layout": LeagueLayout,
  "(tabs)/(ai)/_layout": AiLayout,
  "(tabs)/(profile)/_layout": ProfileLayout,
  "(tabs)/(profile)/profile/_layout": ProfilePagesLayout,
  "(tabs)/(profile)/(auth)/_layout": AuthLayout,
});
const start = (initialUrl: string) => renderRouter(routes as MockContextConfig, { initialUrl });
function activeTab(state: ReturnType<ReturnType<typeof start>["getRouterState"]>): string | undefined {
  if (!state) return undefined;
  const route = state.routes[state.index ?? 0];
  return state.type === "tab" ? route.name : activeTab(route.state);
}
async function expectTab(result: ReturnType<typeof start>, tab: string) {
  // Assert the native navigator's selected route. UIKit mounts lazy destination
  // screens on-device; Jest does not perform that native attachment.
  await waitFor(() => expect(activeTab(result.getRouterState())).toBe(`(${tab})`));
  expect(screen.getByText("Workout")).toBeTruthy();
  expect(screen.getByText("Profile")).toBeTruthy();
}
async function expectPath(result: ReturnType<typeof start>, pathname: string, tab: string) {
  await waitFor(() => expect(result.getPathname()).toBe(pathname));
  expect(result.getSegments().slice(0, 2)).toEqual(["(tabs)", `(${tab})`]);
  expect(screen.getByText("Workout")).toBeTruthy();
  expect(screen.getByText("Profile")).toBeTruthy();
}
const press = (name: string) => fireEvent.press(screen.getByRole("button", { name }));
beforeEach(() => { mockUser = { username: "sam" }; mockGym = { id: 7, name: "UREC" }; });

it("switches all five native tabs with no separate navigation bar", async () => {
  const result = start("/workout");
  for (const tab of ["Explore", "History", "AI", "Profile", "Workout"]) {
    fireEvent.press(screen.getByText(tab));
    await expectTab(result, tab === "Explore" ? "equipment" : tab.toLowerCase());
  }
});

it("keeps machine and exercise details in Equipment and returns to the machine", async () => {
  const result = start("/equipment");
  press("Open machine");
  await expectPath(result, "/machine/12", "equipment");
  press("Open equipment exercise");
  await expectPath(result, "/exercise/3", "equipment");
  press("Go back");
  await expectPath(result, "/machine/12", "equipment");
  fireEvent.press(screen.getByText("History"));
  await expectTab(result, "history");
  fireEvent.press(screen.getByText("Explore"));
  await expectPath(result, "/machine/12", "equipment");
  fireEvent.press(screen.getByText("Explore"));
  await expectPath(result, "/equipment", "equipment");
});

it.each([["Call staff", "/help-request", "help request"], ["Report problem", "/report-issue", "report a problem"]])("keeps tabs visible during %s and closes back to the machine", async (button, path, label) => {
  const result = start("/equipment");
  press("Open machine");
  press(button);
  await expectPath(result, path, "equipment");
  press(`Close ${label}`);
  await expectPath(result, "/machine/12", "equipment");
});

it("keeps Workout exercise details in Workout", async () => {
  const result = start("/workout/library");
  press("Open workout exercise");
  await expectPath(result, "/exercise/3", "workout");
  press("Go back");
  await expectPath(result, "/workout/library", "workout");
});

it.each(["/workout/library", "/workout/equipment/3", "/workout-session"])("returns to Workout home when its tab is pressed from %s", async (path) => {
  const result = start(path);
  fireEvent.press(screen.getByText("Workout"));
  await expectPath(result, "/workout", "workout");
});

it("restores Workout details on a tab switch and returns home on a second tap", async () => {
  const result = start("/workout/library");
  press("Open workout exercise");
  await expectPath(result, "/exercise/3", "workout");
  fireEvent.press(screen.getByText("Workout"));
  await expectPath(result, "/workout", "workout");
  press("Open workout exercise");
  fireEvent.press(screen.getByText("History"));
  await expectTab(result, "history");
  fireEvent.press(screen.getByText("Workout"));
  await expectPath(result, "/exercise/3", "workout");
  fireEvent.press(screen.getByText("Workout"));
  await expectPath(result, "/workout", "workout");
});

it("restores the library from Explore and returns home when Workout is tapped again", async () => {
  const result = start("/workout/library");
  fireEvent.press(screen.getByText("Explore"));
  await expectTab(result, "equipment");
  fireEvent.press(screen.getByText("Workout"));
  await expectPath(result, "/workout/library", "workout");
  fireEvent.press(screen.getByText("Workout"));
  await expectPath(result, "/workout", "workout");
});

it("explores exercises and equipment inside AI and returns to the chat", async () => {
  const result = start("/ai");
  press("Explore AI exercise");
  await expectPath(result, "/explore/exercise/3", "ai");
  press("Go back");
  await expectPath(result, "/ai", "ai");
  press("Explore AI equipment");
  await expectPath(result, "/explore/machine/12", "ai");
  press("Go back");
  await expectPath(result, "/ai", "ai");
});

it("restores AI details on a switch and returns to chat on reselection", async () => {
  const result = start("/ai");
  press("Explore AI exercise");
  await expectPath(result, "/explore/exercise/3", "ai");
  fireEvent.press(screen.getByText("History"));
  await expectTab(result, "history");
  fireEvent.press(screen.getByText("AI"));
  await expectPath(result, "/explore/exercise/3", "ai");
  fireEvent.press(screen.getByText("AI"));
  await expectPath(result, "/ai", "ai");
});

it("restores Profile settings and resets them only when Profile is tapped again", async () => {
  const result = start("/profile/settings");
  fireEvent.press(screen.getByText("Workout"));
  await expectTab(result, "workout");
  fireEvent.press(screen.getByText("Profile"));
  await expectPath(result, "/profile/settings", "profile");
  fireEvent.press(screen.getByText("Profile"));
  await expectPath(result, "/profile", "profile");
});

it("keeps tabs reachable when a gym prerequisite is missing", async () => {
  mockGym = null;
  const result = start("/machine/12");
  expect(screen.getByText("Connect to a gym to use equipment and maps.")).toBeTruthy();
  fireEvent.press(screen.getByText("Workout"));
  await expectTab(result, "workout");
});

it("keeps guest sign-in inside Profile's stack with tabs available", async () => {
  mockUser = null;
  const result = start("/login");
  await expectPath(result, "/login", "profile");
  fireEvent.press(screen.getByText("Workout"));
  await expectTab(result, "workout");
});

it.each(["equipment", "workout", "ai"])("keeps guests out of the demo player in %s", async (tab) => {
  mockUser = null;
  const result = start(`/(tabs)/(${tab})/demo-player`);
  await waitFor(() => expect(screen.getByText("Workout")).toBeTruthy());
  expect(result.getPathname()).not.toBe("/demo-player");
});

it.each(["/workout", "/workout-session"])("returns from gym settings to %s inside Workout", async (path) => {
  const result = start(path);
  press("Open workout gym");
  await expectPath(result, "/settings/gym", "workout");
  press("Go back");
  await expectPath(result, path, "workout");
});

it("returns from gym settings to Profile when opened there", async () => {
  const result = start("/profile/settings");
  press("Open profile gym");
  await expectPath(result, "/settings/gym", "profile");
  press("Go back");
  await expectPath(result, "/profile/settings", "profile");
});


it.each(["workout", "profile"] as const)("keeps every split screen inside the %s tab", async (tab) => {
  const base = tab === "workout" ? "/(tabs)/(workout)/workout-splits" as const : "/(tabs)/(profile)/workout-splits" as const;
  const result = start(base);
  await expectPath(result, "/workout-splits", tab);
  await React.act(async () => router.push(`${base}/new`));
  await expectPath(result, "/workout-splits/new", tab);
  await React.act(async () => router.push({ pathname: `${base}/draft`, params: { split: "ppl" } }));
  await expectPath(result, "/workout-splits/draft", tab);
  await React.act(async () => router.dismissTo(base));
  await expectPath(result, "/workout-splits", tab);
  await React.act(async () => router.push({ pathname: `${base}/[id]`, params: { id: "2" } }));
  await expectPath(result, "/workout-splits/2", tab);
  fireEvent.press(screen.getByText("History"));
  await expectTab(result, "history");
});

it("keeps Workout equipment and its linked exercises inside Workout", async () => {
  const result = start("/workout");
  press("Open workout exercise");
  await expectPath(result, "/exercise/3", "workout");
  press("Open equipment in current tab");
  await expectPath(result, "/machine/12", "workout");
  press("Open linked machine exercise");
  await expectPath(result, "/exercise/3", "workout");
  press("Go back");
  await expectPath(result, "/machine/12", "workout");
  press("Go back");
  await expectPath(result, "/exercise/3", "workout");
});


it.each(["workout", "ai"])("keeps machine action sheets in %s and returns to the same machine", async (tab) => {
  const result = start(tab === "workout" ? "/workout" : "/ai");
  press(tab === "workout" ? "Open equipment in current tab" : "Explore AI equipment");
  const machinePath = tab === "workout" ? "/machine/12" : "/explore/machine/12";
  await expectPath(result, machinePath, tab);
  for (const [button, path, label] of [["Call staff", "/help-request", "help request"], ["Report problem", "/report-issue", "report a problem"]]) {
    press(button);
    await expectPath(result, path, tab);
    press(`Close ${label}`);
    await expectPath(result, machinePath, tab);
  }
});

it.each(["equipment", "workout", "ai"])("opens a demo from the help sheet in %s and returns to the sheet", async (tab) => {
  const result = start(tab === "workout" ? "/workout" : tab === "ai" ? "/ai" : "/equipment");
  press(tab === "ai" ? "Explore AI equipment" : "Open equipment in current tab");
  await expectPath(result, tab === "ai" ? "/explore/machine/12" : "/machine/12", tab);
  press("Call staff");
  await expectPath(result, "/help-request", tab);
  press("Watch demo");
  await expectPath(result, "/demo-player", tab);
  press("Go back");
  await expectPath(result, "/help-request", tab);
});
