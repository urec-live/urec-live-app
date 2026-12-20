import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AxiosError, AxiosHeaders } from "axios";
import React from "react";

import AiTab from "@/app/(tabs)/ai";
import { ReportMattButton } from "@/components/matt/ReportMattButton";
import { AI_REPORT_LIMITS, aiReportError, reportAiContent } from "@/services/chatAPI";
import { formatMattTurns, MATT_REPORT_TURNS, mattTranscript } from "@/services/mattTranscript";

jest.mock("@react-navigation/native", () => ({ useIsFocused: () => false }));
let mockUser: { username: string } | null = { username: "member" };
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("@/contexts/GymContext", () => ({ useGym: () => ({ gym: null }) }));
jest.mock("@/hooks/useKeyboardHeight", () => ({ useKeyboardHeight: () => 0 }));
jest.mock("@/components/matt/MattAvatar", () => ({ MattAvatar: () => null }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
// jest-expo's expo-crypto gives the same id every time, which would make each question replace the last
let mockIds = 0;
jest.mock("expo-crypto", () => ({ randomUUID: () => `request-${++mockIds}` }));
jest.mock("@/services/aiConsent", () => ({ confirmAssistantSharing: (allow: () => void) => allow() }));

// Signed in or not, as the API client decides from the saved token
let mockSignedIn = true;
const mockPost = jest.fn();
jest.mock("@/services/authAPI", () => ({
  __esModule: true,
  default: { post: (...args: unknown[]) => mockPost(...args) },
  hasStoredSession: async () => mockSignedIn,
}));
const mockGuestChat = jest.fn();
const mockGuestReport = jest.fn();
jest.mock("@/services/guestAiAPI", () => ({
  guestAiAPI: {
    usage: jest.fn(),
    chat: (...args: unknown[]) => mockGuestChat(...args),
    report: (...args: unknown[]) => mockGuestReport(...args),
  },
  guestAiError: () => "unavailable",
}));

const answer = (reply: string) => ({ reply, sources: [], answerability: "full", mode: "generated" });

function answered(status: number): AxiosError {
  const error = new AxiosError(`Request failed with status code ${status}`);
  error.response = { status, data: {}, statusText: "", headers: {}, config: { headers: new AxiosHeaders() } };
  return error;
}

/** The member's answers in order; reports succeed unless a test says otherwise. */
function serverAnswers(...replies: string[]) {
  const queue = [...replies];
  mockPost.mockImplementation(async (url: string) => {
    if (url === "/chat") return { data: answer(queue.shift() ?? "…") };
    if (url === "/ai/reports") return { data: {} };
    throw new Error(`unexpected ${url}`);
  });
}

async function ask(question: string) {
  fireEvent.changeText(screen.getByLabelText("Message the assistant"), question);
  await act(async () => fireEvent.press(screen.getByRole("button", { name: "Send message" })));
}

/** The modal's Report button (the answer flags read "Report" too, and come first). */
const modalReportButton = () => screen.getAllByRole("button", { name: "Report" }).at(-1)!;

async function reportWith(reasonLabel: string, note: string) {
  fireEvent.press(screen.getByRole("radio", { name: reasonLabel }));
  fireEvent.changeText(screen.getByLabelText("Details"), note);
  await act(async () => fireEvent.press(modalReportButton()));
}

const reportsSent = () => mockPost.mock.calls.filter(([url]) => url === "/ai/reports").map(([, body]) => body);

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = { username: "member" };
  mockSignedIn = true;
  mattTranscript.clear();
});

