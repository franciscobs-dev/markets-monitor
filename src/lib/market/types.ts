export type AssetClass = "index" | "forex" | "commodity" | "rate" | "crypto";
export type ProviderId = "coingecko" | "frankfurter" | "fred" | "twelvedata";
export type Range = "1M" | "6M" | "1Y" | "5Y";

export const ASSET_CLASSES: AssetClass[] = ["index", "forex", "commodity", "rate", "crypto"];
export const RANGES: Range[] = ["1M", "6M", "1Y", "5Y"];
export const RANGE_DAYS: Record<Range, number> = { "1M": 30, "6M": 182, "1Y": 365, "5Y": 1825 };

export type Instrument = {
  id: string;
  name: string;
  assetClass: AssetClass;
  /** ISO 3166-1 alpha-2, or null when the instrument has no single country. */
  country: string | null;
  currency: string;
  /** Key of EXCHANGES in status.ts, or null for markets that never close. */
  exchange: string | null;
  symbols: Partial<Record<ProviderId, string>>;
};

export type Quote = {
  instrumentId: string;
  price: number;
  change: number;
  changePct: number;
  /** Time of the data point at the source, ISO 8601. */
  asOf: string;
  delayed: boolean;
  /** True when served from an expired cache entry. */
  stale: boolean;
  /** Set when the source gives a date with no time; `asOf` is then that date at 00:00 UTC. */
  dateOnly?: boolean;
};

export type Candle = { time: string; open: number; high: number; low: number; close: number };

export interface MarketDataProvider {
  id: ProviderId;
  getQuotes(instruments: Instrument[]): Promise<Quote[]>;
  getHistory(instrument: Instrument, range: Range): Promise<Candle[]>;
}

export class ProviderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProviderError";
  }
}
