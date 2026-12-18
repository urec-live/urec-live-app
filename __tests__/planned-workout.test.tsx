import "react-native-gesture-handler/jestSetup";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Alert } from "react-native";
import WorkoutSessionScreen from "@/app/workout-session";

import type { DayPlanResponse } from "@/services/planAPI";

import { SafeAreaProvider } from "react-native-safe-area-context";

jest.mock("react-native-safe-area-context", () =>
  jest.requireActual("react-native-safe-area-context/jest/mock").default,
);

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
jest.mock("@react-navigation/native", () => ({ usePreventRemove: jest.fn() }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "member" } }) }));
jest.mock("@/contexts/GymContext", () => ({ useGym: () => ({ gym: { id: 1 } }) }));
jest.mock("@/contexts/PlanContext", () => ({
  usePlan: () => ({
    activePlan: { active: true, days: [mockDay] },
    todayPlan: { dayOfWeek: 2 },
    loading: false,
  }),
}));
jest.mock("@/contexts/WorkoutContext", () => ({
  useWorkout: () => ({ currentSession: null, saveWorkoutSessions: mockSave }),
}));
jest.mock("@/hooks/useCachedResource", () => ({ useCachedResource: (key: string) => ({ data: key === "history" ? mockHistory : mockCatalog }) }));
jest.mock("@/services/machineAPI", () => ({ machineAPI: {} }));

jest.mock("@/services/cachedResources", () => ({
  cacheKeys: { planCatalog: () => "catalog", exerciseHistory: () => "history" }, STALE_MS: { user: 30000 }, fetchPlanCatalog: jest.fn(),
}));

it("finishes an empty workout without saving a session", () => {
  mockSave.mockClear();
  render(<WorkoutSessionScreen />);
  fireEvent.press(screen.getByRole("button", { name: "Start" }));
  fireEvent.press(screen.getByRole("button", { name: "Finish" }));

  expect(screen.getByText("Workout ended")).toBeTruthy();
  expect(mockSave).not.toHaveBeenCalled();
});

it("loads per-set and legacy targets in plan order and saves only checked sets", async () => {
  render(<WorkoutSessionScreen />);
  expect(screen.getAllByRole("header").map((header) => header.props.children)).toEqual([
    "Today’s workout", "Pulldown", "Row",
  ]);
  expect(screen.getByLabelText("Pulldown, set 1, Reps").props.value).toBe("10");
  expect(screen.getByLabelText("Pulldown, set 2, Weight (lb)").props.value).toBe("60");
  expect(screen.getByLabelText("Row, set 2, Reps").props.value).toBe("8");
  expect(screen.getByText("Back · Barbell")).toBeTruthy();

  expect(screen.getByLabelText("Log Pulldown set 2").props.accessibilityState.disabled).toBe(true);
  const clock = jest.spyOn(Date, "now").mockReturnValue(10000);
  fireEvent.press(screen.getByRole("button", { name: "Start" }));
  clock.mockReturnValue(13000);
  fireEvent.changeText(screen.getByLabelText("Pulldown, set 2, Weight (lb)"), "62.5");
  fireEvent.press(screen.getByLabelText("Log Pulldown set 2"));
  clock.mockReturnValue(17000);
  fireEvent.press(screen.getByRole("button", { name: "Finish" }));
  clock.mockRestore();

  expect(await screen.findByText("Workout saved")).toBeTruthy();
  expect(mockSave).toHaveBeenCalledWith([expect.objectContaining({
    exerciseId: 11,
    startTime: 10000,
    endTime: 17000,
    durationSeconds: 7,
    setDetails: [{ reps: 6, weightLbs: 62.5 }],
  })]);
});

it("uses grey set history from the same weekday and supports reordering and editing the draft", () => {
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
  fireEvent.changeText(screen.getByLabelText("Pulldown, set 1, Reps"), "11");
  expect(screen.getByLabelText("Previous Reps: 9")).toBeTruthy();
  expect(screen.queryByLabelText("Reorder Pulldown set 2")).toBeNull();
  fireEvent.press(screen.getByLabelText("Add set to Pulldown"));
  expect(screen.getByLabelText("Pulldown, set 3, Reps")).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Remove Pulldown set 3"));
  expect(screen.queryByLabelText("Pulldown, set 3, Reps")).toBeNull();
  fireEvent(screen.getByLabelText("Reorder Row"), "accessibilityAction", { nativeEvent: { actionName: "moveEarlier" } });
  expect(screen.getAllByRole("header").map((header) => header.props.children)).toEqual(["Today’s workout", "Row", "Pulldown"]);
  mockHistory = [];
});

it("offers workout and equipment details for a card", () => {
  render(<WorkoutSessionScreen />);
  fireEvent.press(screen.getByLabelText("About Pulldown"));
  fireEvent.press(screen.getByRole("button", { name: "Open Workout" }));
  fireEvent.press(screen.getByLabelText("About Pulldown"));
  fireEvent.press(screen.getByRole("button", { name: "Open Equipment" }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: "/exercise/[id]", params: { id: 11 } });
  expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: "/workout/equipment/[exercise]" }));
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
  fireEvent.press(screen.getByRole("button", { name: "Start" }));
  fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
  expect(screen.getByText("1 set logged")).toBeTruthy();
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
  expect(screen.getByText("2 sets logged")).toBeTruthy();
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
    fireEvent.press(screen.getByRole("button", { name: "Finish" }));

    expect(await screen.findByText("Workout saved")).toBeTruthy();
    expect(mockSave).toHaveBeenLastCalledWith([
      expect.objectContaining({ exerciseId: 10, setDetails: [{ reps: 8, weightLbs: 50 }] }),
      expect.objectContaining({ exerciseId: 21, setDetails: [{ reps: 8, weightLbs: 35 }] }),
    ]);
  } finally {
    mockDay.items[0] = original;
    mockCatalog = [];
  }
});

