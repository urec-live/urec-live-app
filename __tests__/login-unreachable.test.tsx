import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AxiosError, AxiosHeaders } from "axios";
import React from "react";
import { Alert, Platform } from "react-native";

import LoginScreen from "@/app/(tabs)/(profile)/(auth)/login";
import { clearPendingSignUp, getPendingSignUp } from "@/services/pendingSignUp";

const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ replace: jest.fn(), push: mockPush }) }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0 }),
}));

jest.mock("../components/AppleSignInButton", () => ({ AppleSignInButton: () => null }));

const mockSignIn = jest.fn();
const mockSignUp = jest.fn();
const mockSignInWithGoogle = jest.fn();
jest.mock("../contexts/AuthContext", () => ({
  useAuth: () => ({ signIn: mockSignIn, signUp: mockSignUp, signInWithGoogle: mockSignInWithGoogle }),
}));
// Stands in for Google's button: hands the screen an ID token when pressed
jest.mock("../components/GoogleSignInButton", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  return {
    GoogleSignInButton: ({ onToken }: { onToken: (idToken: string) => void }) => (
      <Pressable onPress={() => onToken("google-id-token")}>
        <Text>Continue with Google</Text>
      </Pressable>
    ),
  };
});

const networkError = () => new AxiosError("Network Error", "ERR_NETWORK", { headers: new AxiosHeaders() });
const answered = (status: number, data: unknown = {}) =>
  new AxiosError(`Request failed with status code ${status}`, "ERR_BAD_REQUEST", { headers: new AxiosHeaders() }, null, {
    status,
    statusText: "",
    data,
    headers: {},
    config: { headers: new AxiosHeaders() },
  });

const SHORT = "Can't reach UREC Live right now. Check your Wi-Fi or mobile data, then try again.";

function fillIn(fields: Record<string, string>) {
  for (const [label, value] of Object.entries(fields)) {
    fireEvent.changeText(screen.getByLabelText(label), value);
  }
}

describe("Login when the server can't be reached", () => {
  let alert: jest.SpyInstance;
  beforeEach(() => {
    jest.clearAllMocks();
    alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });
  const defaultPlatform = Platform.OS;
  afterEach(() => {
    alert.mockRestore();
    Platform.OS = defaultPlatform;
  });

  it("shows native Google sign-in alongside username/password on iOS", () => {
    Platform.OS = "ios";
    render(<LoginScreen />);
    expect(screen.getByText("Login")).toBeTruthy();
    expect(screen.getByText("Continue with Google")).toBeTruthy();
    expect(screen.getByText("or")).toBeTruthy();
  });

  it("says UREC Live can't be reached instead of blaming the password", async () => {
    mockSignIn.mockRejectedValue(networkError());
    render(<LoginScreen />);
    fillIn({ Username: "sam", Password: "secret" });

    fireEvent.press(screen.getByText("Login"));

    await waitFor(() => expect(alert).toHaveBeenCalledWith("Couldn't sign in", SHORT));
  });

  it("still says the credentials are wrong when the server answers that", async () => {
    mockSignIn.mockRejectedValue(answered(401));
    render(<LoginScreen />);
    fillIn({ Username: "sam", Password: "wrong" });

    fireEvent.press(screen.getByText("Login"));

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith("Login Failed", "Invalid credentials. Please try again."),
    );
  });

  it("holds the sign-up details and opens onboarding, which creates the account at the end", () => {
    clearPendingSignUp();
    render(<LoginScreen />);
    fireEvent.press(screen.getByRole("button", { name: "Don't have an account? Register" }));
    fillIn({ Username: "sam", Email: "sam@example.com", Password: "secret", "Confirm Password": "secret" });

    fireEvent.press(screen.getByText("Register"));

    expect(mockSignUp).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith("/onboarding/goals");
    expect(getPendingSignUp()).toEqual({ username: "sam", email: "sam@example.com", password: "secret" });
  });

  it("says UREC Live can't be reached when Google sign-in gets no answer", async () => {
    Platform.OS = "web";
    mockSignInWithGoogle.mockRejectedValue(networkError());
    render(<LoginScreen />);

    fireEvent.press(screen.getByText("Continue with Google"));

    expect(await screen.findByText(SHORT)).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
  });

  it("keeps Google sign-in's own message when the server is slow to wake up", async () => {
    Platform.OS = "web";
    mockSignInWithGoogle.mockRejectedValue(
      new AxiosError("timeout of 210000ms exceeded", "ECONNABORTED", { headers: new AxiosHeaders() }),
    );
    render(<LoginScreen />);

    fireEvent.press(screen.getByText("Continue with Google"));

    expect(await screen.findByText("The server took too long to wake up. Please try Google sign-in again.")).toBeTruthy();
  });
});
