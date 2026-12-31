import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";

import MapModal from "@/components/MapModal";
import type { FloorPlanResponse, MachineDto } from "@/services/machineAPI";

jest.mock("@/components/FloorMap", () => {
  const { Text } = require("react-native");
  return {
    __esModule: true,
    default: (p: any) => (
      <Text testID="map">{JSON.stringify({ initialFloorIdx: p.initialFloorIdx, markerId: p.highlightedEquipmentId, selectedFloorId: p.selectedFloorId, matchingIds: [...(p.matchingEquipmentIds ?? [])] })}</Text>
    ),
  };
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));

const press: MachineDto = {
  id: 5,
  code: "LP1",
  name: "Leg Press",
  status: "Available",
  exercise: "Leg Press",
};
const copy = (n: number): MachineDto => ({
  ...press,
  id: -(5000 + n),
  typeId: 5,
  copy: n,
  name: `Leg Press #${n}`,
  status: "No live status",
  floorX: 100,
  floorY: 100,
});
const floor = (id: number, name: string, equipment: MachineDto[]): FloorPlanResponse => ({
  id,
  name,
  width: 800,
  height: 600,
  floorNumber: id,
  imageUrl: null,
  equipment,
});
const open = (floors: FloorPlanResponse[]) =>
  render(
    <MapModal visible onClose={() => {}} floors={floors} allMachines={[press]} targetEquipment={press} />,
  );

describe("Locate equipment", () => {
  it("opens the floor of the machine's first copy and highlights that copy", () => {
    open([floor(1, "Level 1", []), floor(2, "Level 2", [copy(1), copy(2)])]);
    expect(JSON.parse(screen.getByTestId("map").props.children)).toMatchObject({ initialFloorIdx: 1, markerId: -5001 });
    expect(screen.getByRole("tab", { name: "Level 2, equipment on this floor", selected: true })).toBeTruthy();
    expect(screen.queryByText(/Available/)).toBeNull();
  });

  it("switches floors and exposes an accessible close action", () => {
    const close = jest.fn();
    render(<MapModal visible onClose={close} floors={[floor(2, "Level 2", [copy(1)]), floor(1, "Level 1", [])]} allMachines={[press]} targetEquipment={press} />);
    expect(JSON.parse(screen.getByTestId("map").props.children)).toMatchObject({ initialFloorIdx: 1, markerId: -5001 });
    fireEvent.press(screen.getByRole("tab", { name: "Level 1" }));
    expect(screen.getByRole("tab", { name: "Level 1", selected: true })).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Close equipment map" }));
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("lists all matching floors and updates highlighted copies when switching floors", () => {
    open([floor(3, "Level 3", [copy(3), copy(4)]), floor(2, "Level 2", []), floor(1, "Level 1", [copy(1), copy(2)])]);
    expect(screen.getByText("Level 1, Level 3")).toBeTruthy();
    expect(JSON.parse(screen.getByTestId("map").props.children)).toMatchObject({ selectedFloorId: 1, markerId: -5001, matchingIds: [-5001, -5002] });
    fireEvent.press(screen.getByRole("tab", { name: "Level 3, equipment on this floor" }));
    expect(JSON.parse(screen.getByTestId("map").props.children)).toMatchObject({ selectedFloorId: 3, markerId: -5003, matchingIds: [-5003, -5004] });
    expect(screen.getByRole("tab", { name: "Level 3, equipment on this floor", selected: true })).toBeTruthy();
    fireEvent.press(screen.getByRole("tab", { name: "Level 2" }));
    expect(JSON.parse(screen.getByTestId("map").props.children)).toEqual({ initialFloorIdx: 0, selectedFloorId: 2, matchingIds: [] });
    expect(screen.getByText(/This equipment isn’t on Level 2/)).toBeTruthy();
    expect(screen.getByText("Level 1, Level 3")).toBeTruthy();
  });

  it("matches a directly placed machine and excludes unrelated equipment", () => {
    open([floor(1, "Level 1", [{ ...press, floorX: 20, floorY: 30 }, { ...copy(2), typeId: 6 }])]);
    expect(JSON.parse(screen.getByTestId("map").props.children)).toMatchObject({ markerId: 5, matchingIds: [5] });
  });

  it("does not claim a floor when no equipment locations match", () => {
    open([floor(1, "Level 1", [])]);
    expect(screen.getByText("No mapped location")).toBeTruthy();
    expect(JSON.parse(screen.getByTestId("map").props.children)).toEqual({ initialFloorIdx: 0, selectedFloorId: 1, matchingIds: [] });
  });
});
