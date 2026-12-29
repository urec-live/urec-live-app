import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Alert } from "react-native";
import AiTab from "@/app/(tabs)/(ai)/ai";
import { chatAPI } from "@/services/chatAPI";

jest.mock("@react-navigation/native", () => ({ useIsFocused: () => false }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "member" } }) }));
jest.mock("@/contexts/GymContext", () => ({ useGym: () => ({ gym: null }) }));
jest.mock("@/hooks/useKeyboardHeight", () => ({ useKeyboardHeight: () => 0 }));
jest.mock("@/hooks/useCachedResource", () => ({ useCachedResource: () => ({ data: [] }) }));
jest.mock("@/services/cachedResources", () => ({ cacheKeys: { planCatalog: () => "catalog", machines: "machines" }, STALE_MS: { catalog: 0 } }));
jest.mock("@/services/guestWorkouts", () => ({ useGuestCatalog: () => ({ data: [] }) }));
jest.mock("@/components/matt/MattAvatar", () => ({ MattAvatar: () => null }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("@/services/chatAPI", () => ({ chatAPI: { send: jest.fn() } }));

it("keeps a declined message local and sends only after explicit permission", async () => {
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  jest.mocked(chatAPI.send).mockResolvedValue({ reply: "Test reply", sources: [], answerability: "full", mode: "generated" });
  render(<AiTab />);
  const input = () => screen.getByLabelText("Message the assistant");
  const send = () => fireEvent.press(screen.getByRole("button", { name: "Send message" }));
  fireEvent.changeText(input(), "What are the gym hours?");
  send();
  expect(prompt.mock.lastCall?.[1]).toMatch(/Groq.*Tavily/);
  expect(chatAPI.send).not.toHaveBeenCalled();
  prompt.mock.lastCall?.[2]?.find(({ text }) => text === "Not now")?.onPress?.();
  expect(input().props.value).toBe("What are the gym hours?");
  expect(chatAPI.send).not.toHaveBeenCalled();

  send();
  await act(async () => {
    prompt.mock.lastCall?.[2]?.find(({ text }) => text === "Allow and send")?.onPress?.();
  });
  expect(chatAPI.send).toHaveBeenCalledWith([{ role: "user", content: "What are the gym hours?" }], undefined);
  expect(screen.getByText("Test reply")).toBeTruthy();
  prompt.mockRestore();
});

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));

jest.mock("@/services/guestAiAPI", () => ({ guestAiAPI: {}, guestAiError: () => "unavailable" }));

jest.mock("@/contexts/WorkoutContext", () => ({ useWorkout: () => ({ currentSession: null }) }));

it("discards a pending reply when the personal context changes", async () => {
  const { assistantContextChanged } = require("@/services/assistantContextEvents");
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  let resolveReply!: (value: import("@/services/chatAPI").ChatResponse) => void;
  jest.mocked(chatAPI.send).mockImplementationOnce(() => new Promise(resolve => { resolveReply = resolve; }));
  render(<AiTab />);
  fireEvent.changeText(screen.getByLabelText("Message the assistant"), "What is my split?");
  fireEvent.press(screen.getByRole("button", { name: "Send message" }));
  await act(async () => prompt.mock.lastCall?.[2]?.find(({ text }) => text === "Allow and send")?.onPress?.());
  await act(async () => {
    assistantContextChanged();
    resolveReply({ reply: "An outdated personal plan", sources: [], answerability: "full", mode: "generated" });
  });
  expect(screen.queryByText("An outdated personal plan")).toBeNull();
  expect(screen.getByText("Couldn’t send that message. Please try again.")).toBeTruthy();
  prompt.mockRestore();
});

jest.mock("@/services/machineAPI", () => ({ machineAPI: { listAll: jest.fn() } }));