describe("Reporting an AI tab answer", () => {
  it("flags an answer and sends it with the question that came before it", async () => {
    serverAnswers("Squat with your knees over your toes.", "Lift whatever, form doesn't matter.");
    render(<AiTab />);
    await ask("How do I squat?");
    await ask("How heavy should I deadlift?");

    const flags = screen.getAllByRole("button", { name: "Report this answer" });
    expect(flags).toHaveLength(2);
    fireEvent.press(flags[1]);
    expect(screen.getByRole("header", { name: "Report this answer" })).toBeTruthy();
    expect(screen.getByText(/It goes to staff with the question you asked/)).toBeTruthy();

    await reportWith("Inappropriate content", "  Unsafe advice  ");

    expect(reportsSent()).toEqual([{
      source: "ASSISTANT",
      reason: "INAPPROPRIATE",
      note: "Unsafe advice",
      prompt: "How heavy should I deadlift?",
      content: "Lift whatever, form doesn't matter.",
    }]);
    expect(screen.getByText("Report sent")).toBeTruthy();
  });

  it("keeps the modal open with a message when the report fails", async () => {
    serverAnswers("Some answer");
    render(<AiTab />);
    await ask("A question");
    mockPost.mockImplementation(async (url: string) => {
      if (url === "/ai/reports") throw new AxiosError("Network Error", "ERR_NETWORK");
      return { data: answer("x") };
    });

    fireEvent.press(screen.getByRole("button", { name: "Report this answer" }));
    await reportWith("Spam", "");

    expect(screen.getByText("Can't reach the server. Check your connection and try again.")).toBeTruthy();
    expect(screen.queryByText("Report sent")).toBeNull();
    expect(modalReportButton()).toBeTruthy();

    // Trying again works
    mockPost.mockResolvedValue({ data: {} });
    await act(async () => fireEvent.press(modalReportButton()));
    expect(screen.getByText("Report sent")).toBeTruthy();
  });

  it("doesn't offer a flag on a message that failed to send", async () => {
    mockPost.mockRejectedValue(new AxiosError("Network Error", "ERR_NETWORK"));
    render(<AiTab />);
    await ask("Will this send?");

    expect(screen.getByText("Couldn’t send that message. Please try again.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Report this answer" })).toBeNull();
  });

  it("lets a guest report a preview answer, as the guest", async () => {
    mockUser = null;
    mockSignedIn = false;
    mockGuestChat.mockResolvedValue({ answer: answer("A preview answer"), usage: { chatRemaining: 9, mattSecondsRemaining: 600 } });
    mockGuestReport.mockResolvedValue(undefined);
    render(<AiTab />);
    await ask("What are the hours?");

    fireEvent.press(screen.getByRole("button", { name: "Report this answer" }));
    await reportWith("Something else", "Wrong hours");

    expect(mockGuestReport).toHaveBeenCalledWith({
      source: "ASSISTANT", reason: "OTHER", note: "Wrong hours", prompt: "What are the hours?", content: "A preview answer",
    });
    expect(reportsSent()).toHaveLength(0);
    expect(screen.getByText("Report sent")).toBeTruthy();
  });
});

describe("Reporting Matt", () => {
  it("stays hidden until Matt has said something", () => {
    render(<ReportMattButton />);
    expect(screen.queryByRole("button", { name: "Report Matt" })).toBeNull();

    act(() => mattTranscript.add("matt", "Hey, ready for chest day?"));

    expect(screen.getByRole("button", { name: "Report Matt" })).toBeTruthy();
  });

  it("sends Matt's recent turns as they were when Report was pressed", async () => {
    mockPost.mockResolvedValue({ data: {} });
    render(<ReportMattButton />);
    act(() => {
      mattTranscript.add("matt", "Old line that falls off");
      for (let i = 1; i <= MATT_REPORT_TURNS; i++) mattTranscript.add(i % 2 ? "member" : "matt", `Line ${i}`);
    });

    fireEvent.press(screen.getByRole("button", { name: "Report Matt" }));
    expect(screen.getByRole("header", { name: "Report Matt" })).toBeTruthy();
    act(() => mattTranscript.add("matt", "Said while the member wrote the note"));
    await reportWith("Harassment or bullying", "He was rude");

    expect(reportsSent()).toEqual([{
      source: "MATT",
      reason: "HARASSMENT",
      note: "He was rude",
      content: "Me: Line 1\nMatt: Line 2\nMe: Line 3\nMatt: Line 4\nMe: Line 5\nMatt: Line 6",
    }]);
    expect(screen.getByText("Report sent")).toBeTruthy();
  });

  it("shows why a Matt report failed and keeps the modal open", async () => {
    mockPost.mockRejectedValue(answered(429));
    render(<ReportMattButton />);
    act(() => mattTranscript.add("matt", "Something odd"));

    fireEvent.press(screen.getByRole("button", { name: "Report Matt" }));
    await reportWith("Spam", "");

    expect(screen.getByText("You've sent a lot of reports. Try again later.")).toBeTruthy();
    expect(modalReportButton()).toBeTruthy();
  });
});

