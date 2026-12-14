import { render, screen } from "@testing-library/react-native";
import React from "react";
import IndoorMap from "@/components/equipment/IndoorMap";
import { INDOOR_FLOORS, OPEN_CLASSES, VENUE_BOUNDS } from "@/constants/indoorVenue";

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
    StyleImport: el("import"),
    ShapeSource: el("source"),
    FillLayer: el("layer"),
    FillExtrusionLayer: el("layer"),
    LineLayer: el("layer"),
    SymbolLayer: el("layer"),
    CircleLayer: el("layer"),
  };
});

const camera = () => screen.getByTestId("camera").props;
const bench = { id: 1, code: "M1", name: "Bench", status: "Available", exercise: "" };
const placed = [{ machine: bench, floorId: "l1", at: [60, 10] as [number, number] }];
const bounds = (id: string) => INDOOR_FLOORS.find((f) => f.id === id)!.bounds;
// A floor fit: the floor's bounds 1.3x wider and taller about the same centre, so some street shows.
const expectFloorView = (id: string) => {
  const { sw, ne } = camera().bounds;
  const f = bounds(id);
  for (const k of [0, 1]) {
    expect(sw[k] + ne[k]).toBeCloseTo(f.sw[k] + f.ne[k], 9);
    expect((ne[k] - sw[k]) / (f.ne[k] - f.sw[k])).toBeCloseTo(1.3, 6);
  }
};
const map = () => screen.getByTestId("map").props;
const shade = () => screen.getByTestId("layer:indoor-shade").props;
// The screen's defaults; its top panel holds the 3D and Machines switches (equipment-tab.test.tsx).
const base = {
  placed,
  floorId: "l1",
  insets: { top: 100, bottom: 80 },
  is3d: true,
  showMachines: true,
  onSelectEquipment: jest.fn(),
};

it("starts facing the way members walk in, rotatable and kept on the building", () => {
  render(<IndoorMap {...base} />);
  expect(camera().defaultSettings).toEqual({ heading: 270 }); // north-up turned 90° clockwise
  expect(camera().heading).toBeUndefined(); // later fits keep the member's rotation
  expect(camera().maxBounds).toBe(VENUE_BOUNDS);
  expect(camera().minZoomLevel).toBe(17);
  expect(map().rotateEnabled).not.toBe(false); // rnmapbox's default is on
  expect(screen.queryByRole("switch")).toBeNull(); // the switches live in the top panel now
});

it("draws 3D with shaded rooms and boxes, and 2D flat with dots", () => {
  render(<IndoorMap {...base} />);
  expect(camera().pitch).toBe(50);
  expect(map().pitchEnabled).toBe(true);
  // Closed rooms are shaded instead of walled in; open floor (Fitness, courts...) isn't.
  expect(screen.queryByTestId("layer:indoor-walls")).toBeNull();
  expect(shade().style.fillOpacity).toBeGreaterThan(0);
  expect(shade().filter).toContainEqual(["match", ["get", "class"], OPEN_CLASSES, false, true]);
  expect(OPEN_CLASSES).toContain("strength");
  expect(screen.getByTestId("layer:equipment-boxes")).toBeTruthy();
  expect(screen.getByTestId("layer:equipment-boxes-dim")).toBeTruthy();
  // These sit in a fragment, which ShapeSource doesn't hand its id to; without it they draw nothing.
  for (const id of ["equipment-boxes", "equipment-boxes-dim", "equipment-selected"])
    expect(screen.getByTestId(`layer:${id}`).props.sourceID).toBe("equipment");
  expect(screen.queryByTestId("layer:equipment-dots")).toBeNull();

  screen.rerender(<IndoorMap {...base} is3d={false} />);
  expect(camera().pitch).toBe(0);
  expect(map().pitchEnabled).toBe(false);
  expect(shade().style.fillOpacity).toBe(0); // 2D looks as before
  expect(screen.queryByTestId("layer:equipment-boxes")).toBeNull();
  expect(screen.getByTestId("layer:equipment-dots")).toBeTruthy();
  expect(camera().heading).toBeUndefined(); // 2D keeps the rotation too
});

it("hides and shows the machines, in 3D and in 2D", () => {
  render(<IndoorMap {...base} showMachines={false} />);
  expect(screen.queryByTestId("source:equipment")).toBeNull();
  expect(screen.queryByTestId("layer:equipment-boxes")).toBeNull();
  expect(shade().style.fillOpacity).toBeGreaterThan(0); // only the machines go
  screen.rerender(<IndoorMap {...base} showMachines={false} is3d={false} />);
  expect(screen.queryByTestId("layer:equipment-dots")).toBeNull();

  screen.rerender(<IndoorMap {...base} is3d={false} />);
  expect(screen.getByTestId("layer:equipment-dots")).toBeTruthy();
});

it("fits the shown floor and filters every layer to it", () => {
  render(<IndoorMap {...base} />);
  expectFloorView("l1");
  const l1 = camera().bounds;
  screen.rerender(<IndoorMap {...base} insets={{ top: 100, bottom: 80 }} />);
  expect(camera().bounds).toBe(l1); // same object on every render, or live updates would move the map
  screen.rerender(<IndoorMap {...base} floorId="l4" />);
  expectFloorView("l4");
  expect(JSON.stringify(screen.getByTestId("layer:indoor-rooms").props.filter)).toContain('"l4"');
  expect(JSON.stringify(shade().filter)).toContain('"l4"');
  expect(JSON.stringify(screen.getByTestId("layer:equipment-boxes").props.filter)).toContain('"l4"');
});

it("focuses a selected machine only on its own floor", () => {
  render(<IndoorMap {...base} highlightedEquipmentId={1} />);
  const span = (b: { sw: number[]; ne: number[] }) => b.ne[0] - b.sw[0];
  expect(span(camera().bounds)).toBeLessThan(span(bounds("l1")) / 2); // zoomed in on the bench
  screen.rerender(<IndoorMap {...base} floorId="l5" highlightedEquipmentId={1} />);
  expectFloorView("l5");
});
