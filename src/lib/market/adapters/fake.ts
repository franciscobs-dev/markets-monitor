import { existsSync } from "node:fs";
import { ProviderError, type Candle, type MarketDataProvider, type ProviderId } from "../types";

/** A stable number in [0, 1) derived from a string. */
function unit(text: string): number {
  let hash = 2166136261;
  for (const char of text) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0) / 2 ** 32;
}

/**
 * Deterministic provider for end-to-end tests: every instrument always has
 * the same quote and history. It fails on demand while the file named by
 * MARKET_PROVIDER_FAIL_FILE exists. Never used in production (see router.ts).
 */
export function createFakeProvider(id: ProviderId): MarketDataProvider {
  const failIfAsked = () => {
    const file = process.env.MARKET_PROVIDER_FAIL_FILE;
    if (file && existsSync(file)) throw new ProviderError("fake provider told to fail");
  };

  return {
    id,
    async getQuotes(instruments) {
      failIfAsked();
      return instruments.map((instrument) => {
        const price = Math.round((10 + unit(instrument.id) * 990) * 100) / 100;
        const changePct = Math.round((unit(`${instrument.id}:change`) * 6 - 3) * 100) / 100;
        return {
          instrumentId: instrument.id,
          price,
          change: Math.round(price * changePct) / 100,
          changePct,
          asOf: "2026-01-14T15:00:00.000Z",
          delayed: true,
          stale: false,
        };
      });
    },
    async getHistory(instrument) {
      failIfAsked();
      const base = 10 + unit(instrument.id) * 990;
      return Array.from({ length: 30 }, (_, day): Candle => {
        const close = Math.round(base * (1 + Math.sin(day / 4) / 20) * 100) / 100;
        return { time: `2026-01-${String(day + 1).padStart(2, "0")}`, open: close, high: close, low: close, close };
      });
    },
  };
}
