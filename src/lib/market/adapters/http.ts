import { ProviderError } from "../types";

const TIMEOUT_MS = 10_000;

/** Fetches a URL and returns the body text. Any failure becomes a ProviderError. */
export async function fetchText(fetchFn: typeof fetch, url: string, headers: Record<string, string> = {}): Promise<string> {
  let response: Response;
  try {
    response = await fetchFn(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
  } catch (cause) {
    throw new ProviderError(`request failed: ${cause instanceof Error ? cause.message : String(cause)}`);
  }
  if (!response.ok) throw new ProviderError(`HTTP ${response.status}`);
  return response.text();
}

export async function fetchJson(fetchFn: typeof fetch, url: string, headers: Record<string, string> = {}): Promise<unknown> {
  const text = await fetchText(fetchFn, url, headers);
  try {
    return JSON.parse(text);
  } catch {
    throw new ProviderError("response is not JSON");
  }
}

/**
 * Parses a provider value as a finite number. Missing, null, empty and
 * non-numeric values give null, so they are never mistaken for 0.
 */
export function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** YYYY-MM-DD in UTC, `days` before `now`. */
export const daysAgo = (now: Date, days: number) =>
  new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);

export const flatCandle = (time: string, value: number) => ({ time, open: value, high: value, low: value, close: value });

/** changePct relative to the previous value; 0 when there is no usable base. */
export const pctChange = (current: number, previous: number) =>
  previous === 0 ? 0 : ((current - previous) / Math.abs(previous)) * 100;
