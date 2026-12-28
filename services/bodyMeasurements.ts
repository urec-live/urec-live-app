import AsyncStorage from "@react-native-async-storage/async-storage";
import { dateKey } from "@/utils/historyCalendar";
import api from "@/services/authAPI";
import { writeCached } from "@/services/resourceCache";

export const GENDERS = ["Woman", "Man", "Non-binary", "Prefer not to say"];

export interface BodyMeasurements {
  weightKg: number | null;
  heightCm: number | null;
  // On this device only: the backend's member_measurements has no columns for these two.
  // Left out of a save, they keep their saved values; null clears them.
  gender?: string | null;
  ageYears?: number | null;
}

export interface WeightEntry { date: string; weightKg: number; }
export interface MeasurementRecord extends BodyMeasurements { weightHistory: WeightEntry[]; }

export const measurementsCacheKey = (username: string) => `user:${username}:body-measurements:v3`;
// Weight, height and weigh-ins from before they were saved on the server, until they're imported
const storageKey = (username: string) => `body-measurements:${encodeURIComponent(username)}`;
// Gender and age (deleted with the account, see AuthContext.signOut)
const personalDetailsKey = (username: string) => `body-details:${encodeURIComponent(username)}`;

export function validateMeasurements(value: BodyMeasurements): string | null {
  if (value.weightKg != null && (!Number.isFinite(value.weightKg) || value.weightKg < 20 || value.weightKg > 500)) return "Enter a weight between 20 and 500 kg (44–1,102 lb), or leave it blank.";
  if (value.heightCm != null && (!Number.isFinite(value.heightCm) || value.heightCm < 50 || value.heightCm > 275)) return "Enter a height between 50 and 275 cm (20–108 in), or leave it blank.";
  if (value.ageYears != null && (!Number.isInteger(value.ageYears) || value.ageYears < 13 || value.ageYears > 120)) return "Enter your age in whole years (13 to 120), or leave it blank.";
  if (value.gender != null && !GENDERS.includes(value.gender)) return "Choose one of the gender options, or leave it blank.";
  return null;
}

function parseLegacyMeasurements(raw: string): MeasurementRecord {
  const parsed = JSON.parse(raw);
  const value = { weightKg: parsed.weightKg ?? null, heightCm: parsed.heightCm ?? null, gender: parsed.gender ?? null, ageYears: parsed.ageYears ?? null };
  if (validateMeasurements(value)) throw new Error("Saved measurements could not be read.");
  const history: unknown = parsed.weightHistory ?? [];
  if (!Array.isArray(history) || history.some(entry => !entry || typeof entry.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) || validateMeasurements({ weightKg: entry.weightKg, heightCm: null }) || entry.weightKg == null)) {
    throw new Error("Saved weight history could not be read.");
  }
  return { ...value, weightHistory: [...history].sort((a, b) => a.date.localeCompare(b.date)) };
}

type PersonalDetails = { gender: string | null; ageYears: number | null };

// A damaged copy reads as empty rather than hiding the weight and height that came from the server
async function readPersonalDetails(username: string): Promise<PersonalDetails> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(personalDetailsKey(username))) ?? "{}");
    const details = { gender: saved.gender ?? null, ageYears: saved.ageYears ?? null };
    return validateMeasurements({ weightKg: null, heightCm: null, ...details }) ? { gender: null, ageYears: null } : details;
  } catch {
    return { gender: null, ageYears: null };
  }
}

async function savePersonalDetails(username: string, update: Partial<PersonalDetails>): Promise<void> {
  const saved = await readPersonalDetails(username);
  await AsyncStorage.setItem(personalDetailsKey(username), JSON.stringify({
    gender: update.gender === undefined ? saved.gender : update.gender,
    ageYears: update.ageYears === undefined ? saved.ageYears : update.ageYears,
  }));
}

// What the server has, with this device's gender and age
async function withPersonalDetails(username: string, record: MeasurementRecord): Promise<MeasurementRecord> {
  return { ...record, ...(await readPersonalDetails(username)) };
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
  const { gender, ageYears, ...measurements } = parseLegacyMeasurements(raw);
  // Gender and age used to be in this same device copy, and the server doesn't take them, so they
  // move to their own key before the copy is removed. A newer answer in that key stays.
  const saved = await readPersonalDetails(username);
  if (gender != null || ageYears != null) {
    await savePersonalDetails(username, { gender: saved.gender ?? gender, ageYears: saved.ageYears ?? ageYears });
  }
  const { data } = await api.put<MeasurementRecord>(`${endpoint}/legacy`, measurements, { params: { username } });
  // If removal fails, the next import is safe: the server keeps previously synced values.
  await AsyncStorage.removeItem(key).catch(() => {});
  return data;
}

export function readMeasurements(username: string): Promise<MeasurementRecord> {
  return inOrder(username, async () => {
    const imported = await importLegacyMeasurements(username);
    if (imported) return withPersonalDetails(username, imported);
    const { data } = await api.get<MeasurementRecord>(endpoint, { params: { username } });
    return withPersonalDetails(username, data);
  });
}

export async function saveMeasurements(username: string, value: BodyMeasurements, now = new Date()): Promise<void> {
  const error = validateMeasurements(value);
  if (error) throw new RangeError(error);
  const { weightKg, heightCm, gender, ageYears } = value;
  await save(username, endpoint, { weightKg, heightCm, date: dateKey(now) }, { gender, ageYears });
}

export async function saveWeighIn(username: string, weightKg: number, now = new Date()): Promise<void> {
  const error = validateMeasurements({ weightKg, heightCm: null });
  if (error) throw new RangeError(error);
  await save(username, `${endpoint}/weigh-in`, { weightKg, date: dateKey(now) });
}

async function save(username: string, path: string, update: object, details: Partial<PersonalDetails> = {}): Promise<void> {
  await inOrder(username, async () => {
    await importLegacyMeasurements(username);
    // First, so they're kept even when the server can't be reached (onboarding doesn't retry)
    if (details.gender !== undefined || details.ageYears !== undefined) await savePersonalDetails(username, details);
    const { data } = await api.put<MeasurementRecord>(path, update, { params: { username } });
    writeCached(measurementsCacheKey(username), await withPersonalDetails(username, data));
  });
}
