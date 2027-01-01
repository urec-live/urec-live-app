import type { ExerciseCatalogMetadata } from "@/services/exerciseCatalogTypes";
import type { ExerciseDemo } from "@/services/exerciseAPI";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
import ExerciseDetail from "@/screens/exercise-detail";

let mockFromMachineId: string | undefined;
const mockPush = jest.fn();
const mockExerciseName = jest.fn(() => "Close Grip Bench Press");
const mockUseGym = jest.fn((): { gym: { id: number; name: string } | null } => ({ gym: { id: 1, name: "UREC" } }));
const mockDemo = jest.fn((): ExerciseDemo | null => null);
const defaultVariations: { id: number; name: string; gifUrl: string | null; demo?: ExerciseDemo }[] = [
  { id: 8, name: "Dumbbell Bench Press", gifUrl: "https://example.com/dumbbell.gif" },
  { id: 9, name: "Bench Press", gifUrl: "https://example.com/barbell.gif" },
  { id: 10, name: "Standing Cable Chest Press", gifUrl: null },
];
const mockVariations = jest.fn(() => defaultVariations);
const mockHistory = [
  { id: 1, exerciseId: 7, exerciseName: "Bench Press", startedAt: "2026-11-09T12:00:00Z", endedAt: "2026-11-09T12:02:00Z", durationSeconds: 120, machineName: null, setDetails: [{ setNumber: 1, weightLbs: 100, reps: 10 }] },
  { id: 2, exerciseId: 8, exerciseName: "Other exercise", startedAt: "2026-11-09T12:00:00Z", endedAt: "2026-11-09T12:02:00Z", durationSeconds: 120, setDetails: [{ setNumber: 1, weightLbs: 500, reps: 10 }] },
];
const mockCatalog = jest.fn<ExerciseCatalogMetadata | null, []>(() => null);
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ id: "7", fromMachineId: mockFromMachineId }), useRouter: () => ({ canGoBack: () => true, back: jest.fn(), push: mockPush }),
  useFocusEffect: jest.fn(), Link: jest.requireActual("react-native").Text,
}));
jest.mock("expo-image", () => ({ Image: require("react-native").View }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@/contexts/WorkoutContext", () => ({ useWorkout: () => ({ currentSession: null }) }));
jest.mock("@/contexts/GymContext", () => ({ useGym: () => mockUseGym() }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "sam" } }) }));
jest.mock("@/hooks/useCachedResource", () => ({ useCachedResource: (key: string | null) => ({
  data: !key ? undefined : key.startsWith("machines-by-exercise:")
    ? [
      { id: 43, name: "Flat Bench 2" },
      { id: 42, name: "Flat Bench 1" },
      { id: 65, name: "Smith Machine" },
    ]
    : key.includes(":plan-catalog") ? mockVariations()
    : key.includes("exercise-history") ? mockHistory : { id: 7, catalog: mockCatalog(), demo: mockDemo(), name: mockExerciseName(), muscleGroup: "Chest", equipmentType: "BARBELL", trainingType: "STRENGTH", loggingMode: "WEIGHT_REPS", instructions: "Set your feet. Press with control.", secondaryMuscles: ["Triceps"] },
  loading: false, error: null, revalidate: jest.fn(),
}) }));
jest.mock("@/components/exercise/ExerciseProgressChart", () => () => null);
jest.mock("@/components/exercise/PinnedExerciseNote", () => () => {
  const { Text } = require("react-native"); return <Text>Pinned note editor</Text>;
});
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"));

