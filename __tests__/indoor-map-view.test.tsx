import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import { Dimensions } from "react-native";
import IndoorMap from "@/components/equipment/IndoorMap";
import {
  centreShowing,
  INDOOR_FLOORS,
  INDOOR_OVERVIEW,
  OPEN_CLASSES,
  squareAround,
  toLngLat,
  zoomToFit,
} from "@/constants/indoorVenue";
import { EQUIPMENT_KINDS } from "@/utils/equipmentKind";

// The real package is native ESM that Jest can't load; plain Views keep the props we check.
jest.mock("@rnmapbox/maps", () => {
  const { createElement } = require("react");
  const { View } = require("react-native");
  const el = (name: string) => (p: { id?: string }) =>
    createElement(View, { ...p, testID: p.id ? `${name}:${p.id}` : name });
  return {
    __esModule: true,
    default: { setAccessToken: jest.fn(), setTelemetryEnabled: jest.fn() },
    MapView: el("map"),
    Camera: el("camera"),
    CameraGestureObserver: el("gestures"),
    StyleImport: el("import"),
    ShapeSource: el("source"),
    FillLayer: el("layer"),
    Images: el("images"),
    MarkerView: el("marker"),
    LineLayer: el("layer"),
    SymbolLayer: el("layer"),
    CircleLayer: el("layer"),
  };
});

jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));

const camera = () => screen.getByTestId("camera").props;
const bench = { id: 1, code: "M1", name: "Bench #2", status: "Available", exercise: "Bench Press" };
const placed = [{ machine: bench, floorId: "l1", at: [60, 10] as [number, number] }];
const floor = (id: string) => INDOOR_FLOORS.find((f) => f.id === id)!;
const HEIGHT = 800;
const NO_PADDING = { paddingTop: 0, paddingBottom: 0, paddingLeft: 0, paddingRight: 0 };
const opening = (id: string) => zoomToFit(floor(id).view.side, Dimensions.get("window").width - 32);
/** The camera shows `at` on its middle line, `y` from the top, and leaves no padding on the map. */
const expectShows = (at: [number, number], y: number, zoom: number, pitch = 50, heading = 270) => {
  const [lng, lat] = toLngLat(centreShowing(at, y, { height: HEIGHT, zoom, pitch, heading }));
  expect(camera().centerCoordinate[0]).toBeCloseTo(lng, 9);
  expect(camera().centerCoordinate[1]).toBeCloseTo(lat, 9);
  expect(camera().zoomLevel).toBe(zoom);
  expect(camera().pitch).toBe(pitch);
  expect(camera().padding).toEqual(NO_PADDING);
  expect(camera().bounds).toBeUndefined();
};
// A floor opens in the middle of what the panels (100 and 80) leave free, at the old north-up zoom, which
// is also as far out as it goes.
const expectFloorView = (id: string) => {
  expectShows(floor(id).view.centre, (100 + HEIGHT - 80) / 2, opening(id));
  expect(camera().minZoomLevel).toBe(opening(id));
};
// The bubble's card (200), pointer and gap (31.5) fit between the top panel (100) and the machine.
const BENCH_Y = 100 + 8 + 200 + 31.5;
const expectBench = (pitch = 50, heading = 270) => expectShows([60, 10], BENCH_Y, 20.9, pitch, heading);
const map = () => screen.getByTestId("map").props;
const shade = () => screen.getByTestId("layer:indoor-shade").props;
// The screen's defaults; its top panel holds the 3D and Machines switches (equipment-tab.test.tsx).
const base = {
  placed,
  floorId: "l1",
  insets: { top: 100, bottom: 80 },
  height: HEIGHT,
  bubbleMaxHeight: 200,
  is3d: true,
  showMachines: true,
  onSelectEquipment: jest.fn(),
  onCloseSelection: jest.fn(),
  onViewEquipment: jest.fn(),
};
const BADGE_LAYERS = ["dots", "names", "badges", "selected"].map((name) => `equipment-${name}`);
const layer = (id: string) => screen.getByTestId(`layer:${id}`).props;
const features = () => screen.getByTestId("source:equipment").props.shape.features;
beforeEach(() => jest.clearAllMocks());

