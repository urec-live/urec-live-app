import AsyncStorage from "@react-native-async-storage/async-storage";
import { invalidateCached } from "./resourceCache";

/**
 * Dev builds only: Settings → Developer → Local map layout. While it's on, every request carries
 * "X-Map-Layout: local", so the backend places machines from its repo's
 * venue/equipment-locations.json (what the admin Floor Map saves with its Local layout switch on)
 * instead of the database. Nobody else's map changes.
 */
export const LOCAL_MAP_LAYOUT_KEY = "dev:local-map-layout";
export const MAP_LAYOUT_HEADER = "X-Map-Layout";

let local: boolean | null = null; // null until read from storage

/** Whether requests should ask for the local layout; reads the saved setting on first use. */
export async function usesLocalMapLayout(): Promise<boolean> {
  if (!__DEV__) return false;
  if (local === null) local = (await AsyncStorage.getItem(LOCAL_MAP_LAYOUT_KEY)) === "on";
  return local;
}

/** The setting as last read or set, for the Settings switch's first render. */
export const isLocalMapLayout = () => local === true;

/** Saves the setting and marks saved machines and floor plans stale, so the map refetches them. */
export async function setLocalMapLayout(on: boolean): Promise<void> {
  local = on;
  for (const prefix of ["machines", "machine:", "floor-plans"]) invalidateCached(prefix);
  await AsyncStorage.setItem(LOCAL_MAP_LAYOUT_KEY, on ? "on" : "off");
}
