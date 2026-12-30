import { render, waitFor } from "@testing-library/react-native";
import { AxiosError, AxiosHeaders } from "axios";
import React from "react";
import { Alert } from "react-native";

import { GuestBackupWorker } from "@/components/profile/GuestBackup";

const routine = { id: "device-routine", plan: { name: "Device routine", days: [] } };
const mockBackup = { owner: "sam", routine, replacePlanId: undefined };
const mockBegin = jest.fn().mockResolvedValue(undefined);
const mockComplete = jest.fn().mockResolvedValue(undefined);
jest.mock("@/services/guestWorkouts", () => ({
  useGuestData: () => ({ backup: mockBackup }),
  guestBackupSnapshot: () => ({ backup: mockBackup, sessions: [] }),
  beginGuestBackup: (...args: unknown[]) => mockBegin(...args),
  completeGuestBackup: (...args: unknown[]) => mockComplete(...args),
  declineGuestBackup: jest.fn(),
}));
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { username: "sam" } }) }));
jest.mock("@/contexts/PlanContext", () => ({
  usePlan: () => ({ refreshActivePlan: jest.fn(), refreshTodayPlan: jest.fn() }),
}));
const config = { headers: new AxiosHeaders() };
const mockImport = jest.fn();
jest.mock("@/services/planAPI", () => ({ planAPI: { importGuestPlan: (...args: unknown[]) => mockImport(...args) } }));
jest.mock("@/services/sessionAPI", () => ({ sessionAPI: { postSession: jest.fn() } }));
jest.mock("@/services/resourceCache", () => ({ invalidateCached: jest.fn() }));
jest.mock("@/services/cachedResources", () => ({ cacheKeys: { userPrefix: (name: string) => `user:${name}:` } }));

it("backs up the workouts without the device routine when the account already has 10 splits", async () => {
  const prompt = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  mockImport.mockRejectedValue(new AxiosError("Conflict", "ERR_BAD_REQUEST", config, null,
    { status: 409, statusText: "", headers: {}, config, data: { code: "SPLIT_LIMIT", limit: 10 } }));
  render(<GuestBackupWorker />);

  await waitFor(() => expect(prompt).toHaveBeenCalledWith("Routine not imported", expect.stringMatching(/^You already have 10 workout splits/)));
  // Started again without the routine, which stays on the device for a later import
  expect(mockBegin).toHaveBeenCalledWith("sam", false, undefined, true);
  expect(mockComplete).not.toHaveBeenCalled();
  prompt.mockRestore();
});
