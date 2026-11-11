import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "../supabase/admin";
import { utcDay, type CachedQuote, type QuoteStore } from "./store";
import type { Candle, Quote } from "./types";

/**
 * Store backed by the `quote_cache` and `provider_usage` tables. It lives in
 * Postgres because serverless instances share no memory. Uses the service
 * role: these tables have no RLS policies.
 */
export function createSupabaseStore(client: SupabaseClient = createAdminClient()): QuoteStore {
  const fail = (action: string, error: { message: string }): never => {
    throw new Error(`quote store: ${action} failed: ${error.message}`);
  };

  async function read(keys: string[]) {
    if (keys.length === 0) return [];
    const { data, error } = await client.from("quote_cache").select("instrument_id, quote, fetched_at").in("instrument_id", keys);
    if (error) fail("read", error);
    return data ?? [];
  }

  async function write(rows: { instrument_id: string; quote: unknown; fetched_at: string }[]) {
    if (rows.length === 0) return;
    const { error } = await client.from("quote_cache").upsert(rows);
    if (error) fail("write", error);
  }

  return {
    async getCached(ids) {
      const found = new Map<string, CachedQuote>();
      for (const row of await read(ids)) {
        found.set(row.instrument_id, { quote: row.quote as Quote, fetchedAt: new Date(row.fetched_at) });
      }
      return found;
    },

    async putCached(quotes, now) {
      await write(quotes.map((quote) => ({ instrument_id: quote.instrumentId, quote, fetched_at: now.toISOString() })));
    },

    async getHistory(key) {
      const [row] = await read([key]);
      return row ? { candles: row.quote as Candle[], fetchedAt: new Date(row.fetched_at) } : null;
    },

    async putHistory(key, candles, now) {
      await write([{ instrument_id: key, quote: candles, fetched_at: now.toISOString() }]);
    },

    // Failed attempts share the table, under their own key prefix.
    async getFailures(ids) {
      const found = new Map<string, Date>();
      for (const row of await read(ids.map((id) => `failed:${id}`))) {
        found.set(row.instrument_id.slice("failed:".length), new Date(row.fetched_at));
      }
      return found;
    },

    async putFailures(ids, now) {
      await write(ids.map((id) => ({ instrument_id: `failed:${id}`, quote: {}, fetched_at: now.toISOString() })));
    },

    async getUsage(provider, now) {
      const { data, error } = await client
        .from("provider_usage")
        .select("count, minute, minute_count")
        .eq("provider", provider)
        .eq("day", utcDay(now))
        .maybeSingle();
      if (error) fail("usage read", error);
      if (!data) return { day: 0, minute: 0 };
      const sameMinute = data.minute !== null && Math.floor(new Date(data.minute).getTime() / 60_000) === Math.floor(now.getTime() / 60_000);
      return { day: data.count, minute: sameMinute ? data.minute_count : 0 };
    },

    async addUsage(provider, n, now) {
      const { error } = await client.rpc("add_provider_usage", { p_provider: provider, p_n: n, p_now: now.toISOString() });
      if (error) fail("usage write", error);
    },
  };
}
