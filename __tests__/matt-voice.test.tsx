import { act, render } from "@testing-library/react-native";
import api from "@/services/authAPI";
import { MattVoice } from "@/components/matt/MattVoice";
import type { MattSession } from "@/services/mattWorkout";

const mockSendUserMessage = jest.fn();
const mockSendContextualUpdate = jest.fn();
const mockStartSession = jest.fn();
const mockSetVolume = jest.fn();
const mockConversation = jest.fn((_options: unknown) => ({
  status: "connected",
  isSpeaking: false,
  sendUserMessage: mockSendUserMessage,
  sendContextualUpdate: mockSendContextualUpdate,
  startSession: mockStartSession,
  setVolume: mockSetVolume,
  sendUserActivity: jest.fn(),
  endSession: jest.fn(),
}));

jest.mock("@elevenlabs/react-native", () => ({
  ConversationProvider: ({ children }: { children: React.ReactNode }) => children,
  useConversation: (options: unknown) => mockConversation(options),
}));
jest.mock("@livekit/react-native", () => ({
  AudioDeviceModule: { setMuteMode: jest.fn() },
  AudioEngineMuteMode: { InputMixer: "inputMixer" },
  AudioSession: { getAudioOutputs: jest.fn().mockResolvedValue([]) },
}));
jest.mock("@/services/authAPI", () => ({ post: jest.fn() }));
jest.mock("@/services/machineAPI", () => ({ machineAPI: { listAll: jest.fn() } }));
jest.mock("@/services/mattPocket", () => ({
  mattPocket: {
    permission: jest.fn().mockResolvedValue(true),
    start: jest.fn().mockResolvedValue(undefined),
    stop: jest.fn().mockResolvedValue(undefined),
    addListener: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

const before: MattSession = {
  id: "preview", revision: 1, setStartedAt: 0, restUntil: null, ended: false,
  pending: [], completed: [],
  queue: [{
    id: 23, instance: "fly", name: "Cable Fly", muscle: "Chest", timed: false,
    sets: [], setTargets: [{ reps: 10, weightLbs: 60 }],
  }],
};
const updated: MattSession = {
  ...before,
  revision: 2,
  queue: [{ ...before.queue[0], setTargets: [{ reps: 14, weightLbs: 60 }] }],
};
const line = "Updated Cable Fly to 14 reps.";
const actWorkout = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.mocked(api.post).mockResolvedValue({ data: { token: "test-token" } });
});

afterEach(() => jest.useRealTimers());

it("shares the committed voice edit immediately and does not start another reply", async () => {
  const onTranscript = jest.fn(() => ({ session: updated, line }));
  const view = render(<MattVoice compact session={before} act={actWorkout} onTranscript={onTranscript} />);
  const hooks = mockConversation.mock.lastCall![0] as {
    onConnect: () => void;
    onMessage: (message: { source: string; message: string }) => void;
    clientTools: { get_session_state: () => Promise<string> };
  };
  await act(async () => hooks.onConnect());
  act(() => hooks.onMessage({ source: "user", message: "Change the reps to 14" }));

  expect(onTranscript).toHaveBeenCalledWith("Change the reps to 14", 1);
  const committed = JSON.parse(mockSendContextualUpdate.mock.lastCall![0]);
  expect(committed).toMatchObject({
    current: { planned_reps: 14 },
    voice_edit: { success: true, result: line },
  });
  expect(JSON.parse(await hooks.clientTools.get_session_state())).toMatchObject(committed);

  view.rerender(<MattVoice compact session={updated} act={actWorkout} onTranscript={onTranscript} />);
  act(() => jest.advanceTimersByTime(1000));
  expect(mockSendUserMessage).not.toHaveBeenCalled();
});

it("still asks Matt to announce a change made in the workout UI", async () => {
  const view = render(<MattVoice compact session={before} act={actWorkout} />);
  const hooks = mockConversation.mock.lastCall![0] as { onConnect: () => void };
  await act(async () => hooks.onConnect());
  view.rerender(<MattVoice compact session={updated} act={actWorkout} cueLine={line} />);
  act(() => jest.advanceTimersByTime(1000));
  expect(mockSendUserMessage).toHaveBeenCalledTimes(1);
  expect(mockSendUserMessage).toHaveBeenCalledWith(expect.stringContaining(line));
});

it.each([
  ["I'm walking to the equipment. Give me two or three minutes.", "I'm ready"],
  ["Stop talking until I ask you to speak again.", "You can talk now"],
  ["Please stay quiet.", "Resume coaching"],
  ["Please be quiet.", null],
])("waits without a deadline after %s", async (request, resume) => {
  const onTranscript = jest.fn();
  const props = { compact: true, session: before, act: actWorkout, onTranscript };
  const view = render(<MattVoice {...props} equipmentClaim={0} />);
  const hooks = mockConversation.mock.lastCall![0] as {
    onConnect: () => void;
    onMessage: (message: { source: string; message: string }) => void;
  };
  await act(async () => hooks.onConnect());
  act(() => hooks.onMessage({ source: "user", message: request }));
  act(() => jest.advanceTimersByTime(4 * 60000));
  expect(view.getByText("Waiting until you’re ready")).toBeTruthy();
  expect(mockSetVolume).toHaveBeenLastCalledWith({ volume: 0 });
  expect(mockSendUserMessage).not.toHaveBeenCalled();

  act(() => hooks.onMessage({ source: "user", message: "I'm not ready yet" }));
  expect(mockSetVolume).toHaveBeenLastCalledWith({ volume: 0 });

  if (resume) act(() => hooks.onMessage({ source: "user", message: resume }));
  else view.rerender(<MattVoice {...props} equipmentClaim={1} />);
  expect(mockSetVolume).toHaveBeenLastCalledWith({ volume: 1 });
  expect(view.queryByText("Waiting until you’re ready")).toBeNull();
});

jest.mock("@/services/guestAiAPI", () => ({ guestAiAPI: {}, guestAiError: () => "unavailable" }));

it("keeps Matt's recent turns for Report Matt, starting fresh with each session", async () => {
  const { mattTranscript } = jest.requireActual("@/services/mattTranscript") as typeof import("@/services/mattTranscript");
  mattTranscript.add("matt", "A line from an earlier session");
  const view = render(<MattVoice compact session={before} act={actWorkout} />);
  expect(mattTranscript.get()).toEqual([]);
  expect(view.queryByRole("button", { name: "Report Matt" })).toBeNull();
  const hooks = mockConversation.mock.lastCall![0] as {
    onConnect: () => void;
    onMessage: (message: { source: string; message: string }) => void;
  };
  await act(async () => hooks.onConnect());

  act(() => hooks.onMessage({ source: "ai", message: "Hey! Ready for Cable Fly?" }));
  act(() => hooks.onMessage({ source: "user", message: "Yes, let's go" }));

  expect(mattTranscript.get()).toEqual([
    { speaker: "matt", text: "Hey! Ready for Cable Fly?" },
    { speaker: "member", text: "Yes, let's go" },
  ]);
  expect(view.getByRole("button", { name: "Report Matt" })).toBeTruthy();

  // Still there after the session ends, for the screen to offer
  view.unmount();
  expect(mattTranscript.get()).toHaveLength(2);
  mattTranscript.clear();
});
