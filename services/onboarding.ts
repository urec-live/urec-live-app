import AsyncStorage from "@react-native-async-storage/async-storage";

export const GOALS = ["Build strength", "Lose weight", "Improve fitness", "Stay consistent"];
export const EXPERIENCE_LEVELS = ["New to the gym", "Some experience", "Experienced"];

export interface OnboardingAnswers {
  goal: string | null;
  experience: string | null;
}

const storageKey = (username: string) => `onboarding:${encodeURIComponent(username)}`;

// The goal and experience answers stay on this device for now, per account, until the backend has a place for them.
export async function saveOnboardingAnswers(username: string, answers: OnboardingAnswers): Promise<void> {
  await AsyncStorage.setItem(storageKey(username), JSON.stringify(answers));
}

export async function readOnboardingAnswers(username: string): Promise<OnboardingAnswers | null> {
  const raw = await AsyncStorage.getItem(storageKey(username));
  if (!raw) return null;
  const parsed = JSON.parse(raw);
  return {
    goal: GOALS.includes(parsed.goal) ? parsed.goal : null,
    experience: EXPERIENCE_LEVELS.includes(parsed.experience) ? parsed.experience : null,
  };
}