it("shows records and the last trained date without a start action", () => {
  render(<ExerciseDetail />);
  fireEvent.press(screen.getByRole("tab", { name: "Lifetime bests" }));
  expect(screen.getByText("100 lbs")).toBeTruthy();
  expect(screen.queryByText("500 lbs")).toBeNull();
  fireEvent.press(screen.getByText("Set records"));
  expect(screen.getByText("10 reps")).toBeTruthy();
  fireEvent.press(screen.getByRole("tab", { name: "Session history" }));
  expect(screen.getByText(/^Last trained Nov/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Start exercise" })).toBeNull();
});
it("opens a timeline entry and the movement guide and switches to the pinned note", () => {
  render(<ExerciseDetail />);
  expect(screen.getByRole("tab", { name: "Progress over time", selected: true })).toBeTruthy();
  fireEvent.press(screen.getByRole("tab", { name: "Session history" }));
  fireEvent.press(screen.getByRole("button", { name: /Workout details/ }));
  expect(screen.getByText("100 lbs × 10")).toBeTruthy();
  expect(screen.queryByText("Other exercise")).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Movement guide" }));
  expect(screen.queryByText(/Set your feet/)).toBeNull();
  expect(screen.queryByText(/Press with control/)).toBeNull();
  expect(screen.queryByText("No demonstration available yet.")).toBeNull();
  fireEvent.press(screen.getByRole("tab", { name: "Pinned note" }));
  expect(screen.getByText("Pinned note editor")).toBeTruthy();
});

it("shows one demo per equipment type and opens a representative machine", () => {
  render(<ExerciseDetail />);
  expect(screen.getByLabelText("Equipment demos")).toBeTruthy();
  expect(screen.getAllByText("GIF placeholder")).toHaveLength(2);
  fireEvent.press(screen.getByRole("link", { name: "Flat Bench" }));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/(tabs)/(workout)/machine/[id]", params: { id: "42", fromExerciseId: "7" } });
  fireEvent.press(screen.getByRole("link", { name: "Smith Machine" }));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/(tabs)/(workout)/machine/[id]", params: { id: "65", fromExerciseId: "7" } });
});

it("shows a catalog equipment demo without a machine link when no gym is connected", () => {
  mockUseGym.mockReturnValueOnce({ gym: null });
  render(<ExerciseDetail />);
  expect(screen.getByText("GIF placeholder")).toBeTruthy();
  expect(screen.getByText("Barbell")).toBeTruthy();
  expect(screen.queryAllByRole("link")).toHaveLength(0);
});

it.each([true, false])("shows variation-specific GIFs for chest press with gym connected: %s", hasGym => {
  mockUseGym.mockReturnValueOnce({ gym: hasGym ? { id: 1, name: "UREC" } : null });
  mockExerciseName.mockReturnValueOnce("Machine Chest Press");
  render(<ExerciseDetail />);

  expect(screen.queryByText("Equipment variations")).toBeNull();
  expect(screen.queryByText("Swipe to browse variations")).toBeNull();
  expect(screen.getByLabelText("Dumbbell Bench Press demonstration").props.source)
    .toEqual({ uri: "https://example.com/dumbbell.gif" });
  expect(screen.getByLabelText("Bench Press demonstration").props.source)
    .toEqual({ uri: "https://example.com/barbell.gif" });
  expect(screen.getByLabelText("Machine Chest Press demonstration").props.autoplay).toBe(true);
  expect(screen.getByLabelText("Standing Cable Chest Press demonstration")).toBeTruthy();
  fireEvent.press(screen.getByRole("link", { name: "Cable station" }));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/(tabs)/(workout)/exercise/[id]", params: { id: 10 } });
});

it("plays the bundled demo on the active chest press slide without catalog media", () => {
  mockExerciseName.mockReturnValueOnce("Machine Chest Press");
  mockVariations.mockReturnValueOnce([]);
  render(<ExerciseDetail />);

  const machine = screen.getByLabelText("Machine Chest Press demonstration");
  const cable = screen.getByLabelText("Standing Cable Chest Press demonstration");
  expect(machine.props.autoplay).toBe(true);
  expect(cable.props.autoplay).toBe(false);
  expect(screen.getByLabelText("Dumbbell Bench Press demonstration")).toBeTruthy();
  expect(screen.getByLabelText("Bench Press demonstration")).toBeTruthy();
});

it.each([
  ["Incline Chest Press Machine", "Incline Selectorized Press", "Incline Barbell Press"],
  ["Incline Bench Press", "Incline Barbell Press", "Incline Dumbbell Press"],
  ["Incline Dumbbell Press", "Incline Dumbbell Press", "Incline Barbell Press"],
])("plays the current GIF before alternatives on the %s exercise screen", (name, currentDemo, firstDemo) => {
  mockExerciseName.mockReturnValueOnce(name);
  mockUseGym.mockReturnValueOnce({ gym: null });
  mockVariations.mockReturnValueOnce([
    { id: 12, name: "Incline Band Press", gifUrl: null },
    { id: 13, name: "Incline Chest Press", gifUrl: null },
  ]);
  render(<ExerciseDetail />);

  expect(screen.getAllByLabelText(/^Incline .* demonstration$/)).toHaveLength(8);
  expect(screen.getByLabelText(`${currentDemo} demonstration`).props.autoplay).toBe(true);
  expect(screen.queryByRole("link", { name: "Weight stack machine" })).toBeNull();
  expect(screen.getByLabelText("Demo 1 of 8")).toBeTruthy();
  expect(screen.getByLabelText(`${firstDemo} demonstration`).props.autoplay).toBe(false);
  fireEvent.scroll(screen.getByLabelText("Equipment demos"), {
    nativeEvent: { contentOffset: { x: 10_000, y: 0 } },
  });
  expect(screen.getByLabelText("Demo 8 of 8")).toBeTruthy();
  expect(screen.getByLabelText("Incline Band Press demonstration").props.autoplay).toBe(true);
  fireEvent.press(screen.getByRole("link", { name: "Resistance band" }));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/(tabs)/(workout)/exercise/[id]", params: { id: 12 } });
});

it("opens the plan editor with the selected exercise", () => {
  render(<ExerciseDetail />);
  fireEvent.press(screen.getByRole("button", { name: "Add to Plan" }));
  expect(mockPush).toHaveBeenLastCalledWith({
    pathname: "/settings/plan", params: { addExerciseId: "7" },
  });
});

function apiCatalog(): ExerciseCatalogMetadata {
  return {
    id: "lat-pulldown", name: "Lat Pulldown", aliases: ["Lat Pull-Down"], muscleGroups: ["Back"],
    muscles: { primary: ["lat"] },
    muscleDefinitions: { lat: { muscle: "Latissimus dorsi", regionsOrHeads: [], description: "Draws the upper arm toward the body.", useCase: "Pulling a heavy door closed." } },
    formCues: { setup: ["Secure your thighs under the pads."], startingPosition: [], concentric: ["Drive your elbows down."], bottom: [], eccentric: [], avoid: [] },
    tempo: { startingPosition: 1, concentric: 2, bottom: 3, eccentric: 4 },
  };
}

it("renders API catalog cues, tempo and muscle information with local preview disabled", () => {
  expect(process.env.EXPO_PUBLIC_UREC_EXERCISE_CATALOG_PREVIEW).not.toBe("1");
  mockCatalog.mockReturnValue(apiCatalog());
  render(<ExerciseDetail />);
  fireEvent.press(screen.getByRole("button", { name: "Movement guide" }));
  expect(screen.getByText("Secure your thighs under the pads.")).toBeTruthy();
  fireEvent.press(screen.getByRole("tab", { name: "3. Concentric" }));
  expect(screen.getByText("Drive your elbows down.")).toBeTruthy();
  expect(screen.getByText("2 seconds")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "About Latissimus dorsi" }));
  expect(screen.getByText("Draws the upper arm toward the body.")).toBeTruthy();
  expect(screen.queryByText("Everyday use")).toBeNull();
  expect(screen.queryByText("Pulling a heavy door closed.")).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Close muscle info" }));
  expect(screen.queryByText("Pulling a heavy door closed.")).toBeNull();
  mockCatalog.mockReturnValue(null);
});

