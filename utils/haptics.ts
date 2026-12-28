import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

// Small taps you feel rather than see. Phones without haptics (and the web) simply skip them, and
// nothing waits for them, so a failure can never stop what the member was doing.
function feel(effect: () => Promise<void>) {
  if (Platform.OS === "web") return;
  try {
    effect().catch(() => undefined);
  } catch {
    // No haptics on this device
  }
}

// The light tick of a scroll wheel as each number passes the middle
export function tickHaptic() {
  feel(() => Haptics.selectionAsync());
}

// A soft bump when a press and hold has been recognised
export function holdHaptic() {
  feel(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
}
