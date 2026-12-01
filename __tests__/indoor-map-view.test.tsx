import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";
import IndoorMap from "@/components/equipment/IndoorMap";
import { INDOOR_FLOORS } from "@/constants/indoorVenue";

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
const map = () => screen.getByTestId("map").props;

it("starts in 3D facing north, and the toggles switch to 2D and allow rotation", () => {
  render(
    <IndoorMap
      placed={placed}
      floorId="l1"
      insets={{ top: 100, bottom: 80 }}
      onSelectEquipment={jest.fn()}
    />,
  );
  expect(camera()).toMatchObject({ pitch: 50, heading: 0 });
  expect(map()).toMatchObject({ pitchEnabled: true, rotateEnabled: false });
  expect(screen.getByTestId("layer:indoor-walls")).toBeTruthy();
  expect(screen.getByTestId("layer:equipment-boxes")).toBeTruthy();
  expect(screen.getByTestId("layer:equipment-boxes-dim")).toBeTruthy();
  // These sit in a fragment, which ShapeSource doesn't hand its id to; without it they draw nothing.
  for (const id of ["equipment-boxes", "equipment-boxes-dim", "equipment-selected"])
    expect(screen.getByTestId(`layer:${id}`).props.sourceID).toBe("equipment");
  expect(screen.queryByTestId("layer:equipment-dots")).toBeNull();

  fireEvent.press(screen.getByRole("switch", { name: "3D view", checked: true }));
  expect(camera().pitch).toBe(0);
  expect(map().pitchEnabled).toBe(false);
  expect(screen.queryByTestId("layer:indoor-walls")).toBeNull();
  expect(screen.queryByTestId("layer:equipment-boxes")).toBeNull();
  expect(screen.getByTestId("layer:equipment-dots")).toBeTruthy();

  fireEvent.press(screen.getByRole("switch", { name: "Rotate map", checked: false }));
  expect(camera().heading).toBeUndefined(); // keeps the member's rotation on later fits
  expect(map().rotateEnabled).toBe(true);
  screen.getByRole("switch", { name: "Rotate map", checked: true });

  fireEvent.press(screen.getByRole("switch", { name: "Rotate map" }));
  expect(camera().heading).toBe(0); // back to north
  expect(map().rotateEnabled).toBe(false);
});

it("hides and shows the machines, in 3D and in 2D", () => {
  render(
    <IndoorMap
      placed={placed}
      floorId="l1"
      insets={{ top: 100, bottom: 80 }}
      onSelectEquipment={jest.fn()}
    />,
  );
  const machinesToggle = () => screen.getByRole("switch", { name: "Show machines" });
  expect(machinesToggle().props.accessibilityState.checked).toBe(true);

  fireEvent.press(machinesToggle());
  expect(screen.queryByTestId("source:equipment")).toBeNull();
  expect(screen.queryByTestId("layer:equipment-boxes")).toBeNull();
  expect(screen.getByTestId("layer:indoor-walls")).toBeTruthy(); // only the machines go
  fireEvent.press(screen.getByRole("switch", { name: "3D view" }));
  expect(screen.queryByTestId("layer:equipment-dots")).toBeNull();

  fireEvent.press(machinesToggle());
  expect(machinesToggle().props.accessibilityState.checked).toBe(true);
  expect(screen.getByTestId("layer:equipment-dots")).toBeTruthy();
});

it("fits the shown floor and filters every layer to it", () => {
  const props = { placed, insets: { top: 100, bottom: 80 }, onSelectEquipment: jest.fn() };
  render(<IndoorMap {...props} floorId="l1" />);
  expect(camera().bounds).toBe(bounds("l1"));
  screen.rerender(<IndoorMap {...props} floorId="l4" />);
  expect(camera().bounds).toBe(bounds("l4"));
  expect(JSON.stringify(screen.getByTestId("layer:indoor-rooms").props.filter)).toContain('"l4"');
  expect(JSON.stringify(screen.getByTestId("layer:indoor-walls").props.filter)).toContain('"l4"');
  expect(JSON.stringify(screen.getByTestId("layer:equipment-boxes").props.filter)).toContain('"l4"');
});

it("focuses a selected machine only on its own floor", () => {
  const props = { placed, insets: { top: 100, bottom: 80 }, onSelectEquipment: jest.fn() };
  render(<IndoorMap {...props} floorId="l1" highlightedEquipmentId={1} />);
  expect(camera().bounds).not.toBe(bounds("l1")); // zoomed in on the bench
  screen.rerender(<IndoorMap {...props} floorId="l5" highlightedEquipmentId={1} />);
  expect(camera().bounds).toBe(bounds("l5"));
});
