import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { AppleSignInButton } from "@/components/AppleSignInButton";
import { nativeAppleSignIn, nativeGoogleSignIn } from "@/services/nativeSignIn";

jest.mock("@/services/nativeSignIn", () => ({
  nativeGoogleSignIn: jest.fn(), nativeAppleSignIn: jest.fn(),
  signInWasCancelled: (error: { code?: string }) => error?.code === "ERR_REQUEST_CANCELED",
  nativeSignInError: (_error: unknown, provider: string) => `${provider} sign-in could not finish. Please try again.`,
}));
jest.mock("@react-native-google-signin/google-signin", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  const Button = (props: any) => <Pressable {...props}><Text>Google</Text></Pressable>;
  Button.Size = { Wide: 1 }; Button.Color = { Light: 1 };
  return { GoogleSigninButton: Button };
});
jest.mock("expo-apple-authentication", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  return {
    isAvailableAsync: () => Promise.resolve(true),
    AppleAuthenticationButton: (props: any) => <Pressable {...props}><Text>Apple</Text></Pressable>,
    AppleAuthenticationButtonType: { CONTINUE: 1 }, AppleAuthenticationButtonStyle: { BLACK: 1 },
  };
});

beforeEach(() => jest.clearAllMocks());

test("Google blocks duplicate taps and releases the form after cancellation", async () => {
  let finish!: (value: null) => void;
  jest.mocked(nativeGoogleSignIn).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const onToken = jest.fn(); const onBusy = jest.fn();
  render(<GoogleSignInButton onToken={onToken} onBusyChange={onBusy} />);
  fireEvent.press(screen.getByText("Google"));
  fireEvent.press(screen.getByText("Google"));
  expect(nativeGoogleSignIn).toHaveBeenCalledTimes(1);
  await act(async () => finish(null));
  expect(onToken).not.toHaveBeenCalled();
  expect(onBusy.mock.calls).toEqual([[true], [false]]);
});

test("Google exchanges a token and permits recovery after a native failure", async () => {
  jest.mocked(nativeGoogleSignIn).mockRejectedValueOnce(new Error("native failure")).mockResolvedValueOnce("token");
  const onToken = jest.fn();
  render(<GoogleSignInButton onToken={onToken} />);
  fireEvent.press(screen.getByText("Google"));
  expect(await screen.findByText("Google sign-in could not finish. Please try again.")).toBeTruthy();
  fireEvent.press(screen.getByText("Google"));
  await waitFor(() => expect(onToken).toHaveBeenCalledWith("token"));
});

test("Apple cancellation releases pending state without an error", async () => {
  jest.mocked(nativeAppleSignIn).mockRejectedValue({ code: "ERR_REQUEST_CANCELED" });
  const onCredential = jest.fn(); const onBusy = jest.fn();
  render(<AppleSignInButton onCredential={onCredential} onBusyChange={onBusy} />);
  fireEvent.press(await screen.findByText("Apple"));
  await waitFor(() => expect(onBusy).toHaveBeenLastCalledWith(false));
  expect(onCredential).not.toHaveBeenCalled();
  expect(screen.queryByRole("alert")).toBeNull();
});
