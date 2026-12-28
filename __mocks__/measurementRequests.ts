import api from "@/services/authAPI";
import type { MeasurementRecord } from "@/services/bodyMeasurements";

const measurementRequest = jest.mocked(api);

export function mockMeasurementRequests() {
  const records = new Map<string, MeasurementRecord>();
  measurementRequest.get.mockImplementation(async (_path, config) => ({
    data: records.get(config?.params.username) ?? { weightKg: null, heightCm: null, weightHistory: [] },
  }));
  measurementRequest.put.mockImplementation(async (path, body, config) => {
    const payload = body as MeasurementRecord & { date: string };
    const [, , operation] = path.split("/");
    const key = config?.params.username;
    const existing = records.get(key);
    const record = existing ?? { weightKg: null, heightCm: null, weightHistory: [] };
    const history = new Map(record.weightHistory.map((entry) => [entry.date, entry]));
    if (operation === "legacy") {
      if (!existing) {
        record.weightKg = payload.weightKg;
        record.heightCm = payload.heightCm;
      }
      for (const entry of payload.weightHistory) {
        if (!history.has(entry.date)) history.set(entry.date, entry);
      }
    } else {
      record.weightKg = payload.weightKg;
      if (operation !== "weigh-in") record.heightCm = payload.heightCm;
      if (payload.weightKg !== null) {
        history.set(payload.date, { date: payload.date, weightKg: payload.weightKg });
      }
    }
    record.weightHistory = [...history.values()].sort((a, b) => a.date.localeCompare(b.date));
    records.set(key, record);
    return { data: { ...record } };
  });
  return measurementRequest;
}
