import "react-native-gesture-handler/jestSetup";
import React from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react-native";
import { FlatList } from "react-native";
import { State } from "react-native-gesture-handler";
import {
  fireGestureHandler,
  getByGestureTestId,
} from "react-native-gesture-handler/jest-utils";
import Equipment from "@/app/(tabs)/(equipment)/equipment";
import {
  clearCache,
  patchCachedMachine,
  setLiveSinceSource,
} from "@/services/resourceCache";
import type { MachineDto, FloorPlanResponse } from "@/services/machineAPI";
import { placeEquipment } from "@/utils/indoorPlacement";
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (cb: () => void) => {
    require("react").useEffect(cb, [cb]);
  },
}));
jest.mock("@/contexts/GymContext", () => ({
  useGym: () => ({ gym: { id: 1, name: "University gym" }, loading: false }),
}));
const mockApi = {
  listAll: jest.fn(),
  getFloorPlans: jest.fn(),
  getFloorPlan: jest.fn(),
};
jest.mock("@/services/machineAPI", () => ({
  machineAPI: new Proxy(
    {},
    {
      get:
        (_t, k: string) =>
        (...args: unknown[]) =>
          mockApi[k as keyof typeof mockApi](...args),
    },
  ),
}));
jest.mock("@/services/websocketService", () => ({
  __esModule: true,
  default: { onConnectionChange: () => () => {}, getConnectedSince: () => 1 },
}));
jest.mock("@/services/sessionAPI", () => ({ sessionAPI: {} }));
jest.mock("@/components/FloorMap", () => {
  const { View, Text } = require("react-native");
  return {
    __esModule: true,
    default: (p: any) => (
      <View>
        <Text testID="map-floor">{String(p.selectedFloorId)}</Text>
        <Text testID="map-selected">{String(p.highlightedEquipmentId)}</Text>
        <Text testID="map-matches">
          {String(p.matchingEquipmentIds?.size ?? -1)}
        </Text>
        <Text testID="map-full-screen">{String(!!p.fullScreen)}</Text>
        <Text testID="map-insets">{`${p.insets?.top}/${p.insets?.bottom}`}</Text>
      </View>
    ),
  };
});
let mockIndoor = false;
jest.mock("@/components/equipment/IndoorMap", () => {
  const { Text } = require("react-native");
  return {
    __esModule: true,
    get indoorMapEnabled() {
      return mockIndoor;
    },
    default: (p: any) => (
      <>
        <Text testID="indoor-map">
          {`${p.floorId}:${p.placed.length}:${p.highlightedEquipmentId}:${p.matchingEquipmentIds?.size ?? -1}`}
        </Text>
        <Text testID="indoor-map-overview">{String(!!p.showAllFloors)}</Text>
        <Text testID="indoor-map-layers">{`${p.is3d}:${p.showMachines}`}</Text>
        <Text testID="indoor-map-bubble-height">{p.bubbleMaxHeight}</Text>
        <Text testID="indoor-map-close" onPress={p.onCloseSelection} />
        <Text
          testID="indoor-map-view"
          onPress={() =>
            p.onViewEquipment(p.placed.find((e: any) => e.machine.id === p.highlightedEquipmentId).machine)
          }
        />
      </>
    ),
  };
});
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual(
    "@react-native-async-storage/async-storage/jest/async-storage-mock",
  ),
);
const cable: MachineDto = {
  id: 1,
  code: "C1",
  name: "Cable Station",
  status: "Available",
  exercise: "Cable Fly",
  exerciseNames: ["Cable Fly", "Face Pull"],
  muscleGroups: ["Chest", "Back"],
  floorX: 100,
  floorY: 100,
};
const treadmill: MachineDto = {
  ...cable,
  id: 2,
  code: "T1",
  name: "Treadmill",
  exercise: "Running",
  exerciseNames: ["Running"],
  muscleGroups: ["Cardio"],
  status: "In Use",
};
const floors: FloorPlanResponse[] = [
  {
    id: 7,
    name: "Ground",
    width: 800,
    height: 600,
    floorNumber: 0,
    imageUrl: null,
    equipment: [cable],
    layout: {
      version: 1,
      areas: [
        {
          id: "pool",
          name: "Indoor pool",
          kind: "pool",
          shape: "rect",
          x: 300,
          y: 300,
          width: 300,
          height: 200,
        },
      ],
    },
  },
  {
    id: 8,
    name: "Level 2",
    width: 800,
    height: 600,
    floorNumber: 1,
    imageUrl: null,
    equipment: [treadmill],
  },
];
const SEARCH = "Search equipment, exercises, or places";
/** Opens the results sheet with a tap on its title. */
const openList = () => fireEvent.press(screen.getByLabelText("Show equipment list"));
const listOpen = () =>
  screen.getByLabelText(/^(Show|Hide) equipment list$/).props
    .accessibilityState.expanded;