it("keeps missing API guidance empty instead of rendering empty form tabs", () => {
  const catalog = apiCatalog();
  catalog.formCues = { setup: [], startingPosition: [], concentric: [], bottom: [], eccentric: [], avoid: [] };
  catalog.tempo = {};
  catalog.muscleDefinitions.lat.description = "";
  catalog.muscleDefinitions.lat.useCase = "";
  mockCatalog.mockReturnValue(catalog);
  render(<ExerciseDetail />);
  fireEvent.press(screen.getByRole("button", { name: "Movement guide" }));
  expect(screen.queryByText("Form cues")).toBeNull();
  expect(screen.queryByText("Tempo")).toBeNull();
  expect(screen.queryByRole("button", { name: "About Latissimus dorsi" })).toBeNull();
  expect(screen.getByText("Latissimus dorsi")).toBeTruthy();
  mockCatalog.mockReturnValue(null);
});

it("renders API cadence guidance without appending a seconds unit", () => {
  const catalog = apiCatalog();
  catalog.tempo = { concentric: "Strong, smooth drive", eccentric: "Relaxed recovery; about twice the drive time" };
  mockCatalog.mockReturnValue(catalog);
  try {
    render(<ExerciseDetail />);
    fireEvent.press(screen.getByRole("button", { name: "Movement guide" }));
    fireEvent.press(screen.getByRole("tab", { name: "3. Concentric" }));
    expect(screen.getByText("Strong, smooth drive")).toBeTruthy();
    expect(screen.queryByText("Strong, smooth drive seconds")).toBeNull();
    fireEvent.press(screen.getByRole("tab", { name: "5. Eccentric" }));
    expect(screen.getByText("Relaxed recovery; about twice the drive time")).toBeTruthy();
  } finally {
    mockCatalog.mockReturnValue(null);
  }
});

it("shows the originating equipment without an enabled return link", () => {
  mockFromMachineId = "42";
  render(<ExerciseDetail />);
  expect(screen.getByText("Flat Bench")).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Flat Bench" })).toBeNull();
  fireEvent.press(screen.getByRole("link", { name: "Smith Machine" }));
  expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/(tabs)/(workout)/machine/[id]", params: { id: "65", fromExerciseId: "7" } });
  mockFromMachineId = undefined;
});


it("puts the originating equipment first while preserving the other cards", () => {
  mockFromMachineId = "65";
  try {
    render(<ExerciseDetail />);
    const gallery = screen.getByLabelText("Equipment demos");
    const { within } = require("@testing-library/react-native");
    expect(within(gallery).getAllByText(/^(Smith Machine|Flat Bench)$/).map((node: { props: { children: string } }) => node.props.children))
      .toEqual(["Smith Machine", "Flat Bench"]);
  } finally {
    mockFromMachineId = undefined;
  }
});

