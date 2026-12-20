import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react-native";
import { AxiosError, AxiosHeaders } from "axios";
import React from "react";

import CommunityChatScreen from "@/app/chat/community";
import DMConversationScreen from "@/app/chat/dm/[username]";
import { useChatMessages } from "@/hooks/useChatMessages";
import type { ChatMessageResponse } from "@/services/messagingAPI";

jest.mock("@/services/cachedResources", () => ({ cacheKeys: { user: jest.fn() } }));
jest.mock("@/services/resourceCache", () => ({ peekCached: jest.fn(), writeCached: jest.fn() }));
jest.mock("expo-router", () => ({
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ username: "alex" }),
}));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock("expo-image", () => {
  const { createElement } = jest.requireActual("react");
  const { View } = jest.requireActual("react-native");
  return { Image: (props: Record<string, unknown>) => createElement(View, props) };
});

// The signed-in member, with the rules version this device saved. setCommunityRulesVersion
// updates it the way AuthContext does, so the room redraws.
let mockSavedVersion: number | null | undefined;
const mockSetVersion = jest.fn();
jest.mock("@/contexts/AuthContext", () => {
  const { useCallback, useState } = jest.requireActual("react");
  return {
    useAuth: () => {
      const [version, setVersion] = useState(mockSavedVersion);
      const setCommunityRulesVersion = useCallback(async (next: number | null) => {
        mockSetVersion(next);
        setVersion(next);
      }, []);
      return { user: { username: "sam", communityRulesVersion: version }, setCommunityRulesVersion };
    },
  };
});

const mockGetStatus = jest.fn();
const mockAccept = jest.fn();

const mockLive: ((m: ChatMessageResponse) => void)[] = [];
const mockErrors: ((e: { clientId: string | null; code: string; message: string }) => void)[] = [];
const mockSendCommunity = jest.fn((_m: unknown) => true);
const mockSendDM = jest.fn((_r: string, _m: unknown) => true);
jest.mock("@/services/websocketService", () => ({
  __esModule: true,
  default: {
    connect: jest.fn(),
    sendCommunityMessage: (m: unknown) => mockSendCommunity(m),
    sendDM: (r: string, m: unknown) => mockSendDM(r, m),
    subscribeToCommunity: (cb: (m: ChatMessageResponse) => void) => {
      mockLive.push(cb);
      return () => mockLive.splice(mockLive.indexOf(cb), 1);
    },
    subscribeToUserQueue: (cb: (m: ChatMessageResponse) => void) => {
      mockLive.push(cb);
      return () => mockLive.splice(mockLive.indexOf(cb), 1);
    },
    subscribeToChatErrors: (cb: (e: any) => void) => {
      mockErrors.push(cb);
      return () => mockErrors.splice(mockErrors.indexOf(cb), 1);
    },
    onConnect: () => () => {},
  },
}));

const mockUploadPhoto = jest.fn();
jest.mock("@/services/messagingAPI", () => ({
  HISTORY_PAGE_SIZE: 50,
  messagingAPI: {
    getModeration: jest.fn(async () => ({ blockedUsers: [], mediaEnabled: true })),
    getCommunityHistory: jest.fn(async () => []),
    getDMHistory: jest.fn(async () => []),
    markRead: jest.fn(async () => undefined),
    uploadPhoto: (...a: unknown[]) => mockUploadPhoto(...a),
    getCommunityRules: () => mockGetStatus(),
    acceptCommunityRules: () => mockAccept(),
  },
}));
jest.mock("@/services/klipyAPI", () => ({ klipyAPI: { trending: jest.fn(), search: jest.fn() } }));

const RULES_REQUIRED = { code: "COMMUNITY_RULES_REQUIRED", error: "Agree to the community rules before you post in chat." };

function refused(status: number, data: unknown): AxiosError {
  const error = new AxiosError(`Request failed with status code ${status}`);
  error.response = { status, data, statusText: "", headers: {}, config: { headers: new AxiosHeaders() } };
  return error;
}

const messageInput = () => screen.getByLabelText("Message");
const sendButton = () => screen.getByRole("button", { name: "Send" });

beforeEach(() => {
  jest.clearAllMocks();
  mockLive.length = 0;
  mockErrors.length = 0;
  mockSavedVersion = undefined;
  mockGetStatus.mockResolvedValue({ acceptedVersion: null, currentVersion: 1, accepted: false });
  mockAccept.mockResolvedValue({ acceptedVersion: 1, currentVersion: 1, accepted: true });
  mockSendCommunity.mockReturnValue(true);
  mockSendDM.mockReturnValue(true);
});

