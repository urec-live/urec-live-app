import { ScreenBackdrop } from "@/components/navigation/screen-backdrop";
import { fadeTransition } from "@/components/navigation/transitions";
import { Stack } from 'expo-router';



export default function AuthLayout() {

  return <Stack screenLayout={({ children, options }) => <ScreenBackdrop options={options}>{children}</ScreenBackdrop>} screenOptions={{ ...fadeTransition, headerShown: false, contentStyle: { backgroundColor: "transparent" } }} />;
}
