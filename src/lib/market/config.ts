import type { AssetClass, ProviderId } from "./types";

/** Values and their derivation are documented in docs/providers.md. */
export const PROVIDER_CONFIG: Record<
  ProviderId,
  { ttlSeconds: number; perDay: number; perMinute: number }
> = {
  twelvedata: { ttlSeconds: 1800, perDay: 800, perMinute: 8 },
  coingecko: { ttlSeconds: 120, perDay: 300, perMinute: 10 },
  frankfurter: { ttlSeconds: 3600, perDay: 200, perMinute: 10 },
  fred: { ttlSeconds: 21600, perDay: 200, perMinute: 10 },
};

export const PROVIDER_FOR_CLASS: Record<AssetClass, ProviderId> = {
  crypto: "coingecko",
  forex: "frankfurter",
  rate: "fred",
  index: "twelvedata",
  commodity: "twelvedata",
};

/** Share of the daily budget after which a provider is no longer called. */
export const DAILY_BUDGET_SHARE = 0.9;
