import "react-native-gesture-handler/jestSetup";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { AxiosError, type AxiosResponse } from "axios";
import { Alert, type AlertButton } from "react-native";
import WorkoutSessionScreen from "@/app/(tabs)/(workout)/workout-session";
import type { DaySessionPayload, DaySessionRecord } from "@/services/daySessionAPI";
import {
  flushDaySessions, getDaySessionState, loadDaySessions, resetDaySessionStores, syncDaySessions,
} from "@/services/daySessions";

import type { DayPlanResponse } from "@/services/planAPI";
import { weekDates } from "@/utils/weekdays";

import { SafeAreaProvider } from "react-native-safe-area-context";

jest.mock("react-native-safe-area-context", () =>
  jest.requireActual("react-native-safe-area-context/jest/mock").default,
);
// Started workouts are saved on the phone (AsyncStorage) and sent to the backend (daySessionAPI).
// The backend here is a small stand-in that keeps what it's sent, so the screen's refresh sees it.
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
const mockServer = new Map<string, DaySessionRecord>();
const mockDaySave = jest.fn();
const mockDayReset = jest.fn();
jest.mock("@/services/daySessionAPI", () => ({
  daySessionAPI: {
    list: (from: string, to: string) => Promise.resolve([...mockServer.values()]
      .filter((record) => record.workoutDate >= from && record.workoutDate <= to)),
    save: (...args: unknown[]) => mockDaySave(...args),
    reset: (...args: unknown[]) => mockDayReset(...args),
    count: jest.fn(),
  },
}));

const mockPush = jest.fn();
const mockVoice = jest.fn();
jest.mock("@/components/matt/MattVoice", () => ({
  MattVoice: (props: unknown) => { mockVoice(props); return null; },
}));
let mockHistory: unknown[] = [];
let mockCatalog: unknown[] = [];
const mockSave = jest.fn().mockResolvedValue(undefined);
const mockDay: Pick<DayPlanResponse, "dayOfWeek" | "label" | "items"> = {
  dayOfWeek: 2,
  label: "Pull day",
  items: [
    { id: 1, exerciseId: 10, exerciseName: "Row", muscleGroup: "Back", equipmentType: "BARBELL", targetCount: 1, sortOrder: 2,
      plannedSets: 2, plannedReps: 8, weightLbs: 50 },
    { id: 2, exerciseId: 11, exerciseName: "Pulldown", muscleGroup: "Back", targetCount: 1, sortOrder: 1,
      setTargets: [{ reps: 10, weightLbs: 40 }, { reps: 6, weightLbs: 60 }] },
  ],
};

jest.mock("expo-router", () => ({ router: { push: (...args: unknown[]) => mockPush(...args) }, useNavigation: () => ({}), useLocalSearchParams: () => ({}) }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "member" } }) }));
jest.mock("@/contexts/GymContext", () => ({ useGym: () => ({ gym: { id: 1 } }) }));
const mockUpdatePlan = jest.fn().mockResolvedValue(undefined);
const mockCreatePlan = jest.fn().mockResolvedValue(undefined);
// The current split as the server has it (Sync reads it again before saving)
const mockGetMyPlan = jest.fn();
const mockRefreshActivePlan = jest.fn().mockResolvedValue(undefined);
let mockExtraDays: unknown[] = [];
// Pull plan is the current split unless a test turns it off
let mockPlanActive = true;
jest.mock("@/contexts/PlanContext", () => ({
  usePlan: () => ({
    activePlan: { id: 7, name: "Pull plan", active: mockPlanActive, days: [...mockExtraDays, mockDay] },
    todayPlan: { dayOfWeek: 2 },
    loading: false,
    refreshActivePlan: mockRefreshActivePlan,
    refreshTodayPlan: jest.fn().mockResolvedValue(undefined),
  }),
}));
jest.mock("@/services/planAPI", () => ({
  planAPI: {
    updatePlan: (...args: unknown[]) => mockUpdatePlan(...args),
    createPlan: (...args: unknown[]) => mockCreatePlan(...args),
    getMyPlan: (...args: unknown[]) => mockGetMyPlan(...args),
  },
}));
// The tests run as if today were Tuesday, the mock plan's day
jest.mock("@/utils/weekdays", () => ({ ...jest.requireActual("@/utils/weekdays"), dayOfWeekOf: () => 2 }));
const mockDiscard = jest.fn().mockResolvedValue(undefined);
const mockReplace = jest.fn().mockResolvedValue(undefined);
jest.mock("@/contexts/WorkoutContext", () => ({
  useWorkout: () => ({
    currentSession: null, saveWorkoutSessions: mockSave, replaceWorkoutSessions: mockReplace, discardPendingSessions: mockDiscard,
  }),
}));
// The member's splits and this week's switches (none unless a test sets them)
let mockSplitList: unknown = { limit: 10, splits: [], switches: [] };
jest.mock("@/hooks/useCachedResource", () => ({ useCachedResource: (key: string) => ({
  data: key === "history" ? mockHistory : key === "user:member:splits" ? mockSplitList : mockCatalog,
}) }));
jest.mock("@/services/machineAPI", () => ({ machineAPI: {} }));

jest.mock("@/services/cachedResources", () => ({
  cacheKeys: {
    planCatalog: () => "catalog", exerciseHistory: () => "history", userPrefix: (name: string) => `user:${name}:`,
    user: (name: string, what: string) => `user:${name}:${what}`,
  },
  STALE_MS: { user: 30000 }, fetchPlanCatalog: jest.fn(), fetchSplits: jest.fn(),
}));

const pushUp = { id: 30, name: "Push-up", muscleGroup: "Chest", equipmentType: "NONE", loggingMode: "REPS" };
const plannedMonday = { id: 9, dayOfWeek: 1, label: null, items: [
  { id: 90, exerciseId: 30, exerciseName: "Push-up", muscleGroup: "Chest", targetCount: 1, sortOrder: 0 },
] };
const resetToday = { name: "Reset today’s workout" };

// Today's saved workout (the tests run as if today were Tuesday)
const savedToday = () => Object.values(getDaySessionState("member").sessions).find((session) => session.dayOfWeek === 2)!;
const lastButtons = (prompt: jest.SpyInstance) => prompt.mock.lastCall![2] as AlertButton[];
// The day whose tile in the weekday strip has the green live dot ("Tuesday"), or null when none has it
const liveDay = () => {
  const tab = screen.queryByRole("tab", { name: /, live workout$/ });
  return tab ? String(tab.props.accessibilityLabel).split(",")[0] : null;
};
// The Edit toggle (a pencil) left of Matt
const editToggle = () => screen.getByRole("switch", { name: "Edit" });
// What a drag moves for an exercise (while editing): the view around its handle, holding its card and the
// rest timer under it
const dragged = (name: string) => {
  let node = screen.getByLabelText(`Reorder ${name}`);
  while (node.parent && !node.props.onLayout) node = node.parent;
  return node;
};
// Lets the promises a tap started (saving History, the store) finish
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
// In tests Reanimated does its UI work on timers (the cards register and unregister callbacks as they
// redraw). Faked, that work runs only when the test moves the clock, so run what's left before going
// back to real timers. Otherwise the unmount unregisters a callback whose registration never ran.
function useRealTimersAgain() {
  act(() => { jest.runOnlyPendingTimers(); });
  jest.useRealTimers();
}

beforeEach(async () => {
  resetDaySessionStores();
  await AsyncStorage.clear();
  mockSplitList = { limit: 10, splits: [], switches: [] };
  mockPlanActive = true;
  mockUpdatePlan.mockClear();
  mockCreatePlan.mockClear();
  mockRefreshActivePlan.mockClear();
  mockGetMyPlan.mockReset().mockResolvedValue({ id: 7, name: "Pull plan", active: true, days: [mockDay] });
  mockPush.mockClear();
  mockSave.mockClear();
  mockDiscard.mockClear();
  mockReplace.mockClear();
  mockServer.clear();
  mockDaySave.mockReset().mockImplementation(async (clientId: string, payload: DaySessionPayload) => {
    const record: DaySessionRecord = {
      ...payload, clientId, live: payload.status === "LIVE", editing: false, finishBy: payload.startedAt + 12 * 3600_000,
    };
    mockServer.set(clientId, record);
    return record;
  });
  mockDayReset.mockReset().mockImplementation(async (clientId: string) => { mockServer.delete(clientId); });
  await loadDaySessions("member");
});

afterEach(() => {
  resetDaySessionStores();
});

it("finishes an empty workout without saving a session, and keeps it on screen as finished", async () => {
  render(<WorkoutSessionScreen />);
  fireEvent.press(screen.getByRole("button", { name: "Start" }));
  await act(async () => {
    fireEvent.press(screen.getByRole("button", { name: "Finish" }));
    await settle();
  });

  expect(screen.getByText("Finished with no sets logged. Press Resume to log more.")).toBeTruthy();
  // Finished, so no day has the green live dot
  expect(liveDay()).toBeNull();
  // A finished day can be resumed: Start reads Resume, and Play does the same
  expect(screen.queryByRole("button", { name: "Start" })).toBeNull();
  expect(screen.getByRole("button", { name: "Resume" }).props.accessibilityState.disabled).toBe(false);
  expect(screen.getByRole("button", { name: "Play" }).props.accessibilityState.disabled).toBe(false);
  expect(mockSave).not.toHaveBeenCalled();
});