it("starts facing the way members walk in, rotatable and kept on the building", () => {
  render(<IndoorMap {...base} />);
  expect(camera().defaultSettings).toEqual({ heading: 270 }); // north-up turned 90° clockwise
  expect(camera().heading).toBeUndefined(); // later fits keep the member's rotation
  // Mapbox keeps the whole (flat, north-up) screen inside maxBounds; the building's own outline forced
  // a close-up. A square as tall as the screen at the opening zoom, plus a tenth, holds the opening view.
  const { width, height } = Dimensions.get("window");
  const { view } = floor("l1");
  expect(camera().maxBounds).toEqual(
    squareAround(view.centre, (1.1 * Math.max(width, height) * view.side) / (width - 32)),
  );
  expectFloorView("l1"); // opens at the old north-up zoom, and can't zoom out past it
  expect(map().rotateEnabled).not.toBe(false); // rnmapbox's default is on
  expect(screen.queryByRole("switch")).toBeNull(); // the switches live in the top panel now
});

it("draws the same machine badges in 3D with shaded rooms and in flat 2D", () => {
  render(<IndoorMap {...base} />);
  expect(camera().pitch).toBe(50);
  expect(map().pitchEnabled).toBe(true);
  // Closed rooms are shaded instead of walled in; open floor (Fitness, courts...) isn't.
  expect(screen.queryByTestId("layer:indoor-walls")).toBeNull();
  expect(shade().style.fillOpacity).toBeGreaterThan(0);
  expect(shade().filter).toContainEqual(["match", ["get", "class"], OPEN_CLASSES, false, true]);
  expect(OPEN_CLASSES).toContain("strength");
  for (const id of BADGE_LAYERS) expect(layer(id)).toBeTruthy();

  screen.rerender(<IndoorMap {...base} is3d={false} />);
  expect(camera().pitch).toBe(0);
  expect(map().pitchEnabled).toBe(false);
  expect(shade().style.fillOpacity).toBe(0);
  for (const id of BADGE_LAYERS) expect(layer(id)).toBeTruthy();
  expect(camera().heading).toBeUndefined(); // 2D keeps the rotation too
});

it("hides and shows the machines, in 3D and in 2D", () => {
  render(<IndoorMap {...base} showMachines={false} />);
  expect(screen.queryByTestId("source:equipment")).toBeNull();
  expect(screen.queryByTestId("layer:equipment-badges")).toBeNull();
  expect(shade().style.fillOpacity).toBeGreaterThan(0); // only the machines go
  screen.rerender(<IndoorMap {...base} showMachines={false} is3d={false} />);
  expect(screen.queryByTestId("layer:equipment-dots")).toBeNull();

  screen.rerender(<IndoorMap {...base} is3d={false} />);
  expect(screen.getByTestId("layer:equipment-dots")).toBeTruthy();
});

it("fits the shown floor and filters every layer to it", () => {
  render(<IndoorMap {...base} />);
  expectFloorView("l1");
  const l1 = camera().centerCoordinate;
  const l1Limit = camera().maxBounds;
  screen.rerender(<IndoorMap {...base} insets={{ top: 100, bottom: 80 }} />);
  // Same objects on every render, or live updates would move the map.
  expect(camera().centerCoordinate).toBe(l1);
  expect(camera().maxBounds).toBe(l1Limit);
  screen.rerender(<IndoorMap {...base} floorId="l4" />);
  expectFloorView("l4");
  expect(JSON.stringify(screen.getByTestId("layer:indoor-rooms").props.filter)).toContain('"l4"');
  expect(JSON.stringify(shade().filter)).toContain('"l4"');
  for (const id of BADGE_LAYERS) expect(JSON.stringify(layer(id).filter)).toContain('"l4"');
  const l4Zoom = camera().minZoomLevel;
  screen.rerender(<IndoorMap {...base} floorId="l5" />);
  expect(camera().minZoomLevel).toBeGreaterThan(l4Zoom); // the smaller floor opens closer
});

