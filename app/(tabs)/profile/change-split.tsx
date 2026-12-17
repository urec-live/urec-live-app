import { useRouter } from "expo-router";
import SplitPicker from "@/components/workout/SplitPicker";

export default function ChangeSplit() {
  const router = useRouter();

  return <SplitPicker onBack={() => router.dismissTo("/profile/settings")}
    onSelect={split => router.push({ pathname: "/profile/split-draft", params: { split } })} />;
}
