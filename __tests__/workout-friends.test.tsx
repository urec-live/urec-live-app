import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider, initialWindowMetrics } from "react-native-safe-area-context";
import WorkoutFriends from "../components/WorkoutFriends";
import { workoutFriendsAPI } from "../services/workoutFriendsAPI";

jest.mock("expo-router", () => ({ useFocusEffect: (effect: () => void) => {
  const { useEffect } = jest.requireActual("react");
  useEffect(effect, [effect]);
} }));
jest.mock("../services/workoutNudgeNotifications", () => ({
  getNudgeToken: jest.fn().mockResolvedValue(null),
}));
jest.mock("../services/workoutFriendsAPI", () => ({
  workoutFriendsAPI: {
    overview: jest.fn(),
    nudge: jest.fn(),
    request: jest.fn(),
  },
}));

it("keeps a suggested nudge in the draft until the sender submits it", async () => {
  const overview = jest.mocked(workoutFriendsAPI.overview);
  overview.mockResolvedValue({
    sharing: false,
    friends: [{ username: "Jamie", status: "FRIEND", days: null, target: null, canNudgeAt: null }],
  });

  render(<WorkoutFriends username="Alex" target={2} />);
  expect(await screen.findByText("Progress is private")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "Nudge" }));
  fireEvent.press(screen.getByRole("button", { name: "Surprise me" }));
  expect(screen.getByLabelText("Nudge message").props.value).toBeTruthy();
  expect(workoutFriendsAPI.nudge).not.toHaveBeenCalled();

  fireEvent.changeText(screen.getByLabelText("Nudge message"), "Want to go together?");
  fireEvent.press(screen.getByRole("button", { name: "Send nudge" }));
  await waitFor(() => expect(workoutFriendsAPI.nudge).toHaveBeenCalledWith("Jamie", "Want to go together?"));
  expect(await screen.findByText("Nudge sent in Messages.")).toBeTruthy();
});

it("opens Add a friend directly even when there are existing friends", async () => {
  jest.mocked(workoutFriendsAPI.overview).mockResolvedValue({
    sharing: false,
    friends: [{ username: "Sam", status: "FRIEND", days: null, target: null, canNudgeAt: null }],
  });
  render(
    <SafeAreaProvider initialMetrics={initialWindowMetrics ?? {
      frame: { x: 0, y: 0, width: 400, height: 850 },
      insets: { top: 0, right: 0, bottom: 0, left: 0 },
    }}>
      <WorkoutFriends username="Alex" target={2} compact />
    </SafeAreaProvider>,
  );

  fireEvent.press(screen.getByRole("button", { name: "Better together, add a friend" }));
  const sendRequest = () => screen.getByRole("button", { name: "Send request" });
  expect(sendRequest()).toBeDisabled();
  const input = screen.getByLabelText("Friend’s username");
  fireEvent.changeText(input, "@alex");
  expect(sendRequest()).toBeDisabled();
  fireEvent.changeText(input, " @Jamie ");
  fireEvent.press(sendRequest());

  expect(await screen.findByText("Friend request sent.")).toBeTruthy();
  expect(workoutFriendsAPI.request).toHaveBeenCalledWith("Jamie");
  expect(sendRequest()).toBeDisabled();
  expect(screen.queryByText("Sam")).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Manage friends" }));
  expect(screen.getByText("Sam")).toBeTruthy();
  expect(screen.queryByText("Sharing preferences")).toBeNull();
  fireEvent.press(screen.getByRole("button", { name: "Close manage friends" }));
  expect(screen.queryByText("Sharing preferences")).toBeNull();
});
