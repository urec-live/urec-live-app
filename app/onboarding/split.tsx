import { useRouter } from "expo-router";
import SplitPicker from "@/components/workout/SplitPicker";

export default function OnboardingSplit() {
  const router = useRouter();
  // Page 5 of onboarding, the last numbered page. It comes after "How will you train?" (page 4),
  // so Back (and Android's back button) return there. Skip leaves setup for the Workout tab.
  // Picking a split opens the weekly draft, which isn't numbered.
  return <SplitPicker step={5} onBack={() => router.back()} onSkip={() => router.dismissTo("/workout")}
    onSelect={split => router.push({ pathname: "/onboarding/weekly-draft", params: { split } })} />;
}