// A camera change as CameraGestureObserver reports it: user interaction is a gesture or the fling
// or double-tap zoom animation it started; anything else is the app's own camera moves.
const change = (center: number[], zoom: number, isUserInteraction: boolean, pitch = 50, heading = 270) =>
  screen.getByTestId("gestures").props.onCameraChanged({
    nativeEvent: {
      properties: { center, zoom, heading, pitch, bounds: { ne: center, sw: center }, isUserInteraction },
      gestures: { isGestureActive: isUserInteraction },
      timestamp: 0,
    },
  });
const pinch = (center: number[], zoom: number) => change(center, zoom, true);
const fit = (center: number[], zoom: number) => change(center, zoom, false);
const rest = () => map().onMapIdle({});
const expectBackAt = (center: number[], zoom: number) => {
  expect(camera().centerCoordinate).toEqual(center);
  expect(camera().zoomLevel).toBe(zoom);
  expect(camera().padding).toEqual(NO_PADDING);
  expect(camera().heading).toBeUndefined(); // rotation stays as the member left it
};

it("returns to where the member left each floor", () => {
  render(<IndoorMap {...base} />);
  pinch([-80.4231, 37.2182], 19.2);
  pinch([-80.4232, 37.2183], 19.6); // the fling or zoom animation that follows counts too
  rest();
  screen.rerender(<IndoorMap {...base} floorId="l4" />);
  expectFloorView("l4"); // never moved here: opens fitted
  screen.rerender(<IndoorMap {...base} floorId="l1" />);
  expectBackAt([-80.4232, 37.2183], 19.6);
  expect(camera().pitch).toBe(50);
  expect(camera().minZoomLevel).toBe(opening("l1"));

  // Moving again updates it; 3D off keeps the spot and only flattens it.
  pinch([-80.4229, 37.2181], 20.1);
  rest();
  screen.rerender(<IndoorMap {...base} is3d={false} />);
  expectBackAt([-80.4229, 37.2181], 20.1);
  expect(camera().pitch).toBe(0);
  // A panel sliding doesn't move a restored view: the same stop, so nothing is re-applied.
  const center = camera().centerCoordinate;
  screen.rerender(<IndoorMap {...base} is3d={false} insets={{ top: 0, bottom: 80 }} />);
  expect(camera().centerCoordinate).toBe(center);

  // Each floor keeps its own.
  screen.rerender(<IndoorMap {...base} floorId="l4" />);
  pinch([-80.4235, 37.2186], 18.9);
  rest();
  screen.rerender(<IndoorMap {...base} floorId="l1" />);
  expectBackAt([-80.4229, 37.2181], 20.1);
  screen.rerender(<IndoorMap {...base} floorId="l4" />);
  expectBackAt([-80.4235, 37.2186], 18.9);
});

it("remembers only the member's own moves, on the floor they made them", () => {
  render(<IndoorMap {...base} />);
  // The opening fit and its animation aren't the member's doing.
  fit([-80.4231, 37.2182], 18);
  rest();
  screen.rerender(<IndoorMap {...base} floorId="l4" />);
  screen.rerender(<IndoorMap {...base} floorId="l1" />);
  expectFloorView("l1");

  // A fling on Level 1, with Level 4 tapped while it still glides: the frames already on their way
  // belong to Level 1, and Level 4's own fit doesn't count.
  pinch([-80.4231, 37.2182], 19.4);
  screen.rerender(<IndoorMap {...base} floorId="l4" />);
  pinch([-80.4233, 37.2184], 19.4);
  fit([-80.4235, 37.2186], 17.8);
  rest();
  screen.rerender(<IndoorMap {...base} floorId="l5" />);
  screen.rerender(<IndoorMap {...base} floorId="l4" />);
  expectFloorView("l4");
  screen.rerender(<IndoorMap {...base} floorId="l1" />);
  expectBackAt([-80.4233, 37.2184], 19.4);
});

