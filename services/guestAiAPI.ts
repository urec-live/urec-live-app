import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import * as SecureStore from "expo-secure-store";

import { API_BASE_URL } from "./networkConfig";
import type { AiContentReport, ChatMessage, ChatResponse } from "./chatAPI";

export type GuestAiUsage = { chatRemaining: number; mattSecondsRemaining: number };
const storageKey = "urec.guest.ai";
const guestApi = axios.create({ baseURL: API_BASE_URL, timeout: 75_000 });
let opening: Promise<string> | undefined;

async function credential() {
  opening ??= (async () => {
    // Keychain items can outlive the app installation on iOS.
    const installed = await AsyncStorage.getItem(storageKey);
    const saved = installed ? await SecureStore.getItemAsync(storageKey) : null;
    if (saved) return saved;
    const { data } = await guestApi.post<{ token: string }>("/guest/ai/session");
    await SecureStore.setItemAsync(storageKey, data.token, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
    await AsyncStorage.setItem(storageKey, "1");
    return data.token;
  })().finally(() => { opening = undefined; });
  return opening;
}

async function guestHeaders() {
  return { "X-Guest-Token": await credential() };
}

export const guestAiAPI = {
  async usage() {
    const { data } = await guestApi.get<GuestAiUsage>("/guest/ai/usage", { headers: await guestHeaders() });
    return data;
  },
  async chat(messages: ChatMessage[], requestId: string) {
    const { data } = await guestApi.post<{ answer: ChatResponse; usage: GuestAiUsage }>(
      "/guest/ai/chat", { messages: messages.slice(-20) },
      { headers: { ...await guestHeaders(), "Idempotency-Key": requestId } },
    );
    return data;
  },
  /** A guest's report of an AI preview answer (chatAPI.reportAiContent). */
  async report(report: AiContentReport) {
    await guestApi.post("/ai/reports", report, { headers: await guestHeaders(), timeout: 10_000 });
  },
  async matt() {
    const { data } = await guestApi.post<{ token: string; durationSeconds: number; usage: GuestAiUsage }>(
      "/guest/ai/matt", undefined, { headers: await guestHeaders() },
    );
    return data;
  },
};

export function guestAiError(error: unknown) {
  if (!axios.isAxiosError(error)) return "unavailable";
  if (!error.response) return "offline";
  if (error.response.data?.code === "AI_PREVIEW_EXHAUSTED") return "exhausted";
  if (error.response.status === 429) return "rate";
  return "unavailable";
}
