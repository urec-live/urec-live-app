import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AxiosError, AxiosHeaders } from "axios";
import React from "react";
import { Alert } from "react-native";

import LoginScreen from "@/app/(auth)/login";
import CommunityRules from "@/app/community-rules";
import rulesJson from "@/constants/communityRules.json";
import { COMMUNITY_RULES_VERSION, hasAcceptedRules } from "@/constants/communityRulesVersion";
import api, { authAPI } from "@/services/authAPI";
import { messagingAPI } from "@/services/messagingAPI";
import { isRulesRequiredError, toPhotoUploadError } from "@/utils/chatErrors";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
jest.mock("@react-navigation/native", () => ({ useIsFocused: () => true }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const mockSignUp = jest.fn();
let mockUser: { username: string } | null = null;
jest.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ user: mockUser, signIn: jest.fn(), signUp: mockSignUp, signInWithGoogle: jest.fn() }),
}));
jest.mock("@/components/GoogleSignInButton", () => ({ GoogleSignInButton: () => null }));

const AGREE = "I agree to the Community rules and Privacy policy";

function openRegistration() {
  render(<LoginScreen />);
  fireEvent.press(screen.getByRole("button", { name: "Don't have an account? Register" }));
  for (const [label, value] of Object.entries({
    Username: "sam",
    Email: "sam@example.com",
    Password: "secret",
    "Confirm Password": "secret",
  })) {
    fireEvent.changeText(screen.getByLabelText(label), value);
  }
}

const registerButton = () => screen.getByRole("button", { name: "Register" });

function refused(status: number, data: unknown): AxiosError {
  const error = new AxiosError(`Request failed with status code ${status}`);
  error.response = { status, data, statusText: "", headers: {}, config: { headers: new AxiosHeaders() } };
  return error;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = null;
  mockSignUp.mockResolvedValue(undefined);
});

describe("Sign-up agreement", () => {
  it("won't register until the box is ticked", () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    openRegistration();

    expect(screen.getByRole("checkbox", { name: AGREE }).props.accessibilityState).toMatchObject({ checked: false });
    expect(registerButton().props.accessibilityState).toMatchObject({ disabled: true });
    fireEvent.press(registerButton());
    expect(mockSignUp).not.toHaveBeenCalled();

    fireEvent.press(screen.getByRole("checkbox", { name: AGREE }));
    expect(screen.getByRole("checkbox", { name: AGREE }).props.accessibilityState).toMatchObject({ checked: true });
    expect(registerButton().props.accessibilityState).toMatchObject({ disabled: false });
    fireEvent.press(registerButton());
    expect(mockSignUp).toHaveBeenCalledWith("sam", "sam@example.com", "secret");
    alert.mockRestore();
  });

  it("unticks the box when the member switches to sign-in and back", () => {
    openRegistration();
    fireEvent.press(screen.getByRole("checkbox", { name: AGREE }));

    fireEvent.press(screen.getByRole("button", { name: "Already have an account? Login" }));
    expect(screen.queryByRole("checkbox", { name: AGREE })).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "Don't have an account? Register" }));

    expect(screen.getByRole("checkbox", { name: AGREE }).props.accessibilityState).toMatchObject({ checked: false });
  });

  it("links to the rules and the privacy policy", () => {
    openRegistration();

    fireEvent.press(screen.getAllByRole("link", { name: "Community rules" })[0]);
    expect(mockRouter.push).toHaveBeenLastCalledWith("/community-rules");
    fireEvent.press(screen.getAllByRole("link", { name: "Privacy policy" })[0]);
    expect(mockRouter.push).toHaveBeenLastCalledWith("/privacy-policy");
  });

  it("has the rules in the sign-in footer", () => {
    render(<LoginScreen />);
    expect(screen.queryByRole("checkbox", { name: AGREE })).toBeNull();

    fireEvent.press(screen.getByRole("link", { name: "Community rules" }));

    expect(mockRouter.push).toHaveBeenCalledWith("/community-rules");
  });
});