it("loads per-set and legacy targets in plan order, saves only checked sets, and keeps them after Finish", async () => {
  render(<WorkoutSessionScreen />);
  expect(screen.getAllByRole("header").map((header) => header.props.children)).toEqual([
    "Today", "Pulldown", "Row",
  ]);
  expect(screen.getByLabelText("Pulldown, set 1, Reps").props.value).toBe("10");
  expect(screen.getByLabelText("Pulldown, set 2, Weight (lb)").props.value).toBe("60");
  expect(screen.getByLabelText("Row, set 2, Reps").props.value).toBe("8");
  expect(screen.getByText("Back · Barbell")).toBeTruthy();

  // Before Start the day is a preview of the plan: nothing can be typed or logged
  expect(screen.getByText("Press Start to log this workout.")).toBeTruthy();
  expect(screen.getByLabelText("Pulldown, set 2, Weight (lb)").props.editable).toBe(false);
  expect(screen.getByLabelText("Log Pulldown set 2").props.accessibilityState.disabled).toBe(true);
  const clock = jest.spyOn(Date, "now").mockReturnValue(10000);
  fireEvent.press(screen.getByRole("button", { name: "Start" }));
  expect(liveDay()).toBe("Tuesday");
  clock.mockReturnValue(13000);
  fireEvent.changeText(screen.getByLabelText("Pulldown, set 2, Weight (lb)"), "62.5");
  fireEvent.press(screen.getByLabelText("Log Pulldown set 2"));
  clock.mockReturnValue(17000);
  await act(async () => {
    fireEvent.press(screen.getByRole("button", { name: "Finish" }));
    await settle();
  });
  clock.mockRestore();

  expect(mockSave).toHaveBeenCalledWith([expect.objectContaining({
    exerciseId: 11,
    startTime: 10000,
    endTime: 17000,
    durationSeconds: 7,
    setDetails: [{ reps: 6, weightLbs: 62.5 }],
  })]);
  // The finished workout stays on screen as it was, and can't be changed
  expect(screen.getByText("Saved to History. Press Resume to log more.")).toBeTruthy();
  expect(screen.getByLabelText("Pulldown, set 2, Weight (lb)").props.value).toBe("62.5");
  expect(screen.getByLabelText("Pulldown, set 2, Weight (lb)").props.editable).toBe(false);
  expect(screen.getByLabelText("Log Pulldown set 2").props.accessibilityState.checked).toBe(true);
  expect(screen.getByLabelText("Session time, 7 seconds")).toBeTruthy();
});

it("uses grey set history from the same weekday and supports reordering and editing once started", () => {
  const lastTuesday = new Date();
  lastTuesday.setDate(lastTuesday.getDate() - ((lastTuesday.getDay() + 5) % 7) - 7);
  const lastWednesday = new Date(lastTuesday);
  lastWednesday.setDate(lastTuesday.getDate() + 1);
  mockHistory = [
    { exerciseId: 11, startedAt: lastTuesday.toISOString(), endedAt: "done",
      setDetails: [{ setNumber: 1, reps: 9, weightLbs: 42 }, { setNumber: 2, reps: 6, weightLbs: 61 }] },
    { exerciseId: 11, startedAt: lastWednesday.toISOString(), endedAt: "done",
      setDetails: [{ setNumber: 1, reps: 99, weightLbs: 99 }] },
  ];
  render(<WorkoutSessionScreen />);
  expect(screen.getByLabelText("Pulldown, set 1, Reps").props.placeholder).toBe("9");
  expect(screen.getByLabelText("Pulldown, set 1, Reps").props.value).toBe("");
  // Sets, order and exercises change only with Edit on
  expect(screen.queryByLabelText("Add set to Pulldown")).toBeNull();
  expect(screen.queryByLabelText("Reorder Row")).toBeNull();
  expect(screen.queryByRole("button", { name: "+ Add Exercise" })).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Start" }));
  fireEvent.changeText(screen.getByLabelText("Pulldown, set 1, Reps"), "11");
  expect(screen.getByLabelText("Previous Reps: 9")).toBeTruthy();
  expect(screen.queryByLabelText("Add set to Pulldown")).toBeNull();
  expect(screen.queryByLabelText("Remove Pulldown set 1")).toBeNull();
  expect(screen.queryByLabelText("Reorder Row")).toBeNull();
  fireEvent.press(editToggle());
  expect(screen.queryByLabelText("Reorder Pulldown set 2")).toBeNull();
  fireEvent.press(screen.getByLabelText("Add set to Pulldown"));
  expect(screen.getByLabelText("Pulldown, set 3, Reps")).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Remove Pulldown set 3"));
  expect(screen.queryByLabelText("Pulldown, set 3, Reps")).toBeNull();
  fireEvent(screen.getByLabelText("Reorder Row"), "accessibilityAction", { nativeEvent: { actionName: "moveEarlier" } });
  expect(screen.getAllByRole("header").map((header) => header.props.children)).toEqual(["Today", "Row", "Pulldown"]);
  mockHistory = [];
});

it("offers workout and equipment details for a card", () => {
  render(<WorkoutSessionScreen />);
  fireEvent.press(screen.getByLabelText("About Pulldown"));
  fireEvent.press(screen.getByRole("button", { name: "Open Workout" }));
  fireEvent.press(screen.getByLabelText("About Pulldown"));
  fireEvent.press(screen.getByRole("button", { name: "Open Equipment" }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/(tabs)/(workout)/exercise/[id]", params: { id: 11 } });
  expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: "/(tabs)/(workout)/workout/equipment/[exercise]" }));
});


function answerMattConsent(allow: boolean) {
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  fireEvent.press(screen.getByRole("button", { name: "Start Matt" }));
  const [title, disclosure, buttons] = prompt.mock.lastCall!;
  expect(title).toBe("Use Matt voice coaching?");
  expect(disclosure).toContain("ElevenLabs");
  const button = buttons?.find(({ text }) => text === (allow ? "Allow and start Matt" : "Not now"));
  expect(button).toBeDefined();
  act(() => button?.onPress?.());
  prompt.mockRestore();
}

it("keeps voice off when consent is declined and still supports manual logging", () => {
  mockVoice.mockClear();
  render(<WorkoutSessionScreen />);
  answerMattConsent(false);
  expect(mockVoice).not.toHaveBeenCalled();
  // Declining Matt doesn't start the workout
  expect(liveDay()).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Start" }));
  fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
  expect(screen.getByLabelText("Log Pulldown set 1").props.accessibilityState.checked).toBe(true);
});

it("keeps Matt on the workout log, follows the card order, and stops without clearing sets", () => {
  render(<WorkoutSessionScreen />);
  expect(screen.queryByText("I got the Equipment/I'm ready")).toBeNull();
  answerMattConsent(true);

  const voice = () => mockVoice.mock.lastCall![0];
  expect(voice().session.queue[0].name).toBe("Pulldown");
  expect(voice().opening).toContain("Does that look right?");
  expect(screen.getAllByText("I got the Equipment/I'm ready")).toHaveLength(2);
  fireEvent.press(screen.getByRole("button", { name: "Set done: Pulldown" }));
  fireEvent.press(screen.getByRole("button", { name: "Set done: Pulldown" }));
  expect(voice().session.queue[0].name).toBe("Row");

  fireEvent.press(screen.getByRole("button", { name: "Stop Matt" }));
  expect(screen.queryByText("Coaching now")).toBeNull();
  expect(screen.queryByText("Set done")).toBeNull();
  expect(screen.getByLabelText("Log Pulldown set 1").props.accessibilityState.checked).toBe(true);
  expect(screen.getByLabelText("Log Pulldown set 2").props.accessibilityState.checked).toBe(true);
  // Starting Matt started the workout
  expect(liveDay()).toBe("Tuesday");
});

it("claims any card and applies voice switches and target edits to the same rows", () => {
  render(<WorkoutSessionScreen />);
  answerMattConsent(true);
  const voice = () => mockVoice.mock.lastCall![0];

  fireEvent.press(screen.getByRole("button", { name: "I got the Equipment/I'm ready: Row" }));
  expect(voice().session.queue[0].name).toBe("Row");
  act(() => voice().onTranscript("The barbell is taken, I'm going with Pulldown", voice().session.revision));
  expect(voice().session.queue[0].name).toBe("Pulldown");
  expect(voice().cueLine).toContain("Switching to Pulldown");

  act(() => voice().onTranscript("Change Pulldown to three sets of twelve reps at fifty pounds", voice().session.revision));
  expect(screen.getByLabelText("Pulldown, set 1, Reps").props.value).toBe("12");
  expect(screen.getByLabelText("Pulldown, set 3, Reps").props.value).toBe("12");
  fireEvent.changeText(screen.getByLabelText("Pulldown, set 1, Weight (lb)"), "55");
  expect(voice().session.queue[0].setTargets[0]).toEqual({ reps: 12, weightLbs: 55 });
  expect(voice().cueLine).toContain("55 pounds");

  act(() => voice().onTranscript("Can you change, uh, reps to 15 since I can do 15 easily?", voice().session.revision));
  expect(screen.getByLabelText("Pulldown, set 1, Reps").props.value).toBe("15");
  act(() => voice().onTranscript("Change Pulldown reps from fifteen to fourteen", voice().session.revision));
  expect(screen.getByLabelText("Pulldown, set 1, Reps").props.value).toBe("14");
  expect(voice().session.queue[0].setTargets[0]).toEqual({ reps: 14, weightLbs: 55 });
  expect(voice().cueLine).toContain("14 reps");
});


