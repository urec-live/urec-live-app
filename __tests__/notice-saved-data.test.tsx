import "react-native-gesture-handler/jestSetup";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { AxiosError } from "axios";
import React from "react";
import { View } from "react-native";

import Equipment from "@/app/(tabs)/(equipment)/equipment";
import BackendUnreachableNotice from "@/components/BackendUnreachableNotice";
import api from "@/services/authAPI";
import { resetBackendStatus } from "@/services/backendStatus";
import { cacheKeys } from "@/services/cachedResources";
import type { FloorPlanResponse, MachineDto } from "@/services/machineAPI";
import { clearCache, writeCached } from "@/services/resourceCache";

jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    require("react").useEffect(cb, [cb]);
  },
}));
jest.mock("@/contexts/GymContext", () => ({
  useGym: () => ({ gym: { id: 1, name: "UREC" }, loading: false }),
}));
jest.mock("@/components/FloorMap", () => () => null);
jest.mock("@/components/equipment/IndoorMap", () => ({ indoorMapEnabled: false }));
jest.mock("@/services/websocketService", () => ({
  __esModule: true,
  default: {
    onConnectionChange: () => () => {},
    getConnectedSince: () => null,
  },
}));
jest.mock("@/components/MapModal", () => () => null);
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual(
    "@react-native-async-storage/async-storage/jest/async-storage-mock",
  ),
);

const cable: MachineDto = {
  id: 1,
  code: "CC001",
  name: "Cable Station",
  status: "Available",
  exercise: "Cable Fly",
  exerciseNames: ["Cable Fly"],
  muscleGroups: ["Chest"],
};

/**
 * The real Equipment tab, saved-data layer and shared API client together, with the server out
 * of reach: the member keeps the saved list, and the bar explains why it may be out of date.
 */
describe("The unreachable notice with saved data", () => {
  const originalAdapter = api.defaults.adapter;

  beforeEach(async () => {
    await clearCache();
    resetBackendStatus();
    api.defaults.adapter = (config) =>
      Promise.reject(new AxiosError("Network Error", "ERR_NETWORK", config));
  });

  afterEach(() => {
    api.defaults.adapter = originalAdapter;
  });

  it("keeps the saved machines on screen and shows the bar when the refresh can't reach the server", async () => {
    // Saved earlier; live updates aren't connected, so it's due for a refresh
    const floor: FloorPlanResponse = {
      id: 0,
      name: "Gym Floor",
      width: 800,
      height: 600,
      floorNumber: 1,
      imageUrl: null,
      equipment: [cable],
    };
    writeCached(cacheKeys.floorPlans, [floor]);

    render(
      <View>
        <BackendUnreachableNotice />
        <Equipment />
      </View>,
    );

    expect(await screen.findByText("Can't reach RackHaven")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Show equipment list"));
    expect(screen.getByText("Cable Station")).toBeTruthy();
    expect(screen.queryByText("Loading machines...")).toBeNull();
  });
});

jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: { username: "sam" } }),
}));
