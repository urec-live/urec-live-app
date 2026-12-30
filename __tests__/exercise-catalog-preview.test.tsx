import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import type WorkoutLibraryType from "@/app/(tabs)/(workout)/workout/library";
import type MachineDetailsType from "@/app/(tabs)/(equipment)/machine/[id]";
import type ExerciseDetailType from "@/screens/exercise-detail";

const mockList = jest.fn();
const mockPush = jest.fn();
const mockParams = jest.fn((): { id?: string } => ({}));

it("provides every catalog movement with all six authored cue phases", () => {
  const catalog = require("@/assets/catalog/urec-exercise-catalog.json");
  for (const exercise of catalog.exercises) {
    for (const phase of ["setup", "startingPosition", "concentric", "bottom", "eccentric", "avoid"]) {
      expect({ exercise: exercise.id, phase, populated: exercise.formCues[phase]?.every((cue: string) => cue.trim().length > 0) && exercise.formCues[phase]?.length > 0 })
        .toEqual({ exercise: exercise.id, phase, populated: true });
    }
    for (const phase of ["startingPosition", "concentric", "bottom", "eccentric"]) {
      const value = exercise.tempo[phase];
      expect({ exercise: exercise.id, phase, valid: typeof value === "number" ? value > 0 : typeof value === "string" && value.trim().length > 0 })
        .toEqual({ exercise: exercise.id, phase, valid: true });
    }
  }
});

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
  useLocalSearchParams: () => mockParams(),
  useFocusEffect: () => undefined,
}));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "sam" } }) }));
jest.mock("@/contexts/GymContext", () => ({ useGym: () => ({ gym: null }) }));
jest.mock("@/contexts/WorkoutContext", () => ({ useWorkout: () => ({ currentSession: null }) }));
jest.mock("@/services/guestWorkouts", () => ({ useGuestCatalog: () => ({}), useGuestData: () => ({ sessions: [] }) }));
jest.mock("@/services/exerciseAPI", () => ({ exerciseAPI: { list: mockList } }));
jest.mock("@/hooks/useCachedResource", () => ({ useCachedResource: () => ({ revalidate: jest.fn() }) }));
jest.mock("@/components/exercise/ExerciseProgressChart", () => () => null);
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"));
jest.mock("expo-image", () => ({ Image: jest.requireActual("react-native").View }));

