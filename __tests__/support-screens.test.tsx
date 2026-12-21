import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import React from "react";
import { Alert, Linking } from "react-native";

import PrivacyPolicy from "@/app/privacy-policy";
import Support from "@/app/support";
import policy from "@/constants/privacyPolicy.json";
import { SUPPORT_EMAIL } from "@/constants/support";

const config = require("../privacy-site/config.json") as { contactEmail: string };

const mockRouter = { back: jest.fn(), canGoBack: jest.fn(() => true), replace: jest.fn(), push: jest.fn() };
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
jest.mock("@react-navigation/native", () => ({ useIsFocused: () => false }));
jest.mock("@expo/vector-icons", () => ({ MaterialCommunityIcons: () => null }));

let mockUser: { username: string } | null = null;
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: mockUser }) }));

beforeEach(() => {
  jest.clearAllMocks();
  mockRouter.canGoBack.mockReturnValue(true);
  mockUser = null;
});

describe("Help & support screen", () => {
  it("uses the dedicated support inbox", () => {
    expect(SUPPORT_EMAIL).toBe("Rubyrumbleter@proton.me");
  });

  it("shows the support inbox as selectable text with no placeholder note", () => {
    render(<Support />);

    const address = screen.getByText("Rubyrumbleter@proton.me");
    expect(address.props.selectable).toBe(true);
    expect(screen.queryByText(/support@example\.com/)).toBeNull();
    expect(screen.queryByText(/placeholder/i)).toBeNull();
    expect(screen.queryByText(/not monitored/i)).toBeNull();
  });

  it("still explains how to report a chat message", () => {
    render(<Support />);

    expect(screen.getByText("Report a chat message")).toBeTruthy();
    expect(screen.getByText(/Press and hold the message, then choose Report message/)).toBeTruthy();
  });

  it("goes back to sign-in when there is no screen to return to and nobody is signed in", () => {
    mockRouter.canGoBack.mockReturnValue(false);
    render(<Support />);

    fireEvent.press(screen.getByLabelText("Go back"));
    expect(mockRouter.replace).toHaveBeenCalledWith("/(auth)/login");
  });

  it("goes back to settings for a signed-in member with no screen to return to", () => {
    mockUser = { username: "jdoe" };
    mockRouter.canGoBack.mockReturnValue(false);
    render(<Support />);

    fireEvent.press(screen.getByLabelText("Go back"));
    expect(mockRouter.replace).toHaveBeenCalledWith("/profile/settings");
  });
});

describe("Privacy policy screen", () => {
  it("keeps the privacy contact from the website config, labelled for privacy questions", () => {
    expect(config.contactEmail).toBe("Rubyrumbleter@proton.me");
    expect(policy.supportEmail).toBe(config.contactEmail);

    render(<PrivacyPolicy />);

    expect(screen.getByText("Privacy questions")).toBeTruthy();
    expect(screen.getByLabelText("Email privacy questions")).toBeTruthy();
    // The general support inbox lives on Help & support, so this row must not call itself support
    expect(screen.queryByText("Email UREC Live support")).toBeNull();
  });

  it("opens an email to the privacy contact", async () => {
    const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true);
    render(<PrivacyPolicy />);

    fireEvent.press(screen.getByLabelText("Email privacy questions"));

    await waitFor(() => expect(openURL).toHaveBeenCalledWith("mailto:Rubyrumbleter@proton.me"));
  });

  it("shows the address in an alert when no email app opens", async () => {
    jest.spyOn(Linking, "openURL").mockRejectedValue(new Error("no mail app"));
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    render(<PrivacyPolicy />);

    fireEvent.press(screen.getByLabelText("Email privacy questions"));

    await waitFor(() => expect(alert).toHaveBeenCalledWith("Email privacy questions", "Rubyrumbleter@proton.me"));
  });

  it("renders the updated disclosures from the generated policy", () => {
    render(<PrivacyPolicy />);

    expect(screen.getByText(/^Last updated: December 21, 2026\./)).toBeTruthy();
    expect(screen.getByText("Guest mode")).toBeTruthy();
    expect(screen.getByText(/Firebase Cloud Messaging/)).toBeTruthy();
    expect(screen.queryByText(/stay on this device/)).toBeNull();
  });
});