describe("Community rules screen", () => {
  it("shows the generated rules, headings included", () => {
    render(<CommunityRules />);

    expect(screen.getByRole("header", { name: "What isn’t allowed" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "Report and block" })).toBeTruthy();
    expect(screen.getByRole("header", { name: "AI answers" })).toBeTruthy();
    expect(screen.getByText(/Harassment, bullying or threats/)).toBeTruthy();
    expect(screen.getByText(/988/)).toBeTruthy();
    expect(screen.getByText(`Version ${COMMUNITY_RULES_VERSION}, last updated ${rulesJson.updated}.`)).toBeTruthy();
  });

  it("goes back to sign-in when there is nowhere to go back to", () => {
    mockRouter.canGoBack.mockReturnValueOnce(false);
    render(<CommunityRules />);

    fireEvent.press(screen.getByRole("button", { name: "Go back" }));

    expect(mockRouter.replace).toHaveBeenCalledWith("/(auth)/login");
  });
});

describe("Rules version", () => {
  it("counts only the current version or later as agreed", () => {
    expect(COMMUNITY_RULES_VERSION).toBe(1);
    expect(hasAcceptedRules(undefined)).toBe(false);
    expect(hasAcceptedRules(null)).toBe(false);
    expect(hasAcceptedRules(0)).toBe(false);
    expect(hasAcceptedRules(1)).toBe(true);
    expect(hasAcceptedRules(2)).toBe(true);
  });

  it("keeps the generated rules and their version together", () => {
    expect(rulesJson.version).toBe(COMMUNITY_RULES_VERSION);
    expect(rulesJson.blocks.filter((b) => b.kind === "li").length).toBeGreaterThanOrEqual(5);
  });
});

describe("Rules requests", () => {
  it("sends the agreed version with the registration", async () => {
    const post = jest.spyOn(api, "post").mockResolvedValue({ data: { username: "sam" } });

    await authAPI.register("sam", "sam@example.com", "secret", 1);

    expect(post).toHaveBeenCalledWith("/auth/register", {
      username: "sam",
      email: "sam@example.com",
      password: "secret",
      acceptedCommunityRulesVersion: 1,
    });
    post.mockRestore();
  });

  it("reads and accepts the rules on the member's own endpoint", async () => {
    const status = { acceptedVersion: 1, currentVersion: 1, accepted: true };
    const get = jest.spyOn(api, "get").mockResolvedValue({ data: status });
    const post = jest.spyOn(api, "post").mockResolvedValue({ data: status });

    expect(await messagingAPI.getCommunityRules()).toEqual(status);
    expect(get).toHaveBeenCalledWith("/users/me/community-rules");
    expect(await messagingAPI.acceptCommunityRules()).toEqual(status);
    expect(post).toHaveBeenCalledWith("/users/me/community-rules", { version: COMMUNITY_RULES_VERSION });
    get.mockRestore();
    post.mockRestore();
  });
});

describe("Rules refusals", () => {
  it("tells a rules refusal apart from other 403s", () => {
    const rules = refused(403, { code: "COMMUNITY_RULES_REQUIRED", error: "Agree first" });
    expect(isRulesRequiredError(rules)).toBe(true);
    expect(isRulesRequiredError(refused(403, {}))).toBe(false);
    expect(isRulesRequiredError(refused(400, { code: "COMMUNITY_RULES_REQUIRED" }))).toBe(false);
    expect(isRulesRequiredError(new Error("no"))).toBe(false);

    expect(toPhotoUploadError(rules)).toBe("Agree to the rules first");
    expect(toPhotoUploadError(refused(413, {}))).toBe("Photo too large");
  });
});

describe("Rules on a failed registration", () => {
  it("shows the server's reason when it wants the rules", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    mockSignUp.mockRejectedValue(refused(400, { error: "Agree to the community rules to create an account." }));
    openRegistration();
    fireEvent.press(screen.getByRole("checkbox", { name: AGREE }));

    fireEvent.press(registerButton());

    await waitFor(() =>
      expect(alert).toHaveBeenCalledWith("Registration Failed", "Agree to the community rules to create an account."),
    );
    alert.mockRestore();
  });
});
