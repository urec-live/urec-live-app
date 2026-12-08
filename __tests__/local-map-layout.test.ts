import AsyncStorage from "@react-native-async-storage/async-storage";
import type { InternalAxiosRequestConfig } from "axios";

import api from "@/services/authAPI";
import { cacheKeys } from "@/services/cachedResources";
import { setLocalMapLayout } from "@/services/mapLayout";
import { clearCache, isFresh } from "@/services/resourceCache";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);

/** The X-Map-Layout header a GET would have sent */
async function sentHeader(): Promise<unknown> {
  const res = await api.get("/machines");
  return res.data;
}

describe("Local map layout (dev builds)", () => {
  const originalAdapter = api.defaults.adapter;
  beforeEach(async () => {
    await clearCache();
    await AsyncStorage.clear();
    await setLocalMapLayout(false);
    api.defaults.adapter = async (config: InternalAxiosRequestConfig) => ({
      data: config.headers["X-Map-Layout"], status: 200, statusText: "OK", headers: {}, config,
    });
  });
  afterAll(() => {
    api.defaults.adapter = originalAdapter;
  });

  it("asks for the database positions while it's off", async () => {
    expect(await sentHeader()).toBeUndefined();
  });

  it("sends X-Map-Layout: local while it's on, and saves the setting", async () => {
    await setLocalMapLayout(true);
    expect(await sentHeader()).toBe("local");
    expect(await AsyncStorage.getItem("dev:local-map-layout")).toBe("on");
  });

  it("reads the saved setting after a restart", async () => {
    await AsyncStorage.setItem("dev:local-map-layout", "on");
    let fresh: typeof import("@/services/mapLayout") | undefined;
    jest.isolateModules(() => {
      fresh = jest.requireActual<typeof import("@/services/mapLayout")>("@/services/mapLayout");
    });
    expect(await fresh!.usesLocalMapLayout()).toBe(true);
  });

  it("marks saved machines and floor plans stale, so the map refetches them", async () => {
    const later = Date.now() + 10_000; // after the switch was turned off in beforeEach
    const now = jest.spyOn(Date, "now").mockReturnValue(later);
    const saved = { data: [], updatedAt: later - 1 };
    const freshness = { staleTime: 60_000 };
    expect(isFresh(cacheKeys.machines, saved, freshness)).toBe(true);
    await setLocalMapLayout(true);
    expect(isFresh(cacheKeys.machines, saved, freshness)).toBe(false);
    expect(isFresh(cacheKeys.floorPlans, saved, freshness)).toBe(false);
    now.mockRestore();
  });
});