it("starts a new gesture on the floor it's on, once the map has come to rest", () => {
  render(<IndoorMap {...base} />);
  pinch([-80.4231, 37.2182], 19.4); // the last frame of a gesture is still user interaction
  rest();
  // Level 4 opens on the same square as Level 1, so the switch may not move the camera at all.
  screen.rerender(<IndoorMap {...base} floorId="l4" />);
  pinch([-80.4235, 37.2186], 18.6);
  screen.rerender(<IndoorMap {...base} floorId="l1" />);
  expectBackAt([-80.4231, 37.2182], 19.4);
  screen.rerender(<IndoorMap {...base} floorId="l4" />);
  expectBackAt([-80.4235, 37.2186], 18.6);
});

it("focuses a selection with room for its bubble, and stays there when the bubble is closed", () => {
  render(<IndoorMap {...base} />);
  pinch([-80.4231, 37.2182], 19.4);
  screen.rerender(<IndoorMap {...base} highlightedEquipmentId={1} />);
  expectBench();
  fit([-80.4229, 37.2181], 20.5); // the focus arrives
  rest();
  fireEvent.press(screen.getByLabelText("Close"));
  expect(base.onCloseSelection).toHaveBeenCalledTimes(1);
  screen.rerender(<IndoorMap {...base} />);
  expectBackAt([-80.4229, 37.2181], 20.5);
  // It's this floor's own view now.
  screen.rerender(<IndoorMap {...base} floorId="l4" />);
  screen.rerender(<IndoorMap {...base} />);
  expectBackAt([-80.4229, 37.2181], 20.5);
});

it("closes on a tap elsewhere on the map, keeping the member's tilt", () => {
  render(<IndoorMap {...base} />);
  map().onPress({});
  expect(base.onCloseSelection).not.toHaveBeenCalled(); // nothing to close
  screen.rerender(<IndoorMap {...base} highlightedEquipmentId={1} />);
  change([-80.4229, 37.2181], 20.8, true, 31);
  rest();
  map().onPress({});
  expect(base.onCloseSelection).toHaveBeenCalledTimes(1);
  screen.rerender(<IndoorMap {...base} />);
  expectBackAt([-80.4229, 37.2181], 20.8);
  expect(camera().pitch).toBe(31);
  screen.rerender(<IndoorMap {...base} is3d={false} />);
  expect(camera().pitch).toBe(0);
  // Flat, give or take the end of an animation: 3D tilts it again.
  change([-80.4229, 37.2181], 20.8, true, 0.004);
  screen.rerender(<IndoorMap {...base} />);
  expect(camera().pitch).toBe(50);
});

it("goes back to the member's view when a selection ends without closing its bubble", () => {
  render(<IndoorMap {...base} />);
  pinch([-80.4231, 37.2182], 19.4);
  rest();
  screen.rerender(<IndoorMap {...base} highlightedEquipmentId={1} />);
  fit([-80.4229, 37.2181], 20.5);
  screen.rerender(<IndoorMap {...base} floorId="l4" />); // a floor button
  screen.rerender(<IndoorMap {...base} />);
  expectBackAt([-80.4231, 37.2182], 19.4);
});

it("stands the bubble on the machine, on its own floor only", () => {
  render(<IndoorMap {...base} highlightedEquipmentId={1} />);
  const marker = screen.getByTestId("marker").props;
  expect(marker.coordinate).toEqual(features()[0].geometry.coordinates);
  expect(marker.anchor).toEqual({ x: 0.5, y: 1 });
  expect(marker.allowOverlap).toBe(true); // or it hides when something else is close
  expect(marker.pointerEvents).toBe("box-none"); // taps beside its pointer reach the map
  fireEvent.press(screen.getByText("View equipment"));
  expect(base.onViewEquipment).toHaveBeenCalledWith(bench);
  screen.rerender(<IndoorMap {...base} floorId="l4" highlightedEquipmentId={1} />);
  expect(screen.queryByTestId("marker")).toBeNull();
  screen.rerender(<IndoorMap {...base} />);
  expect(screen.queryByTestId("marker")).toBeNull();
});

