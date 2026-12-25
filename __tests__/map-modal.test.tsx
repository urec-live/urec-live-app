import { fireEvent, render, screen } from "@testing-library/react-native";
import React from "react";

import MapModal from "@/components/MapModal";
import type { FloorPlanResponse, MachineDto } from "@/services/machineAPI";

jest.mock("@/components/FloorMap", () => {
  const { Text } = require("react-native");
  return {
    __esModule: true,
    default: (p: any) => (
      <Text testID="map">{`${p.initialFloorIdx}:${p.highlightedEquipmentId}`}</Text>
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
    expect(screen.getByTestId("map").props.children).toBe("1:-5001");
    expect(screen.getByRole("tab", { name: "Level 2", selected: true })).toBeTruthy();
    expect(screen.queryByText(/Available/)).toBeNull();
  });

  it("switches floors and exposes an accessible close action", () => {
    const close = jest.fn();
    render(<MapModal visible onClose={close} floors={[floor(2, "Level 2", [copy(1)]), floor(1, "Level 1", [])]} allMachines={[press]} targetEquipment={press} />);
    expect(screen.getByTestId("map").props.children).toBe("1:-5001");
    fireEvent.press(screen.getByRole("tab", { name: "Level 1" }));
    expect(screen.getByRole("tab", { name: "Level 1", selected: true })).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Close equipment map" }));
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("highlights the machine itself on the backend's no-floors Gym Floor", () => {
    open([floor(0, "Gym Floor", [press])]);
    expect(screen.getByTestId("map").props.children).toBe("0:5");
  });
});