describe("Community rules in chat", () => {
  it("asks a member who hasn't agreed, and keeps the composer off after Not now", async () => {
    render(<CommunityChatScreen />);

    expect(await screen.findByTestId("community-rules-sheet")).toBeTruthy();
    expect(screen.getByText("What isn’t allowed")).toBeTruthy();
    expect(messageInput().props.editable).toBe(false);

    fireEvent.press(screen.getByRole("button", { name: "Not now" }));

    expect(screen.queryByTestId("community-rules-sheet")).toBeNull();
    expect(screen.getByText("Agree to the community rules to post.")).toBeTruthy();
    expect(messageInput().props.editable).toBe(false);
    fireEvent.changeText(messageInput(), "hello");
    fireEvent.press(sendButton());
    expect(mockSendCommunity).not.toHaveBeenCalled();
    expect(sendButton().props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByRole("button", { name: "GIFs and stickers" }).props.accessibilityState).toMatchObject({ disabled: true });

    // The rules can be opened again from the bar
    fireEvent.press(screen.getByRole("button", { name: "Review community rules" }));
    expect(screen.getByTestId("community-rules-sheet")).toBeTruthy();
  });

  it("turns the composer on once the member agrees", async () => {
    render(<CommunityChatScreen />);
    await screen.findByTestId("community-rules-sheet");

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Agree" })));

    expect(mockAccept).toHaveBeenCalledTimes(1);
    expect(mockSetVersion).toHaveBeenLastCalledWith(1);
    expect(screen.queryByTestId("community-rules-sheet")).toBeNull();
    expect(screen.queryByText("Agree to the community rules to post.")).toBeNull();
    expect(messageInput().props.editable).toBe(true);

    fireEvent.changeText(messageInput(), "hello");
    fireEvent.press(sendButton());
    expect(mockSendCommunity).toHaveBeenCalledWith(expect.objectContaining({ kind: "TEXT", content: "hello" }));
  });

  it("says when the agreement couldn't be saved, and keeps the sheet open", async () => {
    mockAccept.mockRejectedValue(new AxiosError("Network Error", "ERR_NETWORK"));
    render(<CommunityChatScreen />);
    await screen.findByTestId("community-rules-sheet");

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Agree" })));

    expect(screen.getByText("Couldn’t save that. Check your connection and try again.")).toBeTruthy();
    expect(screen.getByTestId("community-rules-sheet")).toBeTruthy();
    expect(mockSetVersion).not.toHaveBeenCalled();
    expect(messageInput().props.editable).toBe(false);
  });

  it("doesn't ask again when the account already agreed on another device", async () => {
    mockGetStatus.mockResolvedValue({ acceptedVersion: 1, currentVersion: 1, accepted: true });
    render(<CommunityChatScreen />);

    await waitFor(() => expect(mockSetVersion).toHaveBeenCalledWith(1));
    expect(screen.queryByTestId("community-rules-sheet")).toBeNull();
    expect(messageInput().props.editable).toBe(true);
  });

  it("doesn't check with the server when this device already has the agreement", async () => {
    mockSavedVersion = 1;
    render(<CommunityChatScreen />);
    await screen.findByLabelText("Message");

    expect(mockGetStatus).not.toHaveBeenCalled();
    expect(screen.queryByTestId("community-rules-sheet")).toBeNull();
    expect(messageInput().props.editable).toBe(true);
  });

  it("asks again when the server refuses a send because the rules changed", async () => {
    mockSavedVersion = 1;
    render(<CommunityChatScreen />);
    fireEvent.changeText(await screen.findByLabelText("Message"), "hello");
    fireEvent.press(sendButton());
    const { clientId } = mockSendCommunity.mock.calls[0][0] as { clientId: string };

    act(() => mockErrors.forEach((cb) => cb({ clientId, ...RULES_REQUIRED, message: RULES_REQUIRED.error })));

    expect(mockSetVersion).toHaveBeenCalledWith(null);
    expect(await screen.findByTestId("community-rules-sheet")).toBeTruthy();
    expect(screen.getByText(/^Agree to the rules first/)).toBeTruthy();
    expect(messageInput().props.editable).toBe(false);
  });

  it("asks in a DM too", async () => {
    render(<DMConversationScreen />);

    expect(await screen.findByTestId("community-rules-sheet")).toBeTruthy();
    fireEvent.press(screen.getByRole("button", { name: "Not now" }));
    expect(messageInput().props.editable).toBe(false);
    expect(screen.getByRole("button", { name: "Review community rules" })).toBeTruthy();
  });
});

describe("useChatMessages and the rules", () => {
  async function room() {
    const onRulesRequired = jest.fn();
    const hook = renderHook(() => useChatMessages({ channel: "community", me: "sam", onRulesRequired }));
    await waitFor(() => expect(hook.result.current.loading).toBe(false));
    return { ...hook, onRulesRequired };
  }

  it("reports a send refused for the rules, and only that code", async () => {
    const { result, onRulesRequired } = await room();
    act(() => result.current.send({ kind: "TEXT", content: "one" }));
    act(() => result.current.send({ kind: "TEXT", content: "two" }));
    const [first, second] = mockSendCommunity.mock.calls.map((c) => (c[0] as { clientId: string }).clientId);

    act(() => mockErrors.forEach((cb) => cb({ clientId: first, code: "TOO_LONG", message: "Too long" })));
    expect(onRulesRequired).not.toHaveBeenCalled();

    act(() => mockErrors.forEach((cb) => cb({ clientId: second, ...RULES_REQUIRED, message: RULES_REQUIRED.error })));
    expect(onRulesRequired).toHaveBeenCalledTimes(1);
    expect(result.current.rows.find((r) => r.message.clientId === second)).toMatchObject({ status: "failed", error: "Agree to the rules first" });
  });

  it("reports a photo upload refused for the rules, but not other refusals", async () => {
    const { result, onRulesRequired } = await room();
    const photo = { uri: "file:///cache/shot.jpg", width: 1600, height: 1200 };

    mockUploadPhoto.mockRejectedValueOnce(refused(403, { code: "SOMETHING_ELSE" }));
    await act(async () => result.current.send({ kind: "IMAGE", photo, caption: "" }));
    expect(onRulesRequired).not.toHaveBeenCalled();

    mockUploadPhoto.mockRejectedValueOnce(refused(403, RULES_REQUIRED));
    await act(async () => result.current.send({ kind: "IMAGE", photo, caption: "" }));
    expect(onRulesRequired).toHaveBeenCalledTimes(1);
    expect(result.current.rows.map((r) => r.error)).toContain("Agree to the rules first");
    expect(mockSendCommunity).not.toHaveBeenCalled();
  });
});