it("gives each machine the badge and color of its kind, and a gray wrench when it's out of order", () => {
  const at = [60, 10] as [number, number];
  const machines = [
    bench,
    { ...bench, id: 2, name: "Treadmill" },
    { ...bench, id: 3, name: "Treadmill", status: "Out of Order" },
  ].map((machine) => ({ machine, floorId: "l1", at }));
  render(<IndoorMap {...base} placed={machines} matchingEquipmentIds={new Set([1, 3])} highlightedEquipmentId={3} />);
  expect(features().map((f: any) => f.properties)).toMatchObject([
    { badge: "badge-bench", label: "Bench", dim: false, selected: false },
    { badge: "badge-treadmill", dim: true, selected: false },
    { badge: "badge-wrench", color: "#757575", dim: false, selected: true },
  ]);
  const { images } = screen.getByTestId("images").props;
  for (const kind of [...EQUIPMENT_KINDS, "wrench"]) expect(images[`badge-${kind}`]).toBeTruthy();
});

it("picks the machine nearest the fingertip in a tight row", () => {
  const row = [1, 2, 3].map((id) => ({
    machine: { ...bench, id },
    floorId: "l1",
    at: [60 + id, 10] as [number, number],
  }));
  render(<IndoorMap {...base} placed={row} />);
  const [longitude, latitude] = features()[1].geometry.coordinates;
  screen.getByTestId("source:equipment").props.onPress({ features: features(), coordinates: { longitude, latitude } });
  expect(base.onSelectEquipment).toHaveBeenCalledTimes(1);
  expect(base.onSelectEquipment).toHaveBeenCalledWith(row[1].machine);
});

it("focuses a selected machine only on its own floor", () => {
  render(<IndoorMap {...base} highlightedEquipmentId={1} />);
  expectBench();
  expect(camera().minZoomLevel).toBe(opening("l1"));
  screen.rerender(<IndoorMap {...base} floorId="l5" highlightedEquipmentId={1} />);
  expectFloorView("l5");
});

it("keeps the machine under its bubble in 2D, on a turned map, and as the top panel moves", () => {
  render(<IndoorMap {...base} highlightedEquipmentId={1} is3d={false} />);
  expectBench(0);
  screen.rerender(<IndoorMap {...base} />);
  change([-80.4229, 37.2181], 19, true, 50, 215); // the member turns the map
  fit([-80.4229, 37.2181], 19);
  screen.rerender(<IndoorMap {...base} highlightedEquipmentId={1} />);
  expectBench(50, 215);
  screen.rerender(<IndoorMap {...base} highlightedEquipmentId={1} insets={{ top: 52, bottom: 80 }} />);
  expectShows([60, 10], BENCH_Y - 48, 20.9, 50, 215);
});

