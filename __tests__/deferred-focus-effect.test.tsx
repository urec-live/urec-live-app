import { act, renderHook } from "@testing-library/react-native";
import { useDeferredFocusEffect } from "../hooks/useDeferredFocusEffect";

const mockListeners = new Map<string, (event: { data: { closing: boolean } }) => void>();
const mockNavigation = {
  addListener: jest.fn((name: string, listener: (event: { data: { closing: boolean } }) => void) => {
    mockListeners.set(name, listener);
    return () => mockListeners.delete(name);
  }),
};
jest.mock("@react-navigation/native", () => ({ useNavigation: () => mockNavigation }));
jest.mock("expo-router", () => {
  const { useEffect } = jest.requireActual("react");
  return { useFocusEffect: (effect: () => void) => useEffect(effect, [effect]) };
});

beforeEach(() => { jest.useFakeTimers(); mockListeners.clear(); });
afterEach(() => { jest.useRealTimers(); });

it("waits through a long interactive transition and refreshes once after it completes", () => {
  const cleanup = jest.fn();
  const effect = jest.fn(() => cleanup);
  const { unmount } = renderHook(() => useDeferredFocusEffect(effect));
  act(() => mockListeners.get("transitionStart")!({ data: { closing: false } }));
  act(() => jest.advanceTimersByTime(2000));
  expect(effect).not.toHaveBeenCalled();
  act(() => mockListeners.get("transitionEnd")!({ data: { closing: false } }));
  act(() => jest.advanceTimersByTime(1000));
  expect(effect).toHaveBeenCalledTimes(1);
  unmount();
  expect(cleanup).toHaveBeenCalledTimes(1);
  expect(mockListeners.size).toBe(0);
});

it("refreshes on tab focus when no stack transition is emitted", () => {
  const effect = jest.fn();
  const { unmount } = renderHook(() => useDeferredFocusEffect(effect));
  act(() => jest.advanceTimersByTime(599));
  expect(effect).not.toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(1));
  expect(effect).toHaveBeenCalledTimes(1);
  unmount();
});

it("cancels pending refresh work when focus is lost", () => {
  const effect = jest.fn();
  const { unmount } = renderHook(() => useDeferredFocusEffect(effect));
  unmount();
  act(() => jest.advanceTimersByTime(1000));
  expect(effect).not.toHaveBeenCalled();
  expect(mockListeners.size).toBe(0);
});
