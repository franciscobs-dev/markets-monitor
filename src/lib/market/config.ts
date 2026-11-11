import type { AssetClass, ProviderId } from "./types";

/** Values and their derivation are documented in docs/providers.md. */
export const PROVIDER_CONFIG: Record<
  ProviderId,
  {
    ttlSeconds: number;
    perDay: number;
    perMinute: number;
    /** True when a quote request costs one unit per symbol rather than one per call. */
    chargedPerSymbol: boolean;
  }
> = {
  twelvedata: { ttlSeconds: 1800, perDay: 800, perMinute: 8, chargedPerSymbol: true },
  coingecko: { ttlSeconds: 120, perDay: 300, perMinute: 10, chargedPerSymbol: false },
  frankfurter: { ttlSeconds: 3600, perDay: 200, perMinute: 10, chargedPerSymbol: false },
  fred: { ttlSeconds: 21600, perDay: 200, perMinute: 10, chargedPerSymbol: true },
};

/** After a failed attempt, an instrument is not requested again for this long. */
export const FAILURE_COOLDOWN_SECONDS = 5 * 60;

/**
 * A quote fetched within this time after the close may still be a delayed
 * pre-close price, so it does not count as the closing value.
 */
export const POST_CLOSE_MARGIN_SECONDS = 20 * 60;

/** How long a historical series is kept before it is requested again. */
export const HISTORY_TTL_SECONDS = 24 * 60 * 60;

export const PROVIDER_FOR_CLASS: Record<AssetClass, ProviderId> = {
  crypto: "coingecko",
  forex: "frankfurter",
  rate: "fred",
  index: "twelvedata",
  commodity: "twelvedata",
};

/** Share of the daily budget after which a provider is no longer called. */
export const DAILY_BUDGET_SHARE = 0.9;
