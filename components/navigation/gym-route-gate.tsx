import type { ReactNode } from "react";
import { Link, usePathname } from "expo-router";
import { Text, View } from "react-native";
import { useAuth } from "@/contexts/AuthContext";
import { useGym } from "@/contexts/GymContext";
import { exerciseCatalogPreviewEnabled } from "@/utils/exerciseCatalogPreview";

/** Keep gym prerequisites inside the tab, so other destinations stay reachable. */
export default function GymRouteGate({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { gym, loading } = useGym();
  const pathname = usePathname();
  const preview = exerciseCatalogPreviewEnabled && pathname.startsWith("/machine/urec-preview-");
  const needsGym = !preview && ["/equipment", "/machine/", "/report-issue", "/workout/equipment/"].some(prefix => pathname.startsWith(prefix));
  if (user && needsGym && (loading || !gym)) {
    return (
      <View style={{ flex: 1, padding: 28, gap: 16 }}>
        <Text>{loading ? "Loading your gym…" : "Connect to a gym to use equipment and maps."}</Text>
        <Link href="/settings/gym">Connect to a gym in Settings</Link>
        <Link href="/workout/library">Browse all exercises</Link>
      </View>
    );
  }
  return children;
}