it("replaces only unfinished sets with the selected GIF variation", async () => {
  const original = mockDay.items[0];
  mockDay.items[0] = { ...original, exerciseName: "Seated Chest Press", muscleGroup: "Chest", equipmentType: "MACHINE" };
  mockCatalog = [
    { id: 10, name: "Seated Chest Press", muscleGroup: "Chest", equipmentType: "MACHINE", loggingMode: "WEIGHT_REPS" },
    { id: 20, name: "Dumbbell Bench Press", muscleGroup: "Chest", equipmentType: "DUMBBELL", loggingMode: "WEIGHT_REPS" },
    { id: 21, name: "Bench Press", muscleGroup: "Chest", equipmentType: "BARBELL", loggingMode: "WEIGHT_REPS" },
  ];
  try {
    render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 },
      insets: { top: 0, bottom: 0, left: 0, right: 0 } }}><WorkoutSessionScreen /></SafeAreaProvider>);
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    fireEvent.press(screen.getByLabelText("Log Seated Chest Press set 1"));
    fireEvent.press(screen.getByLabelText("Replace Seated Chest Press"));
    const carousel = screen.getByLabelText("Equipment demos");
    fireEvent(carousel.parent!, "layout", { nativeEvent: { layout: { width: 350 } } });
    fireEvent.scroll(carousel, { nativeEvent: { contentOffset: { x: 350, y: 0 } } });
    fireEvent.press(screen.getByRole("button", { name: "Replace" }));

    expect(screen.getByLabelText("Seated Chest Press, set 1, Weight (lb)").props.value).toBe("50");
    expect(screen.queryByLabelText("Seated Chest Press, set 2, Reps")).toBeNull();
    expect(screen.getByLabelText("Bench Press, set 1, Reps").props.value).toBe("8");
    expect(screen.getByLabelText("Bench Press, set 1, Weight (lb)").props.value).toBe("");
    fireEvent.changeText(screen.getByLabelText("Bench Press, set 1, Weight (lb)"), "35");
    fireEvent.press(screen.getByLabelText("Log Bench Press set 1"));
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Finish" }));
      await settle();
    });

    expect(mockSave).toHaveBeenLastCalledWith([
      expect.objectContaining({ exerciseId: 10, setDetails: [{ reps: 8, weightLbs: 50 }] }),
      expect.objectContaining({ exerciseId: 21, setDetails: [{ reps: 8, weightLbs: 35 }] }),
    ]);
  } finally {
    mockDay.items[0] = original;
    mockCatalog = [];
  }
});

it("adds an exercise from the picker to this workout only, and keeps the finished workout when reopened", async () => {
  mockCatalog = [pushUp];
  mockUpdatePlan.mockClear();
  try {
    const workout = render(<WorkoutSessionScreen />);
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    fireEvent.press(editToggle());
    // + Add Exercise sits at the top, above the first card
    const add = screen.getByRole("button", { name: "+ Add Exercise" });
    const inOrder = screen.getAllByRole(/^(button|header)$/);
    expect(inOrder.indexOf(add)).toBeLessThan(inOrder.indexOf(screen.getByRole("header", { name: "Pulldown" })));
    fireEvent.press(add);
    fireEvent.changeText(screen.getByLabelText("Search exercises"), "push");
    fireEvent.press(screen.getByRole("checkbox", { name: "Push-up" }));
    fireEvent.press(screen.getByRole("button", { name: /Add to workout/ }));
    // ...and what it adds goes to the bottom, with a rest timer of its own
    expect(screen.getAllByRole("header").map((header) => header.props.children)).toEqual([
      "Today", "Pulldown", "Row", "Push-up",
    ]);
    expect(screen.getByRole("switch", { name: "Rest timer after Push-up" })).toBeTruthy();

    fireEvent.changeText(screen.getByLabelText("Push-up, set 1, Reps"), "12");
    fireEvent.press(screen.getByLabelText("Log Push-up set 1"));
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Finish" }));
      await settle();
    });
    expect(mockSave).toHaveBeenLastCalledWith([
      expect.objectContaining({ exerciseId: 30, setDetails: [{ reps: 12 }] }),
    ]);
    // It's part of this workout, not the weekly plan
    expect(mockUpdatePlan).not.toHaveBeenCalled();

    // Leaving and coming back shows the finished workout as it was
    workout.unmount();
    render(<WorkoutSessionScreen />);
    expect(screen.getByRole("header", { name: "Push-up" })).toBeTruthy();
    expect(screen.getByLabelText("Push-up, set 1, Reps").props.value).toBe("12");
  } finally {
    mockCatalog = [];
  }
});

