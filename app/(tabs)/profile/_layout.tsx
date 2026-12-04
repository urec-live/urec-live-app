import { Stack } from "expo-router";
import { workoutColors } from "@/components/workout/palette";

export const unstable_settings = { initialRouteName: "index" };

export default function ProfileLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: workoutColors.canvas } }} />;
}