it("keeps the originating numbered machine as its equipment type representative", () => {
  mockFromMachineId = "43";
  try {
    render(<ExerciseDetail />);
    expect(screen.getByText("Flat Bench")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Flat Bench" })).toBeNull();
  } finally {
    mockFromMachineId = undefined;
  }
});

// ── 3D demos ─────────────────────────────────────────────────────────────────

const demo3d = (key: string): ExerciseDemo => ({
  lead: "side",
  loopMs: 7000,
  views: ["front", "side", "back"].map(view => ({
    view, label: view, url: `/api/exercise-demos/${key}/${view}.webp`, posterUrl: `/api/exercise-demos/${key}/${view}-poster.webp`,
  })),
});
const loops = () => screen.queryAllByTestId("demo-loop").map(image => image.props.source.uri.split("/").slice(-2).join("/"));

describe("with a 3D demo", () => {
  beforeEach(() => mockDemo.mockReturnValue(demo3d("close-grip-bench-press")));
  afterEach(() => {
    mockDemo.mockReturnValue(null);
    mockFromMachineId = undefined;
  });

  it("shows it once, with the exercise's machines under it", () => {
    render(<ExerciseDetail />);

    expect(loops()).toEqual(["close-grip-bench-press/side.webp"]);
    expect(screen.queryByText("GIF placeholder")).toBeNull();
    expect(screen.queryByLabelText("Equipment demos")).toBeNull();
    fireEvent.press(screen.getByRole("link", { name: "Flat Bench" }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/(tabs)/(workout)/machine/[id]", params: { id: "42", fromExerciseId: "7" } });
    fireEvent.press(screen.getByRole("link", { name: "Smith Machine" }));
    expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/(tabs)/(workout)/machine/[id]", params: { id: "65", fromExerciseId: "7" } });
  });

  it("doesn't link back to the machine the member came from", () => {
    mockFromMachineId = "65";
    render(<ExerciseDetail />);

    expect(screen.getByText("Smith Machine")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Smith Machine" })).toBeNull();
    expect(screen.getByRole("link", { name: "Flat Bench" })).toBeTruthy();
  });

  it("shows it without a gym", () => {
    mockUseGym.mockReturnValue({ gym: null });
    try {
      render(<ExerciseDetail />);
      expect(loops()).toEqual(["close-grip-bench-press/side.webp"]);
      expect(screen.queryAllByRole("link")).toHaveLength(0);
      // The equipment is in the page's header already
      expect(screen.queryByText("Barbell")).toBeNull();
    } finally {
      mockUseGym.mockReturnValue({ gym: { id: 1, name: "UREC" } });
    }
  });

  it("is the variation to show when its other names have no pictures", () => {
    mockExerciseName.mockReturnValue("Bench Press");
    mockDemo.mockReturnValue(null);
    mockVariations.mockReturnValue([
      { id: 11, name: "Smith Machine Bench Press", gifUrl: null },
      { id: 12, name: "Smith Machine Chest Press", gifUrl: null, demo: demo3d("smith-machine-bench-press") },
    ]);
    try {
      render(<ExerciseDetail />);
      fireEvent.press(screen.getByRole("link", { name: "Smith machine + bench" }));
      expect(mockPush).toHaveBeenLastCalledWith({ pathname: "/(tabs)/(workout)/exercise/[id]", params: { id: 12 } });
    } finally {
      mockExerciseName.mockReturnValue("Close Grip Bench Press");
      mockVariations.mockReturnValue(defaultVariations);
    }
  });

  it("takes the flat GIF's place among the bench press variations, one playing at a time", () => {
    mockExerciseName.mockReturnValue("Bench Press");
    mockDemo.mockReturnValue(demo3d("barbell-bench-press"));
    try {
      render(<ExerciseDetail />);
      expect(loops()).toEqual(["barbell-bench-press/side.webp"]);
      expect(screen.queryByLabelText("Bench Press demonstration")).toBeNull();
      const dumbbell = () => screen.getByLabelText("Dumbbell Bench Press demonstration").props.autoplay;
      expect(dumbbell()).toBe(false);

      // Swipe on to the dumbbells
      expect(screen.getAllByLabelText(/^Demo \d of 4$/)).toHaveLength(4);
      const width = require("react-native").Dimensions.get("window").width - 40;
      fireEvent.scroll(screen.getByLabelText("Equipment demos"), { nativeEvent: { contentOffset: { x: width * 2, y: 0 } } });
      expect(loops()).toEqual([]);
      expect(dumbbell()).toBe(true);
    } finally {
      mockExerciseName.mockReturnValue("Close Grip Bench Press");
    }
  });
});