describe("reportAiContent", () => {
  it("sends a member's report with their sign-in, trimmed to the server's limits", async () => {
    mockPost.mockResolvedValue({ data: {} });
    const long = "a".repeat(10) + "z".repeat(AI_REPORT_LIMITS.content);

    await reportAiContent({
      source: "ASSISTANT", reason: "SPAM", note: ` ${"n".repeat(600)} `, prompt: "p".repeat(2500), content: ` ${long} `,
    });

    const [url, body] = mockPost.mock.calls[0];
    expect(url).toBe("/ai/reports");
    expect(body.note).toHaveLength(AI_REPORT_LIMITS.note);
    expect(body.prompt).toHaveLength(AI_REPORT_LIMITS.prompt);
    // The newest part of a long transcript is kept
    expect(body.content).toBe("z".repeat(AI_REPORT_LIMITS.content));
    expect(mockGuestReport).not.toHaveBeenCalled();
  });

  it("leaves out an empty note and prompt", async () => {
    mockPost.mockResolvedValue({ data: {} });
    await reportAiContent({ source: "MATT", reason: "OTHER", note: "  ", content: "Matt: hi" });
    expect(mockPost).toHaveBeenCalledWith("/ai/reports", { source: "MATT", reason: "OTHER", content: "Matt: hi" });
  });

  it("goes as the guest when nobody is signed in", async () => {
    mockSignedIn = false;
    mockGuestReport.mockResolvedValue(undefined);
    await reportAiContent({ source: "ASSISTANT", reason: "OTHER", content: "Preview" });
    expect(mockGuestReport).toHaveBeenCalledWith({ source: "ASSISTANT", reason: "OTHER", content: "Preview" });
    expect(mockPost).not.toHaveBeenCalled();
  });

  it("explains failures", () => {
    expect(aiReportError(new AxiosError("Network Error", "ERR_NETWORK"))).toMatch(/Can't reach the server/);
    expect(aiReportError(answered(429))).toMatch(/a lot of reports/);
    expect(aiReportError(answered(401))).toBe("Please sign in again.");
    expect(aiReportError(answered(500))).toBe("Couldn't send your report. Please try again.");
    expect(aiReportError(new Error("x"))).toBe("Couldn't send your report. Please try again.");
  });
});

describe("Matt's transcript", () => {
  it("keeps the last few non-blank turns and formats them", () => {
    mattTranscript.add("matt", "   ");
    expect(mattTranscript.get()).toEqual([]);
    for (let i = 0; i < MATT_REPORT_TURNS + 3; i++) mattTranscript.add("member", `t${i}`);
    expect(mattTranscript.get()).toHaveLength(MATT_REPORT_TURNS);
    expect(mattTranscript.get()[0].text).toBe("t3");
    expect(formatMattTurns([{ speaker: "matt", text: "Hi" }, { speaker: "member", text: "Yo" }])).toBe("Matt: Hi\nMe: Yo");

    const listener = jest.fn();
    const unsubscribe = mattTranscript.subscribe(listener);
    mattTranscript.clear();
    expect(listener).toHaveBeenCalledTimes(1);
    mattTranscript.clear();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});
