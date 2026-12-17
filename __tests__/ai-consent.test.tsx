import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Alert } from "react-native";
import AiTab from "@/app/(tabs)/ai";
import { guestAiAPI } from "@/services/guestAiAPI";
import { chatAPI } from "@/services/chatAPI";

const mockPush = jest.fn();
const mockUseAuth = jest.fn((): { user: { username: string } | null } => ({ user: { username: "member" } }));
const mockUseGym = jest.fn((): { gym: { id: number; name: string } | null } => ({ gym: null }));

jest.mock("@react-navigation/native", () => ({ useIsFocused: () => true }));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => mockUseAuth() }));
jest.mock("@/contexts/GymContext", () => ({ useGym: () => mockUseGym() }));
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

jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));

jest.mock("@/services/guestAiAPI", () => ({ guestAiAPI: { usage: jest.fn(), chat: jest.fn() }, guestAiError: () => "unavailable" }));

it.each(["guest with exhausted quota", "independent member", "gym member"])(
  "opens Academy directly from the AI tab for a %s",
  async mode => {
    const guest = mode === "guest with exhausted quota";
    mockUseAuth.mockReturnValue({ user: guest ? null : { username: "member" } });
    mockUseGym.mockReturnValue({ gym: mode === "gym member" ? { id: 1, name: "UREC" } : null });
    jest.mocked(guestAiAPI.usage).mockResolvedValue({ chatRemaining: 0, mattSecondsRemaining: 600 });
    jest.clearAllMocks();

    render(<AiTab />);
    if (guest) await screen.findByText("You’ve used your 10 preview messages.");
    const firstPrompt = mode === "gym member" ? "What are the UREC hours?" : "What are good dumbbell exercises for beginners?";
    expect(screen.getByText(firstPrompt)).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Academy" }));
    expect(mockPush).toHaveBeenCalledWith("/academy");
    expect(guestAiAPI.chat).not.toHaveBeenCalled();
    expect(chatAPI.send).not.toHaveBeenCalled();
  }
);
