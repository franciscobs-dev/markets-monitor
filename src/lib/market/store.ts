import type { Candle, ProviderId, Quote } from "./types";

export type CachedQuote = { quote: Quote; fetchedAt: Date };
export type CachedHistory = { candles: Candle[]; fetchedAt: Date };

/** Persistence for cached market data and for the request count of each provider. */
export interface QuoteStore {
  getCached(ids: string[]): Promise<Map<string, CachedQuote>>;
  putCached(quotes: Quote[], now: Date): Promise<void>;
  getHistory(key: string): Promise<CachedHistory | null>;
  putHistory(key: string, candles: Candle[], now: Date): Promise<void>;
  /** Time of the last failed attempt to fetch each instrument, where there was one. */
  getFailures(ids: string[]): Promise<Map<string, Date>>;
  putFailures(ids: string[], now: Date): Promise<void>;
  /** Units used in the UTC day and in the UTC minute of `now`. */
  getUsage(provider: ProviderId, now: Date): Promise<{ day: number; minute: number }>;
  addUsage(provider: ProviderId, n: number, now: Date): Promise<void>;
}

export const utcDay = (d: Date) => d.toISOString().slice(0, 10);
export const utcMinute = (d: Date) => d.toISOString().slice(0, 16);

/** In-memory store, used by tests. */
export function createMemoryStore(): QuoteStore {
  const quotes = new Map<string, CachedQuote>();
  const histories = new Map<string, CachedHistory>();
  const usage = new Map<string, { count: number; minute: string; minuteCount: number }>();
  const failures = new Map<string, Date>();

  return {
    async getCached(ids) {
      const found = new Map<string, CachedQuote>();
      for (const id of ids) {
        const entry = quotes.get(id);
        if (entry) found.set(id, entry);
      }
      return found;
    },
    async putCached(list, now) {
      for (const quote of list) quotes.set(quote.instrumentId, { quote, fetchedAt: now });
    },
    async getHistory(key) {
      return histories.get(key) ?? null;
    },
    async putHistory(key, candles, now) {
      histories.set(key, { candles, fetchedAt: now });
    },
    async getFailures(ids) {
      const found = new Map<string, Date>();
      for (const id of ids) {
        const at = failures.get(id);
        if (at) found.set(id, at);
      }
      return found;
    },
    async putFailures(ids, now) {
      for (const id of ids) failures.set(id, now);
    },
    async getUsage(provider, now) {
      const row = usage.get(`${provider}:${utcDay(now)}`);
      if (!row) return { day: 0, minute: 0 };
      return { day: row.count, minute: row.minute === utcMinute(now) ? row.minuteCount : 0 };
    },
    async addUsage(provider, n, now) {
      const key = `${provider}:${utcDay(now)}`;
      const row = usage.get(key) ?? { count: 0, minute: "", minuteCount: 0 };
      const minute = utcMinute(now);
      usage.set(key, {
        count: row.count + n,
        minute,
        minuteCount: (row.minute === minute ? row.minuteCount : 0) + n,
      });
    },
  };
}
