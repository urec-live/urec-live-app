import { isAxiosError } from 'axios';

import api, { hasStoredSession } from './authAPI';
import { guestAiAPI } from './guestAiAPI';
import type { ReportReason } from './messagingAPI';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatSource {
  id: number;
  title: string;
  url: string;
  fetchedAt: string;
}

export interface ChatResponse {
  reply: string;
  sources: ChatSource[];
  answerability: 'full' | 'partial' | 'none' | 'unknown';
  mode: 'generated' | 'excerpts' | 'no_match' | 'unavailable';
}

/** Which AI feature wrote a reported answer: the AI tab or Matt. */
export type AiReportSource = 'ASSISTANT' | 'MATT';

export interface AiContentReport {
  source: AiReportSource;
  reason: ReportReason;
  note?: string;
  /** What the member asked, for an AI tab answer. */
  prompt?: string;
  /** The reported answer, or Matt's recent turns. */
  content: string;
}

/** The backend's limits for POST /api/ai/reports. */
export const AI_REPORT_LIMITS = { note: 500, prompt: 2000, content: 4000 } as const;

/** Trims each field and cuts it to the server's limit (keeping the end of the content: the newest lines). */
function fitReport(report: AiContentReport): AiContentReport {
  const content = report.content.trim();
  const note = report.note?.trim();
  const prompt = report.prompt?.trim();
  return {
    source: report.source,
    reason: report.reason,
    ...(note ? { note: note.slice(0, AI_REPORT_LIMITS.note) } : {}),
    ...(prompt ? { prompt: prompt.slice(0, AI_REPORT_LIMITS.prompt) } : {}),
    content: content.length > AI_REPORT_LIMITS.content ? content.slice(-AI_REPORT_LIMITS.content) : content,
  };
}

/**
 * Reports an AI answer to staff (Google Play's AI-generated content policy). A signed-in member
 * reports with their sign-in; without one, the report goes as the AI preview guest.
 */
export async function reportAiContent(report: AiContentReport): Promise<void> {
  const body = fitReport(report);
  if (await hasStoredSession()) await api.post('/ai/reports', body);
  else await guestAiAPI.report(body);
}

/** A short message for a failed AI report, shown in the report modal. */
export function aiReportError(error: unknown): string {
  if (isAxiosError(error)) {
    if (!error.response) return "Can't reach the server. Check your connection and try again.";
    if (error.response.status === 429) return "You've sent a lot of reports. Try again later.";
    if (error.response.status === 401) return 'Please sign in again.';
  }
  return "Couldn't send your report. Please try again.";
}

export const chatAPI = {
  send: async (messages: ChatMessage[]): Promise<ChatResponse> => {
    const response = await api.post<ChatResponse>('/chat', { messages: messages.slice(-20) }, { timeout: 75000 });
    return response.data;
  },
};