it("adds an exercise from the picker to the active workout only", async () => {
  mockCatalog = [
    { id: 30, name: "Push-up", muscleGroup: "Chest", equipmentType: "NONE", loggingMode: "REPS" },
  ];
  try {
    const workout = render(<WorkoutSessionScreen />);
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    fireEvent.press(screen.getByRole("button", { name: "+ Add Exercise" }));
    fireEvent.changeText(screen.getByLabelText("Search exercises"), "push");
    fireEvent.press(screen.getByRole("checkbox", { name: "Push-up" }));
    fireEvent.press(screen.getByRole("button", { name: /Add to workout/ }));

    fireEvent.changeText(screen.getByLabelText("Push-up, set 1, Reps"), "12");
    fireEvent.press(screen.getByLabelText("Log Push-up set 1"));
    fireEvent.press(screen.getByRole("button", { name: "Finish" }));
    expect(await screen.findByText("Workout saved")).toBeTruthy();
    expect(mockSave).toHaveBeenLastCalledWith([
      expect.objectContaining({ exerciseId: 30, setDetails: [{ reps: 12 }] }),
    ]);

    workout.unmount();
    render(<WorkoutSessionScreen />);
    expect(screen.queryByRole("header", { name: "Push-up" })).toBeNull();
  } finally {
    mockCatalog = [];
  }
});

it("puts a rest timer between exercises, on at 2 minutes, and runs it after logged sets", async () => {
  render(<WorkoutSessionScreen />);
  // Reanimated sets up its frame callback registry and registers the cards' callbacks on real timers.
  // Let those run first: faked away, the unmount unregisters a callback that was never registered.
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  // StatusBar keeps its setImmediate handle in a module field. A fake handle later passed to the real
  // clearImmediate throws off Node's immediate count, and Jest hangs after the last test.
  jest.useFakeTimers({ doNotFake: ["setImmediate", "clearImmediate"] });
  try {
    // One timer, between the two exercises, and none above the first
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    expect(screen.queryByLabelText("Rest timer")).toBeNull();
    const toggle = screen.getByLabelText("Rest timer between Pulldown and Row");
    expect(toggle.props.accessibilityState.checked).toBe(true);
    expect(screen.getByText("Rest 2:00")).toBeTruthy();
    const skip = { name: "Skip rest between Pulldown and Row" };

    // A set of the first exercise starts the timer below it
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
    expect(screen.getByText("2:00")).toBeTruthy();
    act(() => jest.advanceTimersByTime(5000));
    expect(screen.getByText("1:55")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Subtract 15 seconds from rest between Pulldown and Row"));
    expect(screen.getByText("1:40")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", skip));
    expect(screen.queryByRole("button", skip)).toBeNull();
    expect(screen.getByText("Rest 2:00")).toBeTruthy();

    // Between rests, ±15s changes the timer's length
    fireEvent.press(screen.getByLabelText("Add 15 seconds to rest between Pulldown and Row"));
    expect(screen.getByText("Rest 2:15")).toBeTruthy();

    // The last exercise uses the timer above it
    fireEvent.press(screen.getByLabelText("Log Row set 1"));
    expect(screen.getByText("2:15")).toBeTruthy();
    act(() => jest.advanceTimersByTime(135000));
    expect(screen.getByText("Rest complete")).toBeTruthy();
    expect(screen.queryByRole("button", skip)).toBeNull();

    // Turned off, a logged set starts no rest
    fireEvent.press(toggle);
    expect(toggle.props.accessibilityState.checked).toBe(false);
    expect(screen.getByText("Rest off")).toBeTruthy();
    expect(screen.queryByLabelText("Add 15 seconds to rest between Pulldown and Row")).toBeNull();
    fireEvent.press(screen.getByLabelText("Log Pulldown set 2"));
    expect(screen.queryByRole("button", skip)).toBeNull();

    // Turned back on it keeps its length, and the workout's last set starts no rest
    fireEvent.press(toggle);
    expect(screen.getByText("Rest 2:15")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Log Row set 2"));
    expect(screen.queryByRole("button", skip)).toBeNull();
    expect(screen.getByText("Rest 2:15")).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});

it("shows no rest timer when the day has a single exercise", () => {
  const items = mockDay.items;
  mockDay.items = [items[1]];
  try {
    render(<WorkoutSessionScreen />);
    fireEvent.press(screen.getByRole("button", { name: "Start" }));
    fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByText(/^Rest/)).toBeNull();
  } finally {
    mockDay.items = items;
  }
});

it("edits a workout note and saves it with the exercise's logged sets", async () => {
  render(<WorkoutSessionScreen />);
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

  fireEvent.press(screen.getByRole("button", { name: "Start" }));
  fireEvent.press(screen.getByLabelText("Log Pulldown set 1"));
  fireEvent.press(screen.getByRole("button", { name: "Finish" }));
  expect(await screen.findByText("Workout saved")).toBeTruthy();
  expect(mockSave).toHaveBeenLastCalledWith([
    expect.objectContaining({ exerciseId: 11, notes: "Seat at 4" }),
  ]);
});
