import { useRouter } from "expo-router";
import SplitPicker from "@/components/workout/SplitPicker";

// The split picker behind + on the Workout Splits page. Back returns to that page.
export default function NewSplit() {
  const router = useRouter();

  return <SplitPicker onBack={() => router.dismissTo("/workout-splits")}
    onSelect={split => router.push({ pathname: "/workout-splits/draft", params: { split } })} />;
}
