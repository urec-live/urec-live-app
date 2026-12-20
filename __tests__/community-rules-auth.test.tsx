import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, render, waitFor } from "@testing-library/react-native";
import React from "react";

import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { authAPI } from "@/services/authAPI";

jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@/services/guestWorkouts", () => ({
  beginGuestBackup: jest.fn().mockResolvedValue(undefined),
  discardGuestBackup: jest.fn().mockResolvedValue(undefined),
}));
jest.mock("@/services/workoutNudgeNotifications", () => ({ disableNudgeNotifications: jest.fn().mockResolvedValue(undefined) }));
jest.mock("@/services/authAPI", () => ({
  authAPI: { login: jest.fn(), register: jest.fn() },
  setAuthFailureHandler: jest.fn(),
}));

let auth: ReturnType<typeof useAuth>;
function Probe() {
  auth = useAuth();
  return null;
}

async function app() {
  render(<AuthProvider><Probe /></AuthProvider>);
  await waitFor(() => expect(auth.loading).toBe(false));
}

const savedUser = async () => JSON.parse((await AsyncStorage.getItem("user")) ?? "null");

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

describe("AuthContext and the community rules", () => {
  it("registers with the app's rules version and keeps it", async () => {
    jest.mocked(authAPI.register).mockResolvedValue({
      accessToken: "token", refreshToken: "refresh", username: "sam", email: "sam@example.test", communityRulesVersion: 1,
    });
    await app();

    await act(() => auth.signUp("sam", "sam@example.test", "test-password"));

    expect(authAPI.register).toHaveBeenCalledWith("sam", "sam@example.test", "test-password", 1);
    expect(auth.user?.communityRulesVersion).toBe(1);
    expect((await savedUser()).communityRulesVersion).toBe(1);
  });

  it("keeps what sign-in says, including an account that never agreed", async () => {
    jest.mocked(authAPI.login).mockResolvedValue({
      accessToken: "token", refreshToken: "refresh", username: "old", email: "old@example.test", communityRulesVersion: null,
    });
    await app();

    await act(() => auth.signIn("old", "test-password"));

    expect(auth.user?.communityRulesVersion).toBeNull();
    expect((await savedUser()).communityRulesVersion).toBeNull();
  });

  it("treats a backend that doesn't send the version as not agreed", async () => {
    jest.mocked(authAPI.login).mockResolvedValue({ accessToken: "token", refreshToken: "refresh", username: "old", email: "old@example.test" });
    await app();

    await act(() => auth.signIn("old", "test-password"));

    expect(auth.user?.communityRulesVersion).toBeNull();
  });

  it("saves an agreement made in chat, and it survives a restart", async () => {
    await AsyncStorage.multiSet([
      ["user", JSON.stringify({ username: "sam", email: "sam@example.com" })],
      ["accessToken", "token"],
      ["refreshToken", "refresh"],
    ]);
    await app();
    expect(auth.user?.communityRulesVersion).toBeUndefined();
    const setter = auth.setCommunityRulesVersion;

    await act(() => auth.setCommunityRulesVersion(1));

    expect(auth.user?.communityRulesVersion).toBe(1);
    expect(await savedUser()).toMatchObject({ username: "sam", communityRulesVersion: 1 });
    // Stable, so chat screens can depend on it
    expect(auth.setCommunityRulesVersion).toBe(setter);

    await act(() => auth.setCommunityRulesVersion(null));
    expect((await savedUser()).communityRulesVersion).toBeNull();
  });

  it("does nothing when signed out", async () => {
    await app();

    await act(() => auth.setCommunityRulesVersion(1));

    expect(auth.user).toBeNull();
    expect(await AsyncStorage.getItem("user")).toBeNull();
  });
});
