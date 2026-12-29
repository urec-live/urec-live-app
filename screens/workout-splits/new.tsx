import { useSplitPaths } from "@/components/navigation/split-navigation-context";
import { useRouter } from "expo-router";
import SplitPicker from "@/components/workout/SplitPicker";

// The split picker behind + on the Workout Splits page. Back returns to that page.
export default function NewSplit() {
  const router = useRouter();
  const splitPaths = useSplitPaths();

  return <SplitPicker onBack={() => router.dismissTo(splitPaths.list)}
    onSelect={split => router.push({ pathname: splitPaths.draft, params: { split } })} />;
}