/** A pan: BEGAN, ACTIVE, then released at `dy` px with `vy` px/s (negative = up). */
const swipe = (gestureId: string, dy: number, vy: number) =>
  act(async () =>
    fireGestureHandler(getByGestureTestId(gestureId), [
      { state: State.BEGAN, translationY: 0, velocityY: 0 },
      { state: State.ACTIVE, translationY: dy / 2, velocityY: vy },
      { state: State.ACTIVE, translationY: dy, velocityY: vy },
      { state: State.END, translationY: dy, velocityY: vy },
    ]),
  );
const layout = (testID: string, height: number) =>
  fireEvent(
    screen.getByTestId(testID, { includeHiddenElements: true }),
    "layout",
    { nativeEvent: { layout: { x: 0, y: 0, width: 390, height } } },
  );
/** Measured sizes: panel 200, pill 44, closed sheet 76, screen 700, so the sheet travels 416. */
const measure = () => {
  layout("map-top-panel", 200);
  layout("map-top-pill", 44);
  layout("results-sheet-peek", 76);
  layout("equipment-screen", 700);
};
beforeEach(async () => {
  jest.clearAllMocks();
  await clearCache();
  setLiveSinceSource(() => 0);
  mockApi.getFloorPlans.mockResolvedValue(floors);
  mockIndoor = false;
});
it("limits search to Ground until All is selected, then locates a cross-floor result", async () => {
  render(<Equipment />);
  openList();
  await screen.findByText("Cable Station");
  expect(screen.queryByText("Treadmill")).toBeNull();
  expect(screen.getByTestId("map-floor").props.children).toBe("7");
  fireEvent.changeText(screen.getByLabelText(SEARCH), "running");
  expect(screen.queryByText("Cable Station")).toBeNull();
  expect(screen.getByTestId("map-floor").props.children).toBe("7");
  expect(screen.getByText("No matches")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "All levels" }));
  fireEvent.press(screen.getByLabelText(/Treadmill,/));
  expect(screen.getByTestId("map-floor").props.children).toBe("8");
  expect(screen.getByTestId("map-selected").props.children).toBe("2");
  fireEvent.press(screen.getByText("View equipment"));
  expect(mockPush).toHaveBeenCalledWith({
    pathname: "/machine/[id]",
    params: { id: "2" },
  });
});
it("keeps search results when a machine changes occupancy", async () => {
  render(<Equipment />);
  openList();
  await screen.findByText("Cable Station");
  fireEvent.changeText(screen.getByLabelText(SEARCH), "fly");
  fireEvent.press(screen.getByLabelText("Filters, 0 active"));
  expect(screen.queryByText("Availability")).toBeNull();
  fireEvent.press(screen.getByLabelText("Done filtering"));
  expect(screen.getByLabelText("Filters, 0 active")).toBeTruthy();
  expect(screen.getByTestId("map-matches").props.children).toBe("1");
  await act(async () => patchCachedMachine({ ...cable, status: "In Use" }));
  expect(screen.getByText("Cable Station")).toBeTruthy();
  expect(screen.queryByText("In Use")).toBeNull();
  expect(screen.getByTestId("map-floor").props.children).toBe("7");
  expect(screen.getByTestId("map-matches").props.children).toBe("1");
});
it("searches places and clears an empty search", async () => {
  render(<Equipment />);
  openList();
  await screen.findByText("Indoor pool");
  fireEvent.changeText(screen.getByLabelText(SEARCH), "pool");
  expect(screen.getByText("Indoor pool")).toBeTruthy();
  expect(screen.queryByText("Cable Station")).toBeNull();
  fireEvent.changeText(screen.getByLabelText(SEARCH), "not-a-machine");
  expect(screen.getByText("No matches")).toBeTruthy();
  fireEvent.press(screen.getAllByText("Clear filters")[0]);
  expect(screen.getByText("Cable Station")).toBeTruthy();
});
it("lists the machines from the floor plans, not the machine list", async () => {
  // No floors yet: the backend's one "Gym Floor" (id 0) lists every machine, none of them mapped
  mockApi.getFloorPlans.mockResolvedValue([
    { ...floors[0], id: 0, name: "Gym Floor", equipment: [cable, treadmill] },
  ]);
  render(<Equipment />);
  openList();
  await screen.findByText("Cable Station");
  expect(screen.getByText("Treadmill")).toBeTruthy();
  expect(screen.getAllByText("Location not mapped")).toHaveLength(2);
  expect(mockApi.listAll).not.toHaveBeenCalled();
});
describe("full-screen map with sliding panels", () => {
  it("starts with the map full screen, the search panel open and the results closed", async () => {
    render(<Equipment />);
    await screen.findByText("Ground");
    expect(screen.getByText(/Equipment & places/)).toBeTruthy();
    expect(screen.getByTestId("map-full-screen").props.children).toBe("true");
    expect(screen.getByLabelText(SEARCH)).toBeTruthy();
    expect(screen.getByLabelText("Hide search and floors")).toBeTruthy();
    expect(screen.queryByLabelText("Show search and floors")).toBeNull();
    expect(listOpen()).toBe(false);
    // The list is there, under the map's edge, but out of reach until the sheet opens.
    expect(screen.queryByText("Cable Station")).toBeNull();
    expect(
      screen.getByText("Cable Station", { includeHiddenElements: true }),
    ).toBeTruthy();
  });

  it("hides the search panel with its handle and brings it back from the pill", async () => {
    render(<Equipment />);
    await screen.findByText("Ground");
    fireEvent.changeText(screen.getByLabelText(SEARCH), "cable");
    fireEvent.press(screen.getByLabelText("Hide search and floors"));
    expect(screen.queryByLabelText(SEARCH)).toBeNull();
    expect(screen.getByText("Ground · “cable”")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Show search and floors"));
    expect(screen.getByLabelText(SEARCH).props.value).toBe("cable");
    expect(screen.queryByLabelText("Show search and floors")).toBeNull();
  });

  it("swipes the search panel up and away, and pulls it back down", async () => {
    render(<Equipment />);
    await screen.findByText("Ground");
    measure();
    // A short, slow drag springs back.
    await swipe("map-top-panel-drag", -60, -100);
    await waitFor(() => expect(screen.getByLabelText(SEARCH)).toBeTruthy());
    // Dragged three quarters of the way, slowly: it settles hidden.
    await swipe("map-top-panel-drag", -150, -100);
    await waitFor(() => expect(screen.queryByLabelText(SEARCH)).toBeNull());
    expect(screen.getAllByText("Ground").length).toBeGreaterThan(0);
    // A downward flick on the pill brings it back.
    await swipe("map-top-pill-drag", 30, 900);
    await waitFor(() => expect(screen.getByLabelText(SEARCH)).toBeTruthy());
    // An upward flick hides it however short the drag.
    await swipe("map-top-panel-drag", -15, -900);
    await waitFor(() => expect(screen.queryByLabelText(SEARCH)).toBeNull());
  });

  it("opens the results with a swipe up or a tap, over the map", async () => {
    render(<Equipment />);
    await screen.findByText("Ground");
    measure();
    // Slow drag up 250 of 416 px: past halfway, so it opens.
    await swipe("results-sheet-drag", -250, -100);
    await waitFor(() => expect(listOpen()).toBe(true));
    expect(screen.getByText("Cable Station")).toBeTruthy();
    expect(screen.queryByText("Available")).toBeNull();
    // The map keeps its size: the sheet only covers it.
    expect(screen.getByTestId("map-insets").props.children).toBe("200/76");
    // A downward flick closes it.
    await swipe("results-sheet-drag", 40, 900);
    await waitFor(() => expect(listOpen()).toBe(false));
    expect(screen.queryByText("Cable Station")).toBeNull();
    // Tapping the title toggles it.
    openList();
    expect(listOpen()).toBe(true);
    fireEvent.press(screen.getByLabelText("Hide equipment list"));
    expect(listOpen()).toBe(false);
  });

  it("tells the map how much of it the panels cover", async () => {
    render(<Equipment />);
    await screen.findByText("Ground");
    measure();
    expect(screen.getByTestId("map-insets").props.children).toBe("200/76");
    fireEvent.press(screen.getByLabelText("Hide search and floors"));
    // Hidden, only the pill (44) and its 8 px gap remain at the top.
    expect(screen.getByTestId("map-insets").props.children).toBe("52/76");
    layout("results-sheet-peek", 180); // a selection card joined the closed sheet
    expect(screen.getByTestId("map-insets").props.children).toBe("52/180");
  });

  it("closes the list when a result is chosen and keeps its card in the closed sheet", async () => {
    render(<Equipment />);
    openList();
    fireEvent.press(await screen.findByLabelText(/Cable Station,/));
    expect(listOpen()).toBe(false);
    expect(screen.getByTestId("map-selected").props.children).toBe("1");
    expect(screen.getByText("View equipment")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Close selection"));
    expect(screen.queryByText("View equipment")).toBeNull();
  });

  it("starts a new search at the top of the list", async () => {
    const scrollTo = jest.spyOn(FlatList.prototype, "scrollToOffset");
    render(<Equipment />);
    openList();
    await screen.findByText("Cable Station");
    scrollTo.mockClear();
    fireEvent.changeText(screen.getByLabelText(SEARCH), "cable");
    expect(scrollTo).toHaveBeenCalledWith({ offset: 0, animated: false });
    scrollTo.mockClear();
    fireEvent.press(screen.getByLabelText(/Cable Station,/));
    // Choosing a result isn't a new search: the list stays where it was.
    expect(scrollTo).not.toHaveBeenCalled();
    scrollTo.mockRestore();
  });

  it("opens the results when the keyboard's search key is pressed", async () => {
    render(<Equipment />);
    await screen.findByText("Ground");
    fireEvent.changeText(screen.getByLabelText(SEARCH), "fly");
    fireEvent(screen.getByLabelText(SEARCH), "submitEditing");
    expect(listOpen()).toBe(true);
    expect(screen.getByText("Cable Station")).toBeTruthy();
  });
});
describe("Mapbox indoor map (token set)", () => {
  beforeEach(() => {
    mockIndoor = true;
  });
  // Floor pills read "Level N" plus that floor's machine count (list rows say just "Level N").
  const pill = (name: string, count = "\\d+") =>
    screen.queryByText(new RegExp(`^${name}\\s+${count}$`));
  it("uses the indoor Level 1 assignment instead of the backend floor names", async () => {
    render(<Equipment />);
    openList();
    await screen.findByText("Treadmill");
    expect(screen.queryByTestId("map-floor")).toBeNull();
    expect(screen.getByTestId("indoor-map").props.children).toBe("l1:2:undefined:-1");
    expect(screen.queryByText("Ground")).toBeNull();
    expect(screen.queryByText("Indoor pool")).toBeNull();
    expect(screen.getAllByText("Level 1").length).toBeGreaterThan(0);
    expect(screen.queryByText("Location not mapped")).toBeNull();
  });
  it("lists unmapped equipment without adding a map marker", async () => {
    mockApi.getFloorPlans.mockResolvedValue([
      floors[0],
      { ...floors[1], id: 0, name: "Unmapped Equipment" },
    ]);
    render(<Equipment />);
    openList();
    await screen.findByText("Cable Station");
    expect(screen.queryByText("Treadmill")).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "All levels" }));
    expect(screen.getByText("Location not mapped")).toBeTruthy();
    expect(screen.getByTestId("indoor-map").props.children).toBe("l1:1:undefined:-1");
    fireEvent.changeText(screen.getByLabelText(SEARCH), "treadmill");
    expect(screen.getByText("Treadmill")).toBeTruthy();
    expect(screen.queryByText("Cable Station")).toBeNull();
  });
  it("passes search matches and the chosen machine to the map", async () => {
    render(<Equipment />);
    openList();
    await screen.findByText("Treadmill");
    fireEvent.changeText(screen.getByLabelText(SEARCH), "running");
    expect(screen.getByTestId("indoor-map").props.children).toBe("l1:2:undefined:1");
    fireEvent.press(screen.getByLabelText(/Treadmill,/));
    expect(screen.getByTestId("indoor-map").props.children).toBe("l1:2:2:1");
  });
  it("shows a button for each of the five floors and switches the map to it", async () => {
    render(<Equipment />);
    openList();
    await screen.findByText("Treadmill");
    for (const name of ["Level 1", "Level 2", "Level 3", "Level 4", "Level 5"]) expect(pill(name)).toBeTruthy();
    fireEvent.press(screen.getByLabelText(/Treadmill, Level 1/));
    expect(screen.getByTestId("indoor-map").props.children).toBe("l1:2:2:-1");
    // Another floor clears the selection, as the backend floor tabs do.
    fireEvent.press(pill("Level 4")!);
    expect(screen.getByTestId("indoor-map").props.children).toBe("l4:2:undefined:-1");
  });
  it("has the 3D and Machines switches in the top panel, and floor changes keep them", async () => {
    render(<Equipment />);
    openList();
    await screen.findByText("Treadmill");
    const layers = () => screen.getByTestId("indoor-map-layers").props.children;
    const threeD = () => screen.getByRole("switch", { name: "3D view" });
    const machines = () => screen.getByRole("switch", { name: "Show machines" });
    expect(within(screen.getByTestId("map-top-panel")).getByRole("switch", { name: "3D view" })).toBeTruthy();
    expect(threeD().props.accessibilityState.checked).toBe(true);
    expect(machines().props.accessibilityState.checked).toBe(true);
    expect(layers()).toBe("true:true");

    fireEvent.press(threeD());
    fireEvent.press(machines());
    expect(layers()).toBe("false:false");
    expect(threeD().props.accessibilityState.checked).toBe(false);

    fireEvent.press(pill("Level 4")!);
    expect(screen.getByTestId("indoor-map").props.children).toMatch(/^l4:/);
    expect(layers()).toBe("false:false");
    expect(machines().props.accessibilityState.checked).toBe(false);
  });
  it("has no map switches without a Mapbox token", async () => {
    mockIndoor = false;
    render(<Equipment />);
    openList();
    await screen.findByText("Cable Station");
    expect(screen.queryByRole("switch")).toBeNull();
  });
  it("shows the admin's numbered copies, and opens the copied machine", async () => {
    const copy = (n: number, x: number): MachineDto => ({
      ...treadmill,
      id: -(2000 + n),
      typeId: 2,
      copy: n,
      name: `Treadmill #${n}`,
      status: "No live status",
      floorPlanId: 9,
      floorX: x,
      floorY: 100,
    });
    mockApi.getFloorPlans.mockResolvedValue([
      { ...floors[1], id: 9, name: "Level 1", equipment: [copy(1, 100), copy(2, 300)] },
    ]);
    render(<Equipment />);
    openList();
    await screen.findByText("Treadmill #2");
    expect(screen.queryByText("Cable Station")).toBeNull(); // the machines themselves are the catalog
    expect(screen.getByTestId("indoor-map").props.children).toBe("l1:2:undefined:-1");
    fireEvent.press(screen.getByLabelText(/Treadmill #2, Level 1/));
    expect(screen.getByTestId("indoor-map").props.children).toBe("l1:2:-2002:-1");
    fireEvent.press(screen.getByTestId("indoor-map-view"));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/machine/[id]",
      params: { id: "2" },
    });
  });
  it("leaves a mapped machine's details to its bubble, and closes it", async () => {
    render(<Equipment />);
    openList();
    fireEvent.press(await screen.findByLabelText(/^Treadmill,/));
    expect(screen.getByTestId("indoor-map").props.children).toContain(":2:");
    expect(screen.queryByText("View equipment")).toBeNull(); // no second card in the sheet
    fireEvent.press(screen.getByTestId("indoor-map-close"));
    expect(screen.getByTestId("indoor-map").props.children).toContain(":undefined:");
  });
  it("gives the bubble half of the map between the open panels, also while they're hidden", async () => {
    render(<Equipment />);
    openList();
    await screen.findByText("Treadmill");
    measure();
    const half = (700 - 200 - 76) / 2;
    expect(screen.getByTestId("indoor-map-bubble-height").props.children).toBe(half);
    fireEvent.press(screen.getByLabelText("Hide search and floors"));
    expect(screen.getByTestId("indoor-map-bubble-height").props.children).toBe(half);
  });
  it("counts matches per floor and jumps to the floor of a machine picked from the list", async () => {
    const racks: MachineDto[] = Array.from({ length: 60 }, (_, i) => ({
      ...cable,
      id: 100 + i,
      code: `R${i}`,
      name: `Rack ${String(i).padStart(2, "0")}`,
      exercise: "Squat",
      exerciseNames: ["Squat"],
      muscleGroups: ["Legs"],
    }));
    mockApi.getFloorPlans.mockResolvedValue([{ ...floors[0], equipment: racks }]);
    const placed = placeEquipment(racks);
    const last = placed.at(-1)!;
    expect(last.floorId).toBe("l5"); // the zones fill Level 1, then 2, 4 and 5
    render(<Equipment />);
    openList();
    await screen.findByText("Rack 00");
    for (const [name, id] of [["Level 1", "l1"], ["Level 2", "l2"], ["Level 3", "l3"], ["Level 4", "l4"], ["Level 5", "l5"]]) {
      const n = placed.filter((p) => p.floorId === id).length;
      expect(n > 0).toBe(id !== "l3"); // no Fitness on Level 3
      expect(pill(name, String(n))).toBeTruthy();
    }
    fireEvent.changeText(screen.getByLabelText(SEARCH), "Rack 59");
    for (const [name, n] of [["Level 1", "0"], ["Level 2", "0"], ["Level 3", "0"], ["Level 4", "0"], ["Level 5", "1"]])
      expect(pill(name, n)).toBeTruthy();
    expect(screen.getByText("No matches")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "All levels" }));
    fireEvent.press(screen.getByLabelText(/Rack 59, Level 5/));
    expect(screen.getByTestId("indoor-map").props.children).toBe(`l5:60:${last.machine.id}:1`);
  });
});

jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { username: "sam" } }),
}));

describe("level-scoped equipment results", () => {
  const levelButton = (name: string) => within(screen.getByTestId("map-top-panel")).getByRole("button", { name });
  const indoorFloors = (): FloorPlanResponse[] => [
    { ...floors[0], id: 9, name: "Level 1", floorNumber: 1, layout: undefined,
      equipment: [{ ...cable, floorPlanId: 9 }] },
    { ...floors[1], id: 10, name: "Level 2", floorNumber: 2,
      equipment: [{ ...treadmill, floorPlanId: 10 }] },
    { ...floors[1], id: 0, name: "Unmapped Equipment",
      equipment: [{ ...cable, id: 3, name: "Unmapped Bench" }] },
  ];

  it("shows only the selected indoor level, including its count, and All restores every item", async () => {
    mockIndoor = true;
    mockApi.getFloorPlans.mockResolvedValue(indoorFloors());
    render(<Equipment />);
    openList();
    await screen.findByText("Cable Station");
    expect(levelButton("Level 1").props.accessibilityState.selected).toBe(true);
    expect(screen.getByTestId("indoor-map-overview").props.children).toBe("false");
    expect(screen.getByText("Equipment & places (1)")).toBeTruthy();
    expect(screen.queryByText("Treadmill")).toBeNull();
    expect(screen.queryByText("Unmapped Bench")).toBeNull();

    fireEvent.press(levelButton("Level 2"));
    expect(screen.getByText("Treadmill")).toBeTruthy();
    expect(screen.queryByText("Cable Station")).toBeNull();
    expect(screen.getByText("Equipment & places (1)")).toBeTruthy();
    expect(screen.getByTestId("indoor-map").props.children).toMatch(/^l2:/);

    fireEvent.press(levelButton("All levels"));
    expect(levelButton("All levels").props.accessibilityState.selected).toBe(true);
    expect(levelButton("Level 2").props.accessibilityState.selected).toBe(false);
    expect(screen.getByText("Equipment & places (3)")).toBeTruthy();
    expect(screen.getByText("Cable Station")).toBeTruthy();
    expect(screen.getByText("Treadmill")).toBeTruthy();
    expect(screen.getByText("Unmapped Bench")).toBeTruthy();
    // The overview keeps the last selected level ready for returning to it.
    expect(screen.getByTestId("indoor-map-overview").props.children).toBe("true");
    expect(screen.getByTestId("indoor-map").props.children).toMatch(/^l2:/);
  });

  it("leaves a machine picked in All to its bubble, and one without a spot to the sheet's card", async () => {
    mockIndoor = true;
    mockApi.getFloorPlans.mockResolvedValue(indoorFloors());
    render(<Equipment />);
    openList();
    await screen.findByText("Cable Station");
    fireEvent.press(levelButton("All levels"));
    fireEvent.press(screen.getByLabelText(/^Treadmill,/));
    // Still the overview, with the machine's own level as the one to go back to.
    expect(screen.getByTestId("indoor-map-overview").props.children).toBe("true");
    expect(screen.getByTestId("indoor-map").props.children).toBe("l2:2:2:-1");
    expect(screen.queryByText("View equipment")).toBeNull();
    fireEvent.press(screen.getByTestId("indoor-map-close"));
    expect(screen.getByTestId("indoor-map").props.children).toBe("l2:2:undefined:-1");
    expect(screen.getByTestId("indoor-map-overview").props.children).toBe("true");

    openList();
    fireEvent.press(screen.getByLabelText(/^Unmapped Bench,/));
    expect(screen.getByText("View equipment")).toBeTruthy();
  });

  it("preserves a search across level changes and handles an empty level", async () => {
    mockIndoor = true;
    mockApi.getFloorPlans.mockResolvedValue(indoorFloors());
    render(<Equipment />);
    openList();
    await screen.findByText("Cable Station");
    fireEvent.changeText(screen.getByLabelText(SEARCH), "running");
    expect(screen.getByText("No matches")).toBeTruthy();
    expect(screen.getByText("Search results (0)")).toBeTruthy();
    fireEvent.press(levelButton("Level 2"));
    expect(screen.getByLabelText(SEARCH).props.value).toBe("running");
    expect(screen.getByText("Treadmill")).toBeTruthy();
    expect(screen.getByText("Search results (1)")).toBeTruthy();
    fireEvent.press(levelButton("Level 3"));
    expect(screen.getByText("No matches")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Clear search"));
    expect(screen.getByText("No equipment on this level")).toBeTruthy();
    expect(screen.getByText("Equipment & places (0)")).toBeTruthy();
    fireEvent.press(levelButton("All levels"));
    expect(screen.getByText("Equipment & places (3)")).toBeTruthy();
  });

  it("filters backend floor plans and places as well as machines", async () => {
    render(<Equipment />);
    openList();
    await screen.findByText("Cable Station");
    expect(screen.getByText("Indoor pool")).toBeTruthy();
    expect(screen.queryByText("Treadmill")).toBeNull();
    expect(screen.getByText("Equipment & places (2)")).toBeTruthy();
    fireEvent.press(levelButton("Level 2"));
    expect(screen.getByText("Treadmill")).toBeTruthy();
    expect(screen.queryByText("Indoor pool")).toBeNull();
    expect(screen.getByText("Equipment & places (1)")).toBeTruthy();
    fireEvent.press(levelButton("All levels"));
    expect(screen.getByText("Equipment & places (3)")).toBeTruthy();
    expect(screen.getByText("Indoor pool")).toBeTruthy();
    expect(screen.getByText("Cable Station")).toBeTruthy();
    expect(screen.getByText("Treadmill")).toBeTruthy();
  });
});
