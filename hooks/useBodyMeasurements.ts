import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { useCachedResource } from "@/hooks/useCachedResource";
import { measurementsCacheKey, readMeasurements } from "@/services/bodyMeasurements";

export function useBodyMeasurements(username?: string) {
  const resource = useCachedResource(
    username ? measurementsCacheKey(username) : null,
    () => readMeasurements(username!),
  );
  const { revalidate } = resource;
  useFocusEffect(useCallback(() => revalidate(), [revalidate]));
  return resource;
}
