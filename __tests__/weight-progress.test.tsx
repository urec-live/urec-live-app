import { mockMeasurementRequests } from "@/__mocks__/measurementRequests";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import WeightProgressCard from "@/components/WeightProgressCard";
import { readMeasurements, saveMeasurements, saveWeighIn } from "@/services/bodyMeasurements";
import { clearCache, writeCached } from "@/services/resourceCache";

jest.mock("@/services/authAPI", () => ({ __esModule: true, default: { get: jest.fn(), put: jest.fn() } }));
jest.mock("expo-router", () => ({ useFocusEffect: jest.fn() }));

let requests: ReturnType<typeof mockMeasurementRequests>;
jest.mock("@react-native-async-storage/async-storage", () => jest.requireActual("@react-native-async-storage/async-storage/jest/async-storage-mock"));
const at = (date: string) => new Date(`${date}T12:00:00`);
beforeEach(async () => { await clearCache(); await AsyncStorage.clear(); jest.clearAllMocks(); requests = mockMeasurementRequests(); });

it("migrates an undated weight without inventing history, and corrects a same-day entry", async () => {
  await AsyncStorage.setItem("body-measurements:sam", JSON.stringify({ weightKg: 85, heightCm: 180 }));
  expect((await readMeasurements("sam")).weightHistory).toEqual([]);
  await saveMeasurements("sam", { weightKg: 84, heightCm: 180 }, at("2026-11-01"));
  await saveMeasurements("sam", { weightKg: 83.5, heightCm: 180 }, at("2026-11-01"));
  await saveMeasurements("sam", { weightKg: 82, heightCm: 180 }, at("2026-11-09"));
  expect((await readMeasurements("sam")).weightHistory).toEqual([{ date: "2026-11-01", weightKg: 83.5 }, { date: "2026-11-09", weightKg: 82 }]);
  expect((await readMeasurements("alex")).weightHistory).toEqual([]);
  await saveMeasurements("sam", { weightKg: null, heightCm: 180 });
  expect((await readMeasurements("sam")).weightHistory).toHaveLength(2);
});

it("serializes saves and preserves existing history if a write fails", async () => {
  await Promise.all([
    saveMeasurements("sam", { weightKg: 80, heightCm: 180 }, at("2026-11-01")),
    saveWeighIn("sam", 81, at("2026-11-02")),
  ]);
  expect((await readMeasurements("sam")).heightCm).toBe(180);
  requests.put.mockRejectedValueOnce(new Error("offline"));
  await expect(saveMeasurements("sam", { weightKg: 82, heightCm: null }, at("2026-11-03"))).rejects.toThrow("offline");
  expect((await readMeasurements("sam")).weightHistory).toHaveLength(2);
  await saveMeasurements("sam", { weightKg: 82, heightCm: null }, at("2026-11-03"));
  await clearCache();
  expect((await readMeasurements("sam")).weightHistory).toHaveLength(3);
});

it("shows an honest empty state, then the first dated weigh-in without a fabricated trend", async () => {
  await saveMeasurements("sam", { weightKg: null, heightCm: 180 });
  render(<WeightProgressCard username="sam" />);
  await screen.findByText("Start your weight timeline");
  const input = await screen.findByLabelText("Today’s weight (kg)");
  const save = () => fireEvent.press(screen.getByRole("button", { name: "Save weigh-in" }));

  fireEvent.changeText(input, "80");
  save();
  await screen.findByText("Today’s weigh-in saved.");
  expect(screen.getByText("Your first weigh-in is recorded.")).toBeTruthy();
  expect(screen.getByText("1 entry")).toBeTruthy();

  fireEvent.press(screen.getByLabelText("Show weight progress in pounds"));
  const imperialInput = screen.getByLabelText("Today’s weight (lb)");
  fireEvent.changeText(imperialInput, "180");
  requests.put.mockRejectedValueOnce(new Error("offline"));
  save();
  await screen.findByText("Couldn’t save today’s weigh-in. Try again.");
  expect(screen.getByLabelText("Today’s weight (lb)").props.value).toBe("180");
  save();
  await screen.findByText("Today’s weigh-in saved.");
  const record = await readMeasurements("sam");
  expect(record.heightCm).toBe(180);
  expect(record.weightKg).toBeCloseTo(81.6466);
  expect(record.weightHistory).toHaveLength(1);
});

it("shows loss and gain, switches units, filters periods and exposes dated values", async () => {
  await saveMeasurements("sam", { weightKg: 85, heightCm: null }, at("2025-01-01"));
  await saveMeasurements("sam", { weightKg: 80, heightCm: null });
  const view = render(<WeightProgressCard username="sam" />);
  await screen.findByText("One weigh-in in this period.");
  expect(screen.getByRole("button", { name: "Month", selected: true })).toBeTruthy();
  fireEvent.press(screen.getByText("All time"));
  expect(screen.getByText("Lost in this period")).toBeTruthy();
  expect(screen.getByText("5 kg")).toBeTruthy();
  fireEvent.press(screen.getByLabelText("Show weight progress in pounds"));
  expect(screen.getByText("11 lb")).toBeTruthy();
  expect(screen.getByRole("button", { name: "2025-01-01, 187.4 lb" })).toBeTruthy();
  fireEvent.press(screen.getByText("Month"));
  expect(screen.getByText("One weigh-in in this period.")).toBeTruthy();
  view.unmount();
  await saveMeasurements("sam", { weightKg: 90, heightCm: null });
  render(<WeightProgressCard username="sam" />);
  await screen.findByText("One weigh-in in this period.");
  fireEvent.press(screen.getByText("All time"));
  expect(screen.getByText("Gained in this period")).toBeTruthy();
  expect(screen.getByText("5 kg")).toBeTruthy();
});

it("handles a flat trend and a period with no entries", async () => {
  await saveMeasurements("sam", { weightKg: 80, heightCm: null }, at("2025-01-01"));
  await saveMeasurements("sam", { weightKg: 80, heightCm: null }, at("2025-01-02"));
  render(<WeightProgressCard username="sam" />);
  await screen.findByText("No weigh-ins in this period");
  fireEvent.press(screen.getByText("All time"));
  expect(screen.getByText("No change")).toBeTruthy();
});

it("opens safely with the previous measurement cache format", async () => {
  await AsyncStorage.setItem("body-measurements:sam", JSON.stringify({ weightKg: 85, heightCm: 180 }));
  writeCached("user:sam:body-measurements", { weightKg: 85, heightCm: 180 });
  render(<WeightProgressCard username="sam" />);
  expect(await screen.findByText("Start your weight timeline")).toBeTruthy();
});
