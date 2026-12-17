import AsyncStorage from "@react-native-async-storage/async-storage";
import { dateKey } from "@/utils/historyCalendar";
import api from "@/services/authAPI";
import { writeCached } from "@/services/resourceCache";

export interface BodyMeasurements {
  weightKg: number | null;
  heightCm: number | null;
}

export interface WeightEntry { date: string; weightKg: number; }
export interface MeasurementRecord extends BodyMeasurements { weightHistory: WeightEntry[]; }

export const measurementsCacheKey = (username: string) => `user:${username}:body-measurements:v3`;
const storageKey = (username: string) => `body-measurements:${encodeURIComponent(username)}`;

export function validateMeasurements(value: BodyMeasurements): string | null {
  if (value.weightKg != null && (!Number.isFinite(value.weightKg) || value.weightKg < 20 || value.weightKg > 500)) return "Enter a weight between 20 and 500 kg (44–1,102 lb), or leave it blank.";
  if (value.heightCm != null && (!Number.isFinite(value.heightCm) || value.heightCm < 50 || value.heightCm > 275)) return "Enter a height between 50 and 275 cm (20–108 in), or leave it blank.";
  return null;
}

function parseLegacyMeasurements(raw: string): MeasurementRecord {
  const parsed = JSON.parse(raw);
  const value = { weightKg: parsed.weightKg ?? null, heightCm: parsed.heightCm ?? null };
  if (validateMeasurements(value)) throw new Error("Saved measurements could not be read.");
  const history: unknown = parsed.weightHistory ?? [];
  if (!Array.isArray(history) || history.some(entry => !entry || typeof entry.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) || validateMeasurements({ weightKg: entry.weightKg, heightCm: null }) || entry.weightKg == null)) {
    throw new Error("Saved weight history could not be read.");
  }
  return { ...value, weightHistory: [...history].sort((a, b) => a.date.localeCompare(b.date)) };
}

const endpoint = "/member-measurements";

// Keep imports, reads, and writes in order across screens using the same account.
const pending = new Map<string, Promise<unknown>>();
async function inOrder<T>(username: string, operation: () => Promise<T>): Promise<T> {
  const task = (pending.get(username) ?? Promise.resolve()).catch(() => {}).then(operation);
  pending.set(username, task);
  try {
    return await task;
  } finally {
    if (pending.get(username) === task) pending.delete(username);
  }
}

async function importLegacyMeasurements(username: string): Promise<MeasurementRecord | undefined> {
  const key = storageKey(username);
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return;
  const { data } = await api.put<MeasurementRecord>(`${endpoint}/legacy`, parseLegacyMeasurements(raw), { params: { username } });
  // If removal fails, the next import is safe: the server keeps previously synced values.
  await AsyncStorage.removeItem(key).catch(() => {});
  return data;
}

export function readMeasurements(username: string): Promise<MeasurementRecord> {
  return inOrder(username, async () => {
    const imported = await importLegacyMeasurements(username);
    if (imported) return imported;
    const { data } = await api.get<MeasurementRecord>(endpoint, { params: { username } });
    return data;
  });
}

export async function saveMeasurements(username: string, value: BodyMeasurements, now = new Date()): Promise<void> {
  const error = validateMeasurements(value);
  if (error) throw new RangeError(error);
  await save(username, endpoint, { ...value, date: dateKey(now) });
}

export async function saveWeighIn(username: string, weightKg: number, now = new Date()): Promise<void> {
  const error = validateMeasurements({ weightKg, heightCm: null });
  if (error) throw new RangeError(error);
  await save(username, `${endpoint}/weigh-in`, { weightKg, date: dateKey(now) });
}

async function save(username: string, path: string, update: object): Promise<void> {
  await inOrder(username, async () => {
    await importLegacyMeasurements(username);
    const { data } = await api.put<MeasurementRecord>(path, update, { params: { username } });
    writeCached(measurementsCacheKey(username), data);
  });
}