it("finds the same catalog exercise by name and alias and displays linked detail data", () => {
  const previous = process.env.EXPO_PUBLIC_UREC_EXERCISE_CATALOG_PREVIEW;
  process.env.EXPO_PUBLIC_UREC_EXERCISE_CATALOG_PREVIEW = "1";
  try {
    const { default: WorkoutLibrary } = jest.requireActual<{ default: typeof WorkoutLibraryType }>("@/app/(tabs)/(workout)/workout/library");
    const { default: ExerciseDetail } = jest.requireActual<{ default: typeof ExerciseDetailType }>("@/screens/exercise-detail");
    const library = render(<WorkoutLibrary />);
    expect(screen.getByText("Local catalog preview · 381 exercises")).toBeTruthy();

    const search = screen.getByLabelText("Search exercises");
    fireEvent.changeText(search, "Cable Triceps Pushdown");
    expect(screen.getByText("Cable Triceps Pushdown")).toBeTruthy();
    fireEvent.changeText(search, "cable pressdown");
    fireEvent.press(screen.getByText("Cable Triceps Pushdown"));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/(tabs)/(workout)/exercise/[id]",
      params: { id: "urec-preview-cable-triceps-pushdown" },
    });
    expect(mockList).not.toHaveBeenCalled();

    library.unmount();
    mockParams.mockReturnValue({ id: "urec-preview-cable-triceps-pushdown" });
    const detail = render(<ExerciseDetail />);
    expect(screen.getByLabelText("Equipment demos")).toBeTruthy();
    expect(screen.getAllByText("GIF placeholder").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Movement guide", expanded: true })).toBeTruthy();
    expect(screen.getByText(/Triceps brachii.*medial head/)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: /^About Triceps brachii/ }));
    expect(screen.getByRole("header", { name: "Triceps brachii (long head, lateral head, medial head)" })).toBeTruthy();
    expect(screen.getByText(/straighten the elbow/)).toBeTruthy();
    expect(screen.queryByText("When you use it")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Close muscle info" }));
    expect(screen.queryByText(/straighten the elbow/)).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: /^About Triceps brachii/ }));
    fireEvent.press(screen.getByTestId("muscle-info-backdrop", { includeHiddenElements: true }));
    expect(screen.queryByText(/straighten the elbow/)).toBeNull();
    expect(screen.getAllByText("Cybex Prestige Cable Column")).toHaveLength(2);
    expect(screen.getAllByText("Floor 1").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Add to Plan" })).toBeNull();

    fireEvent.press(screen.getByRole("link", { name: "View Cybex Prestige Cable Column, floor 1" }));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: "/(tabs)/(workout)/machine/[id]", params: { id: "urec-preview-F1-13", fromExerciseId: "urec-preview-cable-triceps-pushdown" },
    });
    fireEvent.press(within(screen.getByLabelText("Equipment demos")).getByRole("link", { name: "Cybex Prestige Cable Column" }));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: "/(tabs)/(workout)/machine/[id]", params: { id: "urec-preview-F1-13", fromExerciseId: "urec-preview-cable-triceps-pushdown" },
    });

    detail.unmount();
    mockParams.mockReturnValue({ id: "urec-preview-F1-44" });
    const { default: MachineDetails } = jest.requireActual<{ default: typeof MachineDetailsType }>("@/app/(tabs)/(equipment)/machine/[id]");
    const machine = render(<MachineDetails />);
    expect(screen.getByRole("header", { name: "Hammer Strength Leg Extension" })).toBeTruthy();
    expect(screen.getByText(/^Floor 1/)).toBeTruthy();
    fireEvent.press(screen.getByRole("link", { name: "View Leg Extension" }));
    expect(mockPush).toHaveBeenLastCalledWith({
      pathname: "/(tabs)/(equipment)/exercise/[id]", params: { id: "urec-preview-leg-extension", fromMachineId: "urec-preview-F1-44" },
    });

    machine.unmount();
    mockParams.mockReturnValue({ id: "urec-preview-barbell-bench-press" });
    const benchPress = render(<ExerciseDetail />);
    expect(screen.getByLabelText("Bench Press demonstration").props.autoplay).toBe(true);
    expect(screen.getByText(/Pectoralis major.*clavicular head/)).toBeTruthy();

    benchPress.unmount();
    mockParams.mockReturnValue({ id: "urec-preview-absolo-crunch" });
    const abSolo = render(<ExerciseDetail />);
    expect(screen.getByRole("tab", { name: "1. Setup", selected: true })).toBeTruthy();
    expect(screen.getByText(/Choose a light soft medicine ball/)).toBeTruthy();
    fireEvent.press(screen.getByRole("tab", { name: "5. Eccentric", selected: false }));
    expect(screen.getByText(/Slowly uncurl/)).toBeTruthy();
    expect(screen.queryByText(/Choose a light soft medicine ball/)).toBeNull();
    expect(screen.getByText(/Bring the ball back toward your chest/)).toBeTruthy();
    expect(screen.getByRole("tab", { name: "5. Eccentric", selected: true })).toBeTruthy();

    abSolo.unmount();
    mockParams.mockReturnValue({ id: "urec-preview-lat-pulldown" });
    render(<ExerciseDetail />);
    expect(screen.queryByText("Tempo")).toBeNull();
    fireEvent.press(screen.getByRole("tab", { name: "3. Concentric" }));
    expect(screen.getByText("Tempo")).toBeTruthy();
    expect(screen.getByText("2 seconds")).toBeTruthy();
    expect(screen.queryByText("Take 2 seconds to pull the bar down.")).toBeNull();
    fireEvent.press(screen.getByRole("tab", { name: "2. Begin" }));
    expect(screen.getByText("1 second")).toBeTruthy();
  } finally {
    if (previous === undefined) delete process.env.EXPO_PUBLIC_UREC_EXERCISE_CATALOG_PREVIEW;
    else process.env.EXPO_PUBLIC_UREC_EXERCISE_CATALOG_PREVIEW = previous;
  }
});

it.each([
  ["barbell-bench-press", "Press upward until your arms are extended while keeping your shoulders supported.", "3. Concentric", "2 seconds"],
  ["rowing", "Drive with your legs, open your hips, then draw the handle toward your lower ribs.", "3. Concentric", "Strong, smooth drive"],
  ["supported-calf-stretch", "Hold a mild stretch in the calf of the back leg while breathing steadily; a static stretch has no concentric repetition.", "4. Hold", "30 seconds"],
  ["box-jump", "Swing your arms and extend your hips and knees to jump onto the box.", "3. Concentric", "Explosive with control"],
])("shows form cues and tempo in the %s Movement guide", (id, cue, phase, tempo) => {
  const previous = process.env.EXPO_PUBLIC_UREC_EXERCISE_CATALOG_PREVIEW;
  process.env.EXPO_PUBLIC_UREC_EXERCISE_CATALOG_PREVIEW = "1";
  try {
    mockParams.mockReturnValue({ id: `urec-preview-${id}` });
    const { default: ExerciseDetail } = jest.requireActual<{ default: typeof ExerciseDetailType }>("@/screens/exercise-detail");
    render(<ExerciseDetail />);
    expect(screen.getByRole("tab", { name: "1. Setup", selected: true })).toBeTruthy();
    fireEvent.press(screen.getByRole("tab", { name: phase }));
    expect(screen.getByText(cue)).toBeTruthy();
    expect(screen.getByText("Tempo")).toBeTruthy();
    expect(screen.getByText(tempo)).toBeTruthy();
  } finally {
    if (previous === undefined) delete process.env.EXPO_PUBLIC_UREC_EXERCISE_CATALOG_PREVIEW;
    else process.env.EXPO_PUBLIC_UREC_EXERCISE_CATALOG_PREVIEW = previous;
  }
});
