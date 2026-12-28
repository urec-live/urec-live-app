import { fireEvent, render, screen } from "@testing-library/react-native";
import { Circle, Line } from "react-native-svg";
import ExerciseProgressionScreen from "@/app/(tabs)/(history)/progress/[exercise]";
import { sessionAPI } from "@/services/sessionAPI";

jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({ exercise: "Bench press" }) }));
jest.mock("@/components/profile/ProfilePage", () => ({
  ProfilePage: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock("@/services/sessionAPI", () => ({
  sessionAPI: { getExerciseProgression: jest.fn() },
}));

it("places a single record dot on the gridline labeled with its exact weight", async () => {
  jest.mocked(sessionAPI.getExerciseProgression).mockResolvedValue([
    { date: "2026-11-27", maxWeightLbs: 147.5 },
  ]);
  render(<ExerciseProgressionScreen />);
  const plot = await screen.findByTestId("exercise-progression-plot");
  fireEvent(plot, "layout", { nativeEvent: { layout: { width: 320 } } });

  const point = screen.UNSAFE_getByType(Circle);
  const lines = screen.UNSAFE_getAllByType(Line);
  expect(point.props.cy).toBe(lines[1].props.y1);
  expect(point.props.cy).toBe(lines[1].props.y2);
});