it("puts a rest timer under every exercise, on at 2 minutes, and runs it after logged sets", async () => {
  render(<WorkoutSessionScreen />);
  // Reanimated sets up its frame callback registry and registers the cards' callbacks on real timers.
  // Let those run first: faked away, the unmount unregisters a callback that was never registered.
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  // StatusBar keeps its setImmediate handle in a module field. A fake handle later passed to the real
  // clearImmediate throws off Node's immediate count, and Jest hangs after the last test.
  jest.useFakeTimers({ doNotFake: ["setImmediate", "clearImmediate"] });
  try {
    // One timer under each exercise, the last one too, and none above the first
    expect(screen.getAllByRole("switch", { name: /^Rest timer/ }).map((rest) => rest.props.accessibilityLabel))
      .toEqual(["Rest timer after Pulldown", "Rest timer after Row"]);
    const toggle = screen.getByLabelText("Rest timer after Pulldown");
    expect(toggle.props.accessibilityState.checked).toBe(true);
    expect(screen.getAllByText("Rest 2:00")).toHaveLength(2);
    const end = { name: "End rest after Pulldown" };
    const endRow = { name: "End rest after Row" };

    // A set of the first exercise starts the timer under it
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
    expect(screen.getByRole("button", end)).toBeTruthy();
    act(() => jest.advanceTimersByTime(5000));
    expect(screen.getByText("1:55")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Subtract 15 seconds from rest after Pulldown"));
    expect(screen.getByText("1:40")).toBeTruthy();
    // "End" (it was "Skip") stops the rest early
    expect(screen.getByText("End")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", end));
    expect(screen.queryByRole("button", end)).toBeNull();
    expect(screen.getAllByText("Rest 2:00")).toHaveLength(2);

    // Between rests, ±15s changes the timer's length
    fireEvent.press(screen.getByLabelText("Add 15 seconds to rest after Pulldown"));
    expect(screen.getByText("Rest 2:15")).toBeTruthy();

    // The last exercise has a timer of its own
    fireEvent.press(screen.getByLabelText("Log Row set 1"));
    expect(screen.getByRole("button", endRow)).toBeTruthy();
    expect(screen.getByText("2:00")).toBeTruthy();
    act(() => jest.advanceTimersByTime(120000));
    expect(screen.getByText("Rest complete")).toBeTruthy();
    expect(screen.queryByRole("button", endRow)).toBeNull();

    // Turned off, a logged set starts no rest
    fireEvent.press(toggle);
    expect(toggle.props.accessibilityState.checked).toBe(false);
    expect(screen.getByText("Rest off")).toBeTruthy();
    expect(screen.queryByLabelText("Add 15 seconds to rest after Pulldown")).toBeNull();
    fireEvent.press(screen.getByLabelText("Log Pulldown set 2"));
    expect(screen.queryByRole("button", end)).toBeNull();

    // Turned back on it keeps its length, and the workout's last set starts no rest
    fireEvent.press(toggle);
    expect(screen.getByText("Rest 2:15")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Log Row set 2"));
    expect(screen.queryByRole("button", endRow)).toBeNull();
    expect(screen.getByText("Rest 2:15")).toBeTruthy();
  } finally {
    useRealTimersAgain();
  }
});

it("gives a single exercise its own rest timer, which runs between its sets", () => {
  const items = mockDay.items;
  mockDay.items = [items[1]];
  try {
    render(<WorkoutSessionScreen />);
    expect(screen.getAllByRole("switch", { name: /^Rest timer/ }).map((rest) => rest.props.accessibilityLabel))
      .toEqual(["Rest timer after Pulldown"]);
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
    expect(screen.getByRole("button", { name: "End rest after Pulldown" })).toBeTruthy();
    // Its last set is the workout's last, so that one starts no rest
    fireEvent.press(screen.getByLabelText("Log Pulldown set 2"));
    expect(screen.queryByRole("button", { name: "End rest after Pulldown" })).toBeNull();
    expect(screen.getByText("Rest 2:00")).toBeTruthy();
  } finally {
    mockDay.items = items;
  }
});

it("edits a workout note and saves it with the exercise's logged sets", async () => {
  render(<WorkoutSessionScreen />);
  // Notes are part of the workout, so they're written once it has started
  fireEvent.press(screen.getByRole("button", { name: "Start" }));
  fireEvent.press(screen.getByLabelText("About Pulldown"));
  fireEvent.press(screen.getByRole("button", { name: "Add note" }));
  fireEvent.changeText(screen.getByLabelText("Exercise note"), "Seat at 3");
  fireEvent.press(screen.getByRole("button", { name: "Save note" }));

  fireEvent.press(screen.getByLabelText("About Pulldown"));
  fireEvent.press(screen.getByRole("button", { name: "Edit note" }));
  expect(screen.getByLabelText("Exercise note").props.value).toBe("Seat at 3");
  fireEvent.changeText(screen.getByLabelText("Exercise note"), "  Seat at 4  ");
  fireEvent.press(screen.getByRole("button", { name: "Save note" }));
  expect(screen.getByText("Seat at 4")).toBeTruthy();

  fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
  await act(async () => {
    fireEvent.press(screen.getByRole("button", { name: "Finish" }));
    await settle();
  });
  expect(mockSave).toHaveBeenLastCalledWith([
    expect.objectContaining({ exerciseId: 11, notes: "Seat at 4" }),
  ]);
});

it("shows the week with today outlined and opens another day's workout", () => {
  render(<WorkoutSessionScreen />);
  const tabs = screen.getAllByRole("tab");
  expect(tabs).toHaveLength(7);
  expect(tabs[1].props.accessibilityLabel).toMatch(/^Tuesday, .*, today$/);
  expect(tabs[1].props.accessibilityState.selected).toBe(true);

  fireEvent.press(screen.getByRole("tab", { name: /^Monday/ }));
  expect(screen.getByRole("header", { name: "Monday" })).toBeTruthy();
  // The plan has exercises on Tuesday only, so Monday is one of its rest days
  expect(screen.getByText("Rest day")).toBeTruthy();
  expect(screen.getByText("Pull plan has Monday off. To train anyway, add exercises here and they’re saved to your weekly plan, so every Monday starts with them.")).toBeTruthy();
  expect(screen.getByRole("tab", { name: /^Monday/ }).props.accessibilityState.selected).toBe(true);
  expect(screen.getByRole("tab", { name: /^Tuesday/ }).props.accessibilityState.selected).toBe(false);

  fireEvent.press(screen.getByRole("tab", { name: /^Tuesday/ }));
  expect(screen.getByRole("header", { name: "Today" })).toBeTruthy();
  expect(screen.getByLabelText("Pulldown, set 1, Reps")).toBeTruthy();
});

it("marks the live workout's day with a green dot between its letter and date, whichever day is shown", () => {
  render(<WorkoutSessionScreen />);
  expect(liveDay()).toBeNull();
  expect(screen.queryByTestId("live-dot")).toBeNull();

  fireEvent.press(screen.getByRole("button", { name: "Start" }));
  const tuesday = screen.getByRole("tab", { name: /^Tuesday/ });
  expect(tuesday.props.accessibilityLabel).toMatch(/^Tuesday, .*, today, live workout$/);
  // One dot, on Tuesday's tile
  expect(screen.getAllByTestId("live-dot")).toHaveLength(1);
  expect(within(tuesday).getByTestId("live-dot")).toBeTruthy();
  // The old badge left of Matt is gone
  expect(screen.queryByLabelText("This workout is live")).toBeNull();

  // An empty day's page shows it too
  fireEvent.press(screen.getByRole("tab", { name: /^Wednesday/ }));
  expect(screen.getByText("Rest day")).toBeTruthy();
  expect(liveDay()).toBe("Tuesday");
  expect(within(screen.getByRole("tab", { name: /^Tuesday/ })).getByTestId("live-dot")).toBeTruthy();
});

it("shows the swap icon and the tools with Edit on, whether the workout is live, finished or not started", async () => {
  render(<WorkoutSessionScreen />);
  // A pencil without the word, just before Matt
  expect(editToggle().props.accessibilityState.checked).toBe(false);
  expect(screen.queryByText("Edit")).toBeNull();
  const controls = screen.getAllByRole(/^(switch|button)$/).map((control) => control.props.accessibilityLabel);
  expect(controls[controls.indexOf("Edit") + 1]).toBe("Start Matt");
  const tools = () => [
    screen.queryByRole("button", { name: "+ Add Exercise" }),
    screen.queryByLabelText("Reorder Row"),
    screen.queryByLabelText("Remove Pulldown from this workout"),
    screen.queryByLabelText("Remove Pulldown set 1"),
    screen.queryByLabelText("Add set to Pulldown"),
  ].filter(Boolean).length;
  expect(tools()).toBe(0);
  expect(screen.queryByRole("button", { name: "Workout splits" })).toBeNull();

  // Before Start: the swap icon and the tools, with the trash icon in the info icon's place. Sets still
  // can't be typed or logged, and nothing is saved until something changes.
  fireEvent.press(editToggle());
  expect(editToggle().props.accessibilityState.checked).toBe(true);
  expect(screen.getByRole("button", { name: "Workout splits" })).toBeTruthy();
  expect(screen.getByText("Press Start to log this workout.")).toBeTruthy();
  expect(tools()).toBe(5);
  expect(screen.queryByLabelText("About Pulldown")).toBeNull();
  expect(screen.getByLabelText("Pulldown, set 1, Reps").props.editable).toBe(false);
  expect(getDaySessionState("member").sessions).toEqual({});

  // Live: the same tools
  fireEvent.press(screen.getByRole("button", { name: "Start" }));
  expect(tools()).toBe(5);

  // Edit off: the workout goes on (sets can still be logged) without the tools or the swap icon
  fireEvent.press(editToggle());
  expect(tools()).toBe(0);
  expect(screen.getByLabelText("About Pulldown")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Workout splits" })).toBeNull();
  fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
  expect(screen.getByLabelText("Log Pulldown set 1").props.accessibilityState.checked).toBe(true);

  // After Finish: the swap icon and the tools again
  await act(async () => {
    fireEvent.press(screen.getByRole("button", { name: "Finish" }));
    await settle();
  });
  fireEvent.press(editToggle());
  expect(screen.getByRole("button", { name: "Workout splits" })).toBeTruthy();
  expect(screen.getByText("Saved to History. Press Resume to log more.")).toBeTruthy();
  expect(tools()).toBe(5);
});

it("keeps changes made with Edit before Start on this phone until Start, and Reset throws them away", async () => {
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  try {
    render(<WorkoutSessionScreen />);
    fireEvent.press(editToggle());
    fireEvent.press(screen.getByLabelText("Add set to Pulldown"));
    fireEvent(screen.getByLabelText("Reorder Row"), "accessibilityAction", { nativeEvent: { actionName: "moveEarlier" } });
    expect(screen.getAllByRole("header").map((header) => header.props.children)).toEqual(["Today", "Row", "Pulldown"]);
    expect(screen.getByLabelText("Pulldown, set 3, Reps")).toBeTruthy();
    // Saved on this phone only: not live, not sent, and the day still reads Start
    expect(savedToday()).toMatchObject({ status: "EDITING" });
    expect(liveDay()).toBeNull();
    await act(async () => { await syncDaySessions("member"); });
    expect(mockDaySave).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Start" }).props.accessibilityState.disabled).toBe(false);
    expect(screen.getByText("Press Start to log this workout.")).toBeTruthy();

    // Reset asks, then the day goes back to the plan without telling the backend (it never had it)
    fireEvent.press(screen.getByRole("button", resetToday));
    expect(prompt).toHaveBeenLastCalledWith("Reset today’s workout?",
      "This throws away the changes you made with Edit. The day goes back to your plan.", expect.any(Array));
    await act(async () => {
      lastButtons(prompt).find((button) => button.text === "Yes, reset")!.onPress!();
      await settle();
    });
    expect(screen.getAllByRole("header").map((header) => header.props.children)).toEqual(["Today", "Pulldown", "Row"]);
    expect(getDaySessionState("member")).toMatchObject({ sessions: {}, deleted: [] });
    expect(mockDiscard).not.toHaveBeenCalled();

    // Changed again, then started: the workout goes live with the change, and Edit stays on
    fireEvent.press(editToggle());
    fireEvent.press(screen.getByRole("button", { name: "Remove Row from this workout" }));
    const { id } = savedToday();
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    expect(savedToday()).toMatchObject({ id, status: "LIVE" });
    expect(screen.getAllByRole("header").map((header) => header.props.children)).toEqual(["Today", "Pulldown"]);
    expect(liveDay()).toBe("Tuesday");
    expect(editToggle().props.accessibilityState.checked).toBe(true);
    fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
    expect(screen.getByLabelText("Log Pulldown set 1").props.accessibilityState.checked).toBe(true);
    await act(async () => { await syncDaySessions("member"); });
    expect(mockDaySave).toHaveBeenLastCalledWith(id, expect.objectContaining({ status: "LIVE" }));
  } finally {
    prompt.mockRestore();
  }
});

it("takes a logged set out of History too when it's removed after Finish, after asking", async () => {
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  try {
    render(<WorkoutSessionScreen />);
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    const { id } = savedToday();
    fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
    fireEvent.press(screen.getByLabelText("Log Pulldown set 2"));
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Finish" }));
      await settle();
    });
    fireEvent.press(editToggle());

    // A set that wasn't logged goes straight away: History doesn't have it
    fireEvent.press(screen.getByLabelText("Remove Row set 2"));
    expect(prompt).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Row, set 2, Reps")).toBeNull();
    expect(mockReplace).not.toHaveBeenCalled();

    // A logged one asks first, and Keep changes nothing
    fireEvent.press(screen.getByLabelText("Remove Pulldown set 2"));
    expect(prompt).toHaveBeenLastCalledWith("Remove set 2 of Pulldown?", "It’s saved in History, so it’s removed there too.",
      expect.any(Array));
    expect(lastButtons(prompt).map((button) => button.text)).toEqual(["Keep", "Remove"]);
    expect(lastButtons(prompt)[0].onPress).toBeUndefined();
    expect(screen.getByLabelText("Pulldown, set 2, Reps")).toBeTruthy();

    // Remove: History's rows for this workout are swapped for what's left, then the set goes
    await act(async () => {
      lastButtons(prompt).find((button) => button.text === "Remove")!.onPress!();
      await settle();
    });
    expect(mockReplace).toHaveBeenCalledWith(id, [
      expect.objectContaining({ exerciseId: 11, setDetails: [{ reps: 10, weightLbs: 40 }] }),
    ]);
    expect(screen.queryByLabelText("Pulldown, set 2, Reps")).toBeNull();
    expect(savedToday()).toMatchObject({ status: "COMPLETE" });

    // The trash on an exercise with logged sets says they leave History too
    fireEvent.press(screen.getByRole("button", { name: "Remove Pulldown from this workout" }));
    expect(prompt).toHaveBeenLastCalledWith("Remove Pulldown?", "Its logged set is removed too, from History as well.",
      expect.any(Array));
    await act(async () => {
      lastButtons(prompt).find((button) => button.text === "Remove")!.onPress!();
      await settle();
    });
    expect(mockReplace).toHaveBeenLastCalledWith(id, []);
    expect(screen.queryByRole("header", { name: "Pulldown" })).toBeNull();
  } finally {
    prompt.mockRestore();
  }
});

it("shows Sync left of Edit only for changes made since Edit was turned on, and syncs just that day after asking", async () => {
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const sync = () => screen.queryByRole("button", { name: "Sync Tuesday to Pull plan" });
  const move = (name: string, actionName: "moveEarlier" | "moveLater") =>
    fireEvent(screen.getByLabelText(`Reorder ${name}`), "accessibilityAction", { nativeEvent: { actionName } });
  // On the server Monday has changed (on another phone) since this screen loaded the split
  mockGetMyPlan.mockResolvedValue({ id: 7, name: "Pull plan", active: true, days: [plannedMonday, mockDay] });
  try {
    render(<WorkoutSessionScreen />);
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    fireEvent.press(editToggle());
    expect(sync()).toBeNull();

    // A change shows it, just left of Edit
    fireEvent.press(screen.getByLabelText("Add set to Row"));
    expect(sync()).toBeTruthy();
    const controls = screen.getAllByRole(/^(switch|button)$/).map((control) => control.props.accessibilityLabel);
    expect(controls[controls.indexOf("Edit") - 1]).toBe("Sync Tuesday to Pull plan");

    // Edit off hides it, and Edit on again doesn't bring it back until there's a new change
    fireEvent.press(editToggle());
    expect(sync()).toBeNull();
    fireEvent.press(editToggle());
    expect(sync()).toBeNull();
    move("Pulldown", "moveLater");
    expect(sync()).toBeTruthy();
    // Moved back, nothing has changed since Edit went on
    move("Pulldown", "moveEarlier");
    expect(sync()).toBeNull();
    move("Pulldown", "moveLater");

    // It asks first, and Dismiss changes nothing
    fireEvent.press(sync()!);
    expect(prompt).toHaveBeenLastCalledWith("Update Pull plan?",
      "Tuesday in this split will match this workout: its exercises, their order and how many sets each has. Your other days don’t change.",
      expect.any(Array));
    expect(lastButtons(prompt).map((button) => button.text)).toEqual(["Dismiss", "Confirm"]);
    expect(lastButtons(prompt)[0].onPress).toBeUndefined();
    expect(mockGetMyPlan).not.toHaveBeenCalled();

    // Confirm: Tuesday matches the workout (Row first, with 3 sets) and Monday goes back as the server has it
    await act(async () => {
      lastButtons(prompt).find((button) => button.text === "Confirm")!.onPress!();
      await settle();
    });
    expect(mockUpdatePlan).toHaveBeenCalledWith(7, {
      name: "Pull plan",
      days: [
        { dayOfWeek: 1, items: [{ exerciseId: 30, muscleGroup: "Chest", targetCount: 1, sortOrder: 0 }] },
        { dayOfWeek: 2, label: "Pull day", items: [
          { exerciseId: 10, muscleGroup: "Back", targetCount: 1, sortOrder: 0, plannedSets: 3, plannedReps: 8, weightLbs: 50 },
          { exerciseId: 11, muscleGroup: "Back", targetCount: 1, sortOrder: 1, plannedSets: 2,
            setTargets: [{ reps: 10, weightLbs: 40 }, { reps: 6, weightLbs: 60 }] },
        ] },
      ],
    });
    expect(mockRefreshActivePlan).toHaveBeenCalled();
    // Synced, it hides until the next change
    expect(sync()).toBeNull();
    fireEvent.press(screen.getByLabelText("Add set to Pulldown"));
    expect(sync()).toBeTruthy();
  } finally {
    prompt.mockRestore();
  }
});

it("starts a new split with Sync when there's no current split, holding just that day", async () => {
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const confirm = async () => {
    await act(async () => {
      lastButtons(prompt).find((button) => button.text === "Confirm")!.onPress!();
      await settle();
    });
  };
  try {
    const view = render(<WorkoutSessionScreen />);
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    // The split stops being the current one (deleted on the Workout Splits page, say); the workout stays
    mockPlanActive = false;
    view.rerender(<WorkoutSessionScreen />);
    fireEvent.press(editToggle());
    fireEvent.press(screen.getByRole("button", { name: "Remove Row from this workout" }));
    fireEvent.press(screen.getByRole("button", { name: "Sync Tuesday to a new split" }));
    expect(prompt).toHaveBeenLastCalledWith("Start a new split?",
      "You have no current split, so this starts Custom Split with Tuesday’s exercises, their order and how many sets each has. Its other days start empty.",
      expect.any(Array));

    // The first try finds 10 splits already: it says so, and Sync stays
    mockCreatePlan.mockRejectedValueOnce(new AxiosError("Conflict", "ERR_BAD_REQUEST", undefined, undefined,
      { status: 409, data: { code: "SPLIT_LIMIT", limit: 10 } } as AxiosResponse));
    await confirm();
    expect(screen.getByText("You already have 10 splits, so a new one can’t start here. Switch to one with the swap icon, or delete one there.")).toBeTruthy();

    fireEvent.press(screen.getByRole("button", { name: "Sync Tuesday to a new split" }));
    await confirm();
    expect(mockCreatePlan).toHaveBeenLastCalledWith({
      name: "Custom Split",
      days: [{ dayOfWeek: 2, items: [{ exerciseId: 11, muscleGroup: "Back", targetCount: 1, sortOrder: 0, plannedSets: 2 }] }],
    });
    expect(mockUpdatePlan).not.toHaveBeenCalled();
    expect(screen.queryByText(/You already have 10 splits/)).toBeNull();
  } finally {
    prompt.mockRestore();
  }
});

it("has no Sync on an earlier day that follows the split it had then", () => {
  // Switched from Upper Lower to Pull plan this morning (the tests' today is this week's Tuesday)
  const monday = weekDates(new Date())[0];
  const thisMorning = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 1, 8).toISOString();
  const upperLower = { id: 5, name: "Upper Lower", active: false, visibility: "PRIVATE", createdAt: "", updatedAt: "",
    days: [{ ...plannedMonday, label: "Upper" }] };
  const pullPlan = { id: 7, name: "Pull plan", active: true, visibility: "PRIVATE", createdAt: "", updatedAt: "",
    days: [{ ...mockDay, id: 8 }] };
  mockSplitList = { limit: 10, splits: [upperLower, pullPlan], switches: [{ fromPlanId: 5, toPlanId: 7, at: thisMorning }] };
  mockCatalog = [pushUp];
  try {
    render(<WorkoutSessionScreen />);
    // Monday's workout can be changed, but Upper Lower isn't current any more, and the current split
    // isn't what Monday shows
    fireEvent.press(screen.getByRole("tab", { name: /^Monday/ }));
    fireEvent.press(editToggle());
    fireEvent.press(screen.getByLabelText("Add set to Push-up"));
    expect(screen.getByLabelText("Push-up, set 2, Reps")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Sync Monday/ })).toBeNull();

    // Today follows the current split, so it has Sync
    fireEvent.press(screen.getByRole("tab", { name: /^Tuesday/ }));
    fireEvent.press(editToggle());
    fireEvent.press(screen.getByLabelText("Add set to Row"));
    expect(screen.getByRole("button", { name: "Sync Tuesday to Pull plan" })).toBeTruthy();
  } finally {
    mockCatalog = [];
  }
});

