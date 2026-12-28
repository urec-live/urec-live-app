import { isAxiosError } from "axios";

// How the plan endpoints refuse a change. Kept apart from planAPI.ts so screens and tests can check
// errors without loading the HTTP client.

/** The backend refused an 11th split (409 with the code SPLIT_LIMIT). Any way of adding one can get it. */
export function isSplitLimit(error: unknown): boolean {
  return isAxiosError(error) && error.response?.status === 409
    && (error.response.data as { code?: unknown } | undefined)?.code === "SPLIT_LIMIT";
}

/** The plan is gone (deleted on another phone) or was never this member's */
export function isPlanGone(error: unknown): boolean {
  return isAxiosError(error) && error.response?.status === 404;
}
