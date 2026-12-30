import { ScreenBackdrop } from "@/components/navigation/screen-backdrop";
import { useInnerTransition } from "@/components/navigation/inner-transitions";
import { InnerStack as Stack } from "@/components/navigation/inner-stack";

export default function AuthLayout() {
  const detailTransition = useInnerTransition();
  return <Stack screenLayout={({ children, options }) => <ScreenBackdrop options={options}>{children}</ScreenBackdrop>} screenOptions={{ ...detailTransition, headerShown: false, cardStyle: { backgroundColor: "transparent" } }} />;
}