it("removes an exercise with the trash icon, asking first when it has logged sets", () => {
  mockUpdatePlan.mockClear();
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  try {
    render(<WorkoutSessionScreen />);
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
    expect(screen.getByRole("button", { name: "End rest after Pulldown" })).toBeTruthy();
    fireEvent.press(editToggle());

    // Row has no logged sets, so it goes straight away
    fireEvent.press(screen.getByRole("button", { name: "Remove Row from this workout" }));
    expect(prompt).not.toHaveBeenCalled();
    expect(screen.getAllByRole("header").map((header) => header.props.children)).toEqual(["Today", "Pulldown"]);

    // Pulldown has one: it asks, and Keep changes nothing
    fireEvent.press(screen.getByRole("button", { name: "Remove Pulldown from this workout" }));
    expect(prompt).toHaveBeenLastCalledWith("Remove Pulldown?", "Its logged set is removed too.", expect.any(Array));
    expect(lastButtons(prompt).map((button) => button.text)).toEqual(["Keep", "Remove"]);
    expect(lastButtons(prompt)[0].onPress).toBeUndefined();
    expect(screen.getByRole("header", { name: "Pulldown" })).toBeTruthy();

    // Remove: the card, its sets and the rest counting down under it all go
    act(() => lastButtons(prompt).find((button) => button.text === "Remove")!.onPress!());
    expect(screen.queryByRole("header", { name: "Pulldown" })).toBeNull();
    expect(screen.queryByRole("switch", { name: /^Rest timer/ })).toBeNull();
    expect(savedToday()).toMatchObject({ blocks: [], activeRest: null });
    // Only this workout changed: the weekly plan still has both
    expect(mockUpdatePlan).not.toHaveBeenCalled();
  } finally {
    prompt.mockRestore();
  }
});

it("keeps a rest timer with its exercise when the cards are moved, counting down or paused", async () => {
  render(<WorkoutSessionScreen />);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  jest.useFakeTimers({ doNotFake: ["setImmediate", "clearImmediate"] });
  const move = (name: string, actionName: "moveEarlier" | "moveLater") =>
    fireEvent(screen.getByLabelText(`Reorder ${name}`), "accessibilityAction", { nativeEvent: { actionName } });
  const rests = () => screen.getAllByRole("switch", { name: /^Rest timer/ }).map((rest) => rest.props.accessibilityLabel);
  try {
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
    act(() => jest.advanceTimersByTime(20_000));
    fireEvent.press(screen.getByRole("button", { name: "Pause rest after Pulldown" }));
    fireEvent.press(editToggle());

    // The paused rest is part of what a drag of Pulldown moves, not Row's
    expect(within(dragged("Pulldown")).getByLabelText("1:40, paused")).toBeTruthy();
    expect(within(dragged("Row")).queryByLabelText("1:40, paused")).toBeNull();

    // Moved below Row, Pulldown keeps it, still paused
    move("Pulldown", "moveLater");
    expect(screen.getAllByRole("header").map((header) => header.props.children)).toEqual(["Today", "Row", "Pulldown"]);
    expect(rests()).toEqual(["Rest timer after Row", "Rest timer after Pulldown"]);
    act(() => jest.advanceTimersByTime(30_000));
    expect(within(dragged("Pulldown")).getByLabelText("1:40, paused")).toBeTruthy();

    // Counting down, it moves along and keeps counting
    fireEvent.press(screen.getByRole("button", { name: "Continue rest after Pulldown" }));
    move("Pulldown", "moveEarlier");
    act(() => jest.advanceTimersByTime(10_000));
    expect(rests()).toEqual(["Rest timer after Pulldown", "Rest timer after Row"]);
    expect(within(dragged("Pulldown")).getByText("1:30")).toBeTruthy();
    expect(within(dragged("Pulldown")).getByRole("button", { name: "Pause rest after Pulldown" })).toBeTruthy();
  } finally {
    useRealTimersAgain();
  }
});

