import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Alert } from "react-native";
import AiTab from "@/app/(tabs)/ai";
import { chatAPI } from "@/services/chatAPI";

jest.mock("@react-navigation/native", () => ({ useIsFocused: () => false }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "member" } }) }));
jest.mock("@/contexts/GymContext", () => ({ useGym: () => ({ gym: null }) }));
jest.mock("@/hooks/useKeyboardHeight", () => ({ useKeyboardHeight: () => 0 }));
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
  expect(chatAPI.send).toHaveBeenCalledWith([{ role: "user", content: "What are the gym hours?" }]);
  expect(screen.getByText("Test reply")).toBeTruthy();
  prompt.mockRestore();
});
