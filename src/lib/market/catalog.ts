import "server-only";
import { createAdminClient } from "../supabase/admin";
import type { Instrument } from "./types";

const REFRESH_MS = 5 * 60_000;
let cache: { at: number; instruments: Instrument[] } | null = null;

/** The instrument catalog from the `instruments` table, in catalog order. Memoised for five minutes. */
export async function getInstruments(): Promise<Instrument[]> {
  if (cache && Date.now() - cache.at < REFRESH_MS) return cache.instruments;
  const { data, error } = await createAdminClient()
    .from("instruments")
    .select("id, name, asset_class, country, currency, exchange, symbols")
    .order("position");
  if (error) throw new Error(`catalog: ${error.message}`);
  const instruments: Instrument[] = data.map((row) => ({
    id: row.id,
    name: row.name,
    assetClass: row.asset_class,
    country: row.country,
    currency: row.currency,
    exchange: row.exchange,
    symbols: row.symbols,
  }));
  cache = { at: Date.now(), instruments };
  return instruments;
}

export async function getInstrument(id: string): Promise<Instrument | undefined> {
  return (await getInstruments()).find((i) => i.id === id);
}