it("adds exercises to an empty day and saves them into the weekly plan", async () => {
  mockCatalog = [pushUp];
  mockUpdatePlan.mockClear();
  mockRefreshActivePlan.mockClear();
  try {
    const view = render(<WorkoutSessionScreen />);
    fireEvent.press(screen.getByRole("tab", { name: /^Monday/ }));
    fireEvent.press(screen.getByRole("button", { name: "+ Add Exercises" }));
    fireEvent.changeText(screen.getByLabelText("Search exercises"), "push");
    fireEvent.press(screen.getByRole("checkbox", { name: "Push-up" }));
    fireEvent.press(screen.getByRole("button", { name: /Add to Monday/ }));

    await waitFor(() => expect(mockRefreshActivePlan).toHaveBeenCalled());
    // The whole plan is sent back: Monday's new exercise, and Tuesday unchanged
    expect(mockUpdatePlan).toHaveBeenCalledWith(7, {
      name: "Pull plan",
      days: [
        { dayOfWeek: 1, items: [{ exerciseId: 30, muscleGroup: "Chest", targetCount: 1, sortOrder: 0 }] },
        { dayOfWeek: 2, label: "Pull day", items: [
          { exerciseId: 11, muscleGroup: "Back", targetCount: 1, sortOrder: 0,
            setTargets: [{ reps: 10, weightLbs: 40 }, { reps: 6, weightLbs: 60 }] },
          { exerciseId: 10, muscleGroup: "Back", targetCount: 1, sortOrder: 1, plannedSets: 2, plannedReps: 8, weightLbs: 50 },
        ] },
      ],
    });

    // Once the plan has Monday's exercise, Monday opens as a normal workout
    mockExtraDays = [plannedMonday];
    view.rerender(<WorkoutSessionScreen />);
    expect(screen.getByRole("header", { name: "Monday" })).toBeTruthy();
    expect(screen.getByLabelText("Push-up, set 1, Reps")).toBeTruthy();
  } finally {
    mockCatalog = [];
    mockExtraDays = [];
  }
});

it("opens Workout Splits from the swap icon next to Reset, shown while editing", () => {
  render(<WorkoutSessionScreen />);
  fireEvent.press(screen.getByRole("button", { name: "Start" }));
  expect(screen.queryByRole("button", { name: "Workout splits" })).toBeNull();
  fireEvent.press(editToggle());
  // Just left of Reset
  const controls = screen.getAllByRole("button").map((control) => control.props.accessibilityLabel);
  expect(controls[controls.indexOf("Workout splits") + 1]).toBe("Reset today’s workout");
  fireEvent.press(screen.getByRole("button", { name: "Workout splits" }));
  expect(mockPush).toHaveBeenCalledWith("/(tabs)/(workout)/workout-splits");

  // A day with nothing planned has no Edit, so it always shows the swap icon
  fireEvent.press(screen.getByRole("tab", { name: /^Monday/ }));
  expect(screen.getByText("Rest day")).toBeTruthy();
  expect(screen.queryByRole("switch", { name: "Edit" })).toBeNull();
  expect(screen.getByRole("button", { name: "Workout splits" })).toBeTruthy();
});

it("keeps showing earlier days with the split they had after a switch, and says when that split is gone", () => {
  // Switched from Upper Lower to Pull plan this morning (the tests' today is this week's Tuesday)
  const monday = weekDates(new Date())[0];
  const thisMorning = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 1, 8).toISOString();
  const upperLower = { id: 5, name: "Upper Lower", active: false, visibility: "PRIVATE", createdAt: "", updatedAt: "",
    days: [{ ...plannedMonday, label: "Upper" }] };
  const pullPlan = { id: 7, name: "Pull plan", active: true, visibility: "PRIVATE", createdAt: "", updatedAt: "",
    days: [{ ...mockDay, id: 8 }] };
  mockSplitList = { limit: 10, splits: [upperLower, pullPlan], switches: [{ fromPlanId: 5, toPlanId: 7, at: thisMorning }] };
  mockCatalog = [pushUp];
  try {
    const view = render(<WorkoutSessionScreen />);
    // Today follows the new split
    expect(screen.getByLabelText("Pulldown, set 1, Reps")).toBeTruthy();
    // Monday still shows Upper Lower's Monday, though the current split has nothing on Mondays
    fireEvent.press(screen.getByRole("tab", { name: /^Monday/ }));
    expect(screen.getByLabelText("Push-up, set 1, Reps")).toBeTruthy();

    // Once Upper Lower is deleted, Monday says so, and offers nothing to add (it would go to the current split)
    mockSplitList = { limit: 10, splits: [pullPlan], switches: [{ fromPlanId: 5, toPlanId: 7, at: thisMorning }] };
    view.rerender(<WorkoutSessionScreen />);
    expect(screen.getByText("No exercises planned for Monday")).toBeTruthy();
    expect(screen.getByText("Monday followed a split you’ve since deleted.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "+ Add Exercises" })).toBeNull();
  } finally {
    mockCatalog = [];
  }
});

it("shows a new account's whole first week with its first split", () => {
  // The account and its first split were made this morning (the tests' today is this week's Tuesday)
  const monday = weekDates(new Date())[0];
  const thisMorning = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 1, 8).toISOString();
  const pullPlan = { id: 7, name: "Pull plan", active: true, visibility: "PRIVATE", createdAt: "", updatedAt: "",
    days: [plannedMonday, { ...mockDay, id: 8 }] };
  mockSplitList = { limit: 10, splits: [pullPlan], switches: [{ fromPlanId: null, toPlanId: 7, at: thisMorning }] };
  mockExtraDays = [plannedMonday];
  mockCatalog = [pushUp];
  try {
    render(<WorkoutSessionScreen />);
    // Monday had no split yet, so it shows the new one instead of an empty day
    fireEvent.press(screen.getByRole("tab", { name: /^Monday/ }));
    expect(screen.getByLabelText("Push-up, set 1, Reps")).toBeTruthy();
    // A day the split has off says so, and exercises can still be added to it
    fireEvent.press(screen.getByRole("tab", { name: /^Sunday/ }));
    expect(screen.getByText("Rest day")).toBeTruthy();
    expect(screen.getByText(/^Pull plan has Sunday off\./)).toBeTruthy();
    expect(screen.getByRole("button", { name: "+ Add Exercises" })).toBeTruthy();
  } finally {
    mockCatalog = [];
    mockExtraDays = [];
  }
});

it("calls an earlier day a rest day when the split it had then has that day off", () => {
  const monday = weekDates(new Date())[0];
  const thisMorning = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 1, 8).toISOString();
  // Upper Lower trained on Wednesdays only, so its Monday was a day off
  const upperLower = { id: 5, name: "Upper Lower", active: false, visibility: "PRIVATE", createdAt: "", updatedAt: "",
    days: [{ ...plannedMonday, dayOfWeek: 3, label: "Upper" }] };
  const pullPlan = { id: 7, name: "Pull plan", active: true, visibility: "PRIVATE", createdAt: "", updatedAt: "",
    days: [{ ...mockDay, id: 8 }] };
  mockSplitList = { limit: 10, splits: [upperLower, pullPlan], switches: [{ fromPlanId: 5, toPlanId: 7, at: thisMorning }] };
  render(<WorkoutSessionScreen />);
  fireEvent.press(screen.getByRole("tab", { name: /^Monday/ }));
  expect(screen.getByText("Rest day")).toBeTruthy();
  expect(screen.getByText("Monday follows Upper Lower, the split you had then. It has Monday off.")).toBeTruthy();
  // Adding would go to the current split, which Monday doesn't show
  expect(screen.queryByRole("button", { name: "+ Add Exercises" })).toBeNull();
});

it("keeps a started workout when switching days, leaving or reopening the app, without asking", async () => {
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  try {
    const view = render(<WorkoutSessionScreen />);
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    fireEvent.changeText(screen.getByLabelText("Pulldown, set 1, Weight (lb)"), "45");
    fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));

    // Another day opens straight away, and nothing is lost
    fireEvent.press(screen.getByRole("tab", { name: /^Wednesday/ }));
    expect(prompt).not.toHaveBeenCalled();
    expect(screen.getByRole("header", { name: "Wednesday" })).toBeTruthy();
    fireEvent.press(screen.getByRole("tab", { name: /^Tuesday/ }));
    expect(screen.getByLabelText("Pulldown, set 1, Weight (lb)").props.value).toBe("45");
    expect(screen.getByLabelText("Log Pulldown set 1").props.accessibilityState.checked).toBe(true);

    // Closing the app and opening it again (the phone's saved copy is read back)
    await act(async () => { await flushDaySessions("member"); });
    view.unmount();
    resetDaySessionStores();
    await loadDaySessions("member");
    render(<WorkoutSessionScreen />);
    expect(screen.getByLabelText("Pulldown, set 1, Weight (lb)").props.value).toBe("45");
    expect(screen.getByLabelText("Log Pulldown set 1").props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole("button", { name: "Finish" })).toBeTruthy();
    expect(prompt).not.toHaveBeenCalled();

    // The backend gets a copy too
    await act(async () => { await syncDaySessions("member"); });
    expect(mockDaySave).toHaveBeenLastCalledWith(savedToday().id, expect.objectContaining({
      status: "LIVE", dayOfWeek: 2, draft: expect.stringContaining("\"weightLbs\":45"),
    }));
  } finally {
    prompt.mockRestore();
  }
});