describe("the overview of all levels", () => {
  const bike = { machine: { ...bench, id: 2, name: "Bike" }, floorId: "l5", at: [105, 20] as [number, number] };
  const all = { ...base, placed: [...placed, bike] };
  const expectOverview = () => {
    const zoom = zoomToFit(INDOOR_OVERVIEW.side, Dimensions.get("window").width - 32);
    expectShows(INDOOR_OVERVIEW.centre, (100 + HEIGHT - 80) / 2, zoom);
    expect(camera().minZoomLevel).toBe(zoom);
  };

  it("shows every level's machines as plain gray dots at any zoom, and restores a level's look", () => {
    render(<IndoorMap {...all} showAllFloors />);
    expectOverview();
    for (const id of [...BADGE_LAYERS, "indoor-rooms", "indoor-outlines"]) {
      const filter = JSON.stringify(layer(id).filter);
      expect(filter).toContain('["has","floor_id"]');
      expect(filter).not.toContain('"l1"');
    }
    expect(layer("indoor-floor").filter).toEqual(["==", ["get", "type"], "floor"]);
    const dots = layer("equipment-dots");
    expect(dots.style.circleColor).toBe("#929D97");
    expect(dots.style.circleOpacity).toEqual(["case", ["==", ["get", "dim"], true], 0.15, 0.55]);
    expect(dots.maxZoomLevel).toBeGreaterThan(camera().maxZoomLevel);
    expect(dots.style.circleRadius.slice(-2)).toEqual([21, 10]); // still growing where badges would start
    // Mounted, so the layers keep their order, but past the closest zoom.
    for (const id of ["equipment-names", "equipment-badges"])
      expect(layer(id).minZoomLevel).toBeGreaterThan(camera().maxZoomLevel);
    expect(layer("indoor-floor").style).toEqual({ fillColor: "#DDE2DF", fillOpacity: 0.3 });
    expect(layer("indoor-rooms").style).toEqual({ fillColor: "#C8D0CB", fillOpacity: 0.16 });
    expect(layer("indoor-outlines").style.lineOpacity).toBe(0.35);
    expect(layer("indoor-labels").style.textOpacity).toBe(0);
    expect(shade().style.fillOpacity).toBe(0); // in 3D too

    screen.rerender(<IndoorMap {...all} />);
    expectFloorView("l1");
    for (const id of BADGE_LAYERS) expect(JSON.stringify(layer(id).filter)).toContain('"l1"');
    expect(layer("equipment-dots").style.circleColor).toEqual(["get", "color"]);
    expect(layer("equipment-dots").style.circleOpacity).toEqual(["case", ["==", ["get", "dim"], true], 0.25, 1]);
    expect(layer("equipment-dots").maxZoomLevel).toBe(layer("equipment-badges").minZoomLevel);
    expect(layer("equipment-names").minZoomLevel).toBeLessThan(camera().maxZoomLevel);
    expect(layer("indoor-rooms").style.fillOpacity).toBe(1);
    expect(layer("indoor-labels").style.textOpacity).toBe(1);
    expect(shade().style.fillOpacity).toBeGreaterThan(0);
  });

  it("looks the same in 2D, and opens the bubble of a machine on any level", () => {
    render(<IndoorMap {...all} showAllFloors is3d={false} />);
    expect(camera().pitch).toBe(0);
    expect(layer("equipment-dots").style.circleColor).toBe("#929D97");
    const [longitude, latitude] = features()[1].geometry.coordinates;
    screen.getByTestId("source:equipment").props.onPress({ features: features(), coordinates: { longitude, latitude } });
    expect(base.onSelectEquipment).toHaveBeenCalledWith(bike.machine); // Level 5, while Level 1 is the last one shown

    screen.rerender(<IndoorMap {...all} showAllFloors highlightedEquipmentId={2} />);
    expectShows(bike.at, BENCH_Y, 20.9);
    expect(screen.getByTestId("marker").props.coordinate).toEqual([longitude, latitude]);
    // It gets its own badge, in color, on top of the gray dots.
    expect(features()[1].properties).toMatchObject({ badge: "badge-bike", selected: true });
    expect(layer("equipment-selected").minZoomLevel).toBeUndefined();
    expect(layer("equipment-selected").style.iconImage).toEqual(["get", "badge"]);
    fireEvent.press(screen.getByText("View equipment"));
    expect(base.onViewEquipment).toHaveBeenCalledWith(bike.machine);
  });

  it("remembers its view separately from each level's", () => {
    render(<IndoorMap {...all} />);
    pinch([-80.4231, 37.2182], 19.4);
    rest();
    screen.rerender(<IndoorMap {...all} showAllFloors />);
    expectOverview();
    pinch([-80.4235, 37.2186], 19.1);
    rest();
    screen.rerender(<IndoorMap {...all} />);
    expectBackAt([-80.4231, 37.2182], 19.4);
    screen.rerender(<IndoorMap {...all} showAllFloors />);
    expectBackAt([-80.4235, 37.2186], 19.1);
  });

  it("stays put when a bubble is closed, and leaves the machine's level alone", () => {
    // Picking a machine in the overview also makes its level the one to return to.
    render(<IndoorMap {...all} floorId="l5" showAllFloors highlightedEquipmentId={2} />);
    fit([-80.4229, 37.2181], 20.5); // the focus arrives
    rest();
    map().onPress({});
    expect(base.onCloseSelection).toHaveBeenCalledTimes(1);
    screen.rerender(<IndoorMap {...all} floorId="l5" showAllFloors />);
    expectBackAt([-80.4229, 37.2181], 20.5);
    screen.rerender(<IndoorMap {...all} floorId="l5" />);
    expectFloorView("l5");
    screen.rerender(<IndoorMap {...all} floorId="l5" showAllFloors />);
    expectBackAt([-80.4229, 37.2181], 20.5);
  });
});
