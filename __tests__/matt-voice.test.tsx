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


jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "member" } }) }));
jest.mock("@/services/assistantContextAPI", () => ({ assistantContextAPI: {
  context: jest.fn().mockResolvedValue({ username: "member", plan: { state: "missing", data: null } }),
  history: jest.fn(),
} }));

it("refreshes personal facts through the existing state tool and after saved-data changes", async () => {
  const { assistantContextAPI } = require("@/services/assistantContextAPI");
  const { assistantContextChanged } = require("@/services/assistantContextEvents");
  assistantContextAPI.context.mockResolvedValue({ username: "member", plan: { state: "ready", data: { name: "Push split" } } });
  render(<MattVoice compact session={before} act={actWorkout} />);
  const hooks = mockConversation.mock.lastCall![0] as {
    onConnect: () => void; clientTools: { get_session_state: () => Promise<string> };
  };
  await act(async () => hooks.onConnect());
  const first = JSON.parse(await hooks.clientTools.get_session_state());
  expect(first.personal_context.data.plan.data.name).toBe("Push split");
  assistantContextAPI.context.mockResolvedValue({ username: "member", plan: { state: "ready", data: { name: "Pull split" } } });
  await act(async () => assistantContextChanged());
  expect(mockSendContextualUpdate).toHaveBeenCalledWith(expect.stringContaining("Pull split"));
  expect(JSON.parse(await hooks.clientTools.get_session_state()).personal_context.data.plan.data.name).toBe("Pull split");
});

it("discards personal context fetched for a gym that changed while the request was in flight", async () => {
  const { assistantContextAPI } = require("@/services/assistantContextAPI");
  const pending: ((data: unknown) => void)[] = [];
  assistantContextAPI.context.mockImplementation(() => new Promise(resolve => pending.push(resolve)));
  const view = render(<MattVoice gym={{ id: 1, name: "Old gym" }} session={before} act={actWorkout} />);
  const hooks = mockConversation.mock.lastCall![0] as { onConnect: () => void };
  await act(async () => hooks.onConnect());
  const old = [...pending];
  assistantContextAPI.context.mockResolvedValue({ username: "member", gym: { state: "ready", data: { id: 2, name: "New gym" } } });
  await act(async () => view.rerender(<MattVoice gym={{ id: 2, name: "New gym" }} session={before} act={actWorkout} />));
  await act(async () => old.forEach(resolve => resolve({ username: "member", gym: { data: { name: "Old gym" } } })));
  expect(mockSendContextualUpdate).toHaveBeenCalledWith(expect.stringContaining("New gym"));
  expect(mockSendContextualUpdate.mock.calls.some(([text]) => text.includes("Old gym"))).toBe(false);
});