it("lets one workout be live at a time, and offers to end it when another day starts", async () => {
  mockExtraDays = [plannedMonday];
  mockCatalog = [pushUp];
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  try {
    render(<WorkoutSessionScreen />);
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));

    fireEvent.press(screen.getByRole("tab", { name: /^Monday/ }));
    // The green dot stays on today's tile, the day that's live
    expect(liveDay()).toBe("Tuesday");

    // Start asks to end today's workout first. Dismiss changes nothing.
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    expect(prompt).toHaveBeenLastCalledWith("End today’s workout?",
      "Only one workout can be live at a time. Ending it saves its logged sets to History, then this one starts.",
      expect.any(Array));
    expect(lastButtons(prompt).map((button) => button.text)).toEqual(["Dismiss", "End session"]);
    expect(lastButtons(prompt)[0].onPress).toBeUndefined();
    expect(liveDay()).toBe("Tuesday");
    expect(mockSave).not.toHaveBeenCalled();

    // Play asks the same. End session saves today's sets to History and starts Monday.
    fireEvent.press(screen.getByRole("button", { name: "Play" }));
    await act(async () => {
      lastButtons(prompt).find((button) => button.text === "End session")!.onPress!();
      await settle();
    });
    expect(mockSave).toHaveBeenCalledWith([expect.objectContaining({ exerciseId: 11, setDetails: [{ reps: 10, weightLbs: 40 }] })]);
    expect(liveDay()).toBe("Monday");
    expect(screen.getByRole("button", { name: "Finish" })).toBeTruthy();

    // Today's workout is finished now and stays as it was. Resuming it asks to end Monday's first.
    fireEvent.press(screen.getByRole("tab", { name: /^Tuesday/ }));
    expect(screen.getByText("Saved to History. Press Resume to log more.")).toBeTruthy();
    expect(liveDay()).toBe("Monday");
    expect(screen.getByLabelText("Log Pulldown set 1").props.accessibilityState.checked).toBe(true);
    fireEvent.press(screen.getByRole("button", { name: "Resume" }));
    expect(prompt).toHaveBeenLastCalledWith("End Monday’s workout?",
      "Only one workout can be live at a time. Ending it saves its logged sets to History, then this one resumes.",
      expect.any(Array));
    await act(async () => {
      lastButtons(prompt).find((button) => button.text === "End session")!.onPress!();
      await settle();
    });
    expect(liveDay()).toBe("Tuesday");
    expect(screen.getByLabelText("Log Pulldown set 1").props.accessibilityState.checked).toBe(true);
    // Monday had no sets logged, so nothing more went to History
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockReplace).not.toHaveBeenCalled();
  } finally {
    prompt.mockRestore();
    mockExtraDays = [];
    mockCatalog = [];
  }
});

it("resets a live workout back to the plan after asking", async () => {
  mockCatalog = [pushUp];
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  try {
    render(<WorkoutSessionScreen />);
    // Nothing to reset before Start
    expect(screen.queryByRole("button", resetToday)).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    const { id } = savedToday();
    fireEvent.changeText(screen.getByLabelText("Pulldown, set 1, Reps"), "15");
    fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
    fireEvent.press(editToggle());
    fireEvent.press(screen.getByRole("button", { name: "+ Add Exercise" }));
    fireEvent.changeText(screen.getByLabelText("Search exercises"), "push");
    fireEvent.press(screen.getByRole("checkbox", { name: "Push-up" }));
    fireEvent.press(screen.getByRole("button", { name: /Add to workout/ }));

    // It asks first; No keeps everything
    fireEvent.press(screen.getByRole("button", resetToday));
    expect(prompt).toHaveBeenLastCalledWith("Reset today’s workout?",
      "This clears the timer, every set and change you made, and any exercises you added. The day goes back to your plan.",
      expect.any(Array));
    expect(lastButtons(prompt).map((button) => button.text)).toEqual(["No", "Yes, reset"]);
    expect(lastButtons(prompt)[0].onPress).toBeUndefined();
    expect(screen.getByLabelText("Pulldown, set 1, Reps").props.value).toBe("15");

    // Yes: the day goes back to the plan, and Reset hides until the next Start
    await act(async () => {
      lastButtons(prompt).find((button) => button.text === "Yes, reset")!.onPress!();
      await settle();
    });
    expect(mockDiscard).toHaveBeenCalledWith(`${id}-`);
    expect(screen.queryByRole("button", resetToday)).toBeNull();
    expect(screen.getByRole("button", { name: "Start" }).props.accessibilityState.disabled).toBe(false);
    expect(screen.getByLabelText("Pulldown, set 1, Reps").props.value).toBe("10");
    expect(screen.getByLabelText("Log Pulldown set 1").props.accessibilityState.checked).toBe(false);
    expect(screen.queryByRole("header", { name: "Push-up" })).toBeNull();
    expect(screen.getByLabelText("Session time, 0 seconds")).toBeTruthy();
    expect(getDaySessionState("member").sessions).toEqual({});

    // The backend deletes its copy and History rows too
    await act(async () => { await syncDaySessions("member"); });
    expect(mockDayReset).toHaveBeenCalledWith(id);

    // A new Start is a new workout
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    expect(savedToday().id).not.toBe(id);
    expect(screen.getByRole("button", resetToday)).toBeTruthy();
  } finally {
    prompt.mockRestore();
    mockCatalog = [];
  }
});

it("resets a finished workout and removes it from History", async () => {
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  try {
    render(<WorkoutSessionScreen />);
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    const { id } = savedToday();
    fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Finish" }));
      await settle();
    });
    expect(mockSave).toHaveBeenCalledTimes(1);

    // Reset stays available after Finish
    fireEvent.press(screen.getByRole("button", resetToday));
    expect(prompt).toHaveBeenLastCalledWith("Reset today’s workout?",
      "This removes the workout and its sets from History. The day goes back to your plan.", expect.any(Array));
    await act(async () => {
      lastButtons(prompt).find((button) => button.text === "Yes, reset")!.onPress!();
      await settle();
    });
    // Sets still waiting to upload are dropped, and the backend deletes the ones it has
    expect(mockDiscard).toHaveBeenCalledWith(`${id}-`);
    await act(async () => { await syncDaySessions("member"); });
    expect(mockDayReset).toHaveBeenCalledWith(id);
    expect(screen.getByRole("button", { name: "Start" }).props.accessibilityState.disabled).toBe(false);
    expect(screen.getByLabelText("Log Pulldown set 1").props.accessibilityState.checked).toBe(false);
  } finally {
    prompt.mockRestore();
  }
});

it("resumes a finished workout with its sets, and swaps its History rows for the whole workout at the next Finish", async () => {
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const clock = jest.spyOn(Date, "now").mockReturnValue(10_000);
  try {
    render(<WorkoutSessionScreen />);
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    const { id } = savedToday();
    clock.mockReturnValue(13_000);
    fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
    clock.mockReturnValue(17_000);
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Finish" }));
      await settle();
    });
    expect(mockSave).toHaveBeenCalledTimes(1);
    const [[firstRow]] = mockSave.mock.lastCall!;

    // Resume: the same workout is live again with its set, for 12 hours from now
    clock.mockReturnValue(60_000);
    fireEvent.press(screen.getByRole("button", { name: "Resume" }));
    expect(liveDay()).toBe("Tuesday");
    expect(savedToday()).toMatchObject({
      id, status: "LIVE", startedAt: 10_000, finishedAt: null, finishBy: 60_000 + 12 * 3600_000,
      resumes: [{ finishedAt: 17_000, resumedAt: 60_000 }],
    });
    expect(screen.getByLabelText("Log Pulldown set 1").props.accessibilityState.checked).toBe(true);

    // Its sets are in History already, so Reset says it removes them
    fireEvent.press(screen.getByRole("button", resetToday));
    expect(prompt).toHaveBeenLastCalledWith("Reset today’s workout?",
      "This removes the workout and its sets from History. The day goes back to your plan.", expect.any(Array));

    clock.mockReturnValue(65_000);
    fireEvent.press(screen.getByLabelText("Log Pulldown set 2"));
    clock.mockReturnValue(70_000);
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Finish" }));
      await settle();
    });
    // Finish again swaps the first Finish's row for the whole workout (same id). Set 1 runs to the
    // first Finish (7 s) and set 2 from the Resume to the second Finish (10 s): the 43 s between don't count.
    expect(mockSave).toHaveBeenCalledTimes(1);
    expect(mockReplace).toHaveBeenCalledWith(id, [expect.objectContaining({
      clientSessionId: firstRow.clientSessionId,
      exerciseId: 11,
      startTime: 10_000,
      endTime: 70_000,
      durationSeconds: 17,
      setDetails: [{ reps: 10, weightLbs: 40 }, { reps: 6, weightLbs: 60 }],
    })]);
    expect(liveDay()).toBeNull();
    expect(screen.getByText("Saved to History. Press Resume to log more.")).toBeTruthy();

    // The backend counts the 12 hours from the Resume
    await act(async () => { await syncDaySessions("member"); });
    expect(mockDaySave).toHaveBeenLastCalledWith(id, expect.objectContaining({
      status: "COMPLETE", startedAt: 10_000, resumedAt: 60_000, finishedAt: 70_000,
    }));
  } finally {
    clock.mockRestore();
    prompt.mockRestore();
  }
});

it("runs the session timer with Play, Pause, Continue and Restart, and stops it at Finish", async () => {
  render(<WorkoutSessionScreen />);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  jest.useFakeTimers({ doNotFake: ["setImmediate", "clearImmediate"] });
  try {
    expect(screen.getByText("00:00")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pause timer" })).toBeNull();

    // Play does what Start does
    fireEvent.press(screen.getByRole("button", { name: "Play" }));
    expect(screen.getByRole("button", { name: "Finish" })).toBeTruthy();
    act(() => jest.advanceTimersByTime(65_000));
    expect(screen.getByText("01:05")).toBeTruthy();
    expect(screen.getByLabelText("Session time, 1 minute 5 seconds")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));

    // Paused: the time stands still, and Continue (fading in and out) and Restart appear
    expect(screen.queryByTestId("continue-fading")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Pause timer" }));
    act(() => jest.advanceTimersByTime(10_000));
    expect(screen.getByLabelText("Session time, 1 minute 5 seconds, paused")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Pause timer" })).toBeNull();
    expect(within(screen.getByTestId("continue-fading")).getByRole("button", { name: "Continue timer" })).toBeTruthy();

    // Restart only touches the time: the logged set stays. At 00:00 Continue stops fading.
    fireEvent.press(screen.getByRole("button", { name: "Restart timer" }));
    expect(screen.getByLabelText("Session time, 0 seconds, paused")).toBeTruthy();
    expect(screen.getByLabelText("Log Pulldown set 1").props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole("button", { name: "Continue timer" })).toBeTruthy();
    expect(screen.queryByTestId("continue-fading")).toBeNull();

    // Continue runs it again, and Restart hides
    fireEvent.press(screen.getByRole("button", { name: "Continue timer" }));
    expect(screen.queryByRole("button", { name: "Restart timer" })).toBeNull();
    act(() => jest.advanceTimersByTime(3_000));
    expect(screen.getByLabelText("Session time, 3 seconds")).toBeTruthy();

    // Finish stops it, keeps the total, and brings Play back
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Finish" }));
      await settle();
    });
    act(() => jest.advanceTimersByTime(5_000));
    expect(screen.getByLabelText("Session time, 3 seconds")).toBeTruthy();
    expect(savedToday().timer).toEqual({ elapsedMs: 3_000, runningSince: null });

    // On a finished day Play resumes the workout, and the time goes on from where Finish stopped it
    fireEvent.press(screen.getByRole("button", { name: "Play" }));
    expect(screen.getByRole("button", { name: "Finish" })).toBeTruthy();
    act(() => jest.advanceTimersByTime(2_000));
    expect(screen.getByLabelText("Session time, 5 seconds")).toBeTruthy();
  } finally {
    useRealTimersAgain();
  }
});

it("pauses a rest and plays it on from the same second, with −15s, +15s and End still working", async () => {
  render(<WorkoutSessionScreen />);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  jest.useFakeTimers({ doNotFake: ["setImmediate", "clearImmediate"] });
  const pause = { name: "Pause rest after Pulldown" };
  const play = { name: "Continue rest after Pulldown" };
  try {
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
    act(() => jest.advanceTimersByTime(20_000));
    expect(screen.getByText("1:40")).toBeTruthy();

    // Paused, the countdown stands still, and the pause is saved with the workout
    fireEvent.press(screen.getByRole("button", pause));
    act(() => jest.advanceTimersByTime(60_000));
    expect(screen.getByLabelText("1:40, paused")).toBeTruthy();
    expect(screen.queryByRole("button", pause)).toBeNull();
    expect(savedToday().activeRest).toEqual(expect.objectContaining({ pausedAt: expect.any(Number) }));

    // −15s and +15s change what's left, and it stays paused
    fireEvent.press(screen.getByLabelText("Subtract 15 seconds from rest after Pulldown"));
    act(() => jest.advanceTimersByTime(5_000));
    expect(screen.getByLabelText("1:25, paused")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Add 15 seconds to rest after Pulldown"));
    expect(screen.getByLabelText("1:40, paused")).toBeTruthy();

    // Play carries on from the same second
    fireEvent.press(screen.getByRole("button", play));
    act(() => jest.advanceTimersByTime(10_000));
    expect(screen.getByText("1:30")).toBeTruthy();
    expect(screen.queryByLabelText("1:30, paused")).toBeNull();

    // End works while paused too
    fireEvent.press(screen.getByRole("button", pause));
    fireEvent.press(screen.getByRole("button", { name: "End rest after Pulldown" }));
    expect(screen.getAllByText("Rest 2:00")).toHaveLength(2);
    expect(screen.queryByRole("button", play)).toBeNull();

    // A set logged while a rest is paused starts the next rest as usual, counting (Row's, under Row)
    fireEvent.press(screen.getByLabelText("Log Pulldown set 2"));
    fireEvent.press(screen.getByRole("button", pause));
    fireEvent.press(screen.getByLabelText("Log Row set 1"));
    act(() => jest.advanceTimersByTime(1_000));
    expect(screen.getByText("1:59")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pause rest after Row" })).toBeTruthy();
    expect(screen.queryByRole("button", play)).toBeNull();
  } finally {
    useRealTimersAgain();
  }
});

it("sets the session time by pressing and holding it, only while the workout is live", async () => {
  render(<WorkoutSessionScreen />);
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  jest.useFakeTimers({ doNotFake: ["setImmediate", "clearImmediate"] });
  const wheel = (label: string, actionName: "increment" | "decrement") =>
    fireEvent(screen.getByLabelText(label), "accessibilityAction", { nativeEvent: { actionName } });
  try {
    // Before Start there's nothing to set
    fireEvent(screen.getByLabelText("Session time, 0 seconds"), "longPress");
    expect(screen.queryByText("Session time")).toBeNull();

    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    act(() => jest.advanceTimersByTime(65_000));
    fireEvent(screen.getByLabelText("Session time, 1 minute 5 seconds"), "longPress");
    // The wheels open at the time the timer showed
    expect(screen.getByText("Session time")).toBeTruthy();
    expect(screen.getByLabelText("Hours").props.accessibilityValue).toEqual({ text: "0 hours" });
    expect(screen.getByLabelText("Minutes").props.accessibilityValue).toEqual({ text: "1 minute" });
    expect(screen.getByLabelText("Seconds").props.accessibilityValue).toEqual({ text: "5 seconds" });

    // Scrolling a wheel picks the number that stops in the middle; tapping a number picks it too
    const minutes = screen.getByTestId("minutes-wheel");
    fireEvent(minutes, "contentSizeChange", 58, 60 * 44);
    fireEvent.scroll(minutes, { nativeEvent: { contentOffset: { x: 0, y: 10 * 44 } } });
    fireEvent.press(within(screen.getByTestId("seconds-wheel")).getByText("00"));
    expect(screen.getByLabelText("Minutes").props.accessibilityValue).toEqual({ text: "10 minutes" });
    expect(screen.getByLabelText("Seconds").props.accessibilityValue).toEqual({ text: "0 seconds" });
    // The timer runs on underneath while the wheels are open
    act(() => jest.advanceTimersByTime(20_000));
    fireEvent.press(screen.getByRole("button", { name: "Save time" }));

    // A running timer carries on from the new time. Only the timer changed, not the workout.
    expect(screen.queryByText("Session time")).toBeNull();
    expect(screen.getByLabelText("Session time, 10 minutes")).toBeTruthy();
    act(() => jest.advanceTimersByTime(3_000));
    expect(screen.getByLabelText("Session time, 10 minutes 3 seconds")).toBeTruthy();
    expect(savedToday().timer).toEqual({ elapsedMs: 600_000, runningSince: expect.any(Number) });
    expect(savedToday().status).toBe("LIVE");

    // Saving the time the wheels opened at changes nothing, so the running timer loses no time
    fireEvent(screen.getByLabelText("Session time, 10 minutes 3 seconds"), "longPress");
    act(() => jest.advanceTimersByTime(5_000));
    fireEvent.press(screen.getByRole("button", { name: "Save time" }));
    expect(screen.getByLabelText("Session time, 10 minutes 8 seconds")).toBeTruthy();

    // A paused timer stays paused at the new time
    fireEvent.press(screen.getByRole("button", { name: "Pause timer" }));
    fireEvent(screen.getByLabelText("Session time, 10 minutes 8 seconds, paused"), "longPress");
    wheel("Hours", "increment");
    fireEvent.press(screen.getByRole("button", { name: "Save time" }));
    act(() => jest.advanceTimersByTime(5_000));
    expect(screen.getByLabelText("Session time, 1 hour 10 minutes 8 seconds, paused")).toBeTruthy();

    // Closing the wheels keeps the time as it was
    fireEvent(screen.getByLabelText("Session time, 1 hour 10 minutes 8 seconds, paused"), "longPress");
    wheel("Minutes", "decrement");
    fireEvent.press(screen.getByLabelText("Close session time"));
    expect(screen.queryByText("Session time")).toBeNull();
    expect(screen.getByLabelText("Session time, 1 hour 10 minutes 8 seconds, paused")).toBeTruthy();

    // After Finish the time can't be set
    await act(async () => {
      fireEvent.press(screen.getByRole("button", { name: "Finish" }));
      await settle();
    });
    fireEvent(screen.getByLabelText("Session time, 1 hour 10 minutes 8 seconds"), "longPress");
    expect(screen.queryByText("Session time")).toBeNull();
  } finally {
    useRealTimersAgain();
  }
});

it("finishes a workout nobody finished after 12 hours, ending at its last logged set", async () => {
  // Fake timers from the start, so the screen's once-a-minute check runs on them. The clock starts on a
  // Tuesday morning (the tests' today), so 12 hours later it's still the same day and week.
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  jest.useFakeTimers({ doNotFake: ["setImmediate", "clearImmediate"] });
  jest.setSystemTime(new Date(2026, 11, 15, 7, 0));
  try {
    render(<WorkoutSessionScreen />);
    await act(async () => {
      jest.advanceTimersByTime(0);
      await settle();
    });
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    const startedAt = Date.now();
    act(() => jest.advanceTimersByTime(10 * 60_000));
    fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
    const loggedAt = Date.now();
    expect(mockSave).not.toHaveBeenCalled();

    // Half a day later, with no Finish, the next check (once a minute) finishes it
    jest.setSystemTime(startedAt + 12 * 3600_000 + 1_000);
    await act(async () => {
      jest.advanceTimersByTime(60_000);
      await settle();
    });
    expect(mockSave).toHaveBeenCalledWith([expect.objectContaining({ exerciseId: 11, startTime: startedAt, endTime: loggedAt })]);
    expect(liveDay()).toBeNull();
    expect(screen.getByText("Saved to History. Press Resume to log more.")).toBeTruthy();
    // Its timer stopped at the last set rather than running for 12 hours
    expect(screen.getByLabelText("Session time, 10 minutes")).toBeTruthy();
  } finally {
    useRealTimersAgain();
  }
});
