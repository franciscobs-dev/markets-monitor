import { PROVIDER_FOR_CLASS } from "./config";
import { createCoinGeckoProvider } from "./adapters/coingecko";
import { createFakeProvider } from "./adapters/fake";
import { createFrankfurterProvider } from "./adapters/frankfurter";
import { createFredProvider } from "./adapters/fred";
import { createTwelveDataProvider } from "./adapters/twelvedata";
import type { AssetClass, MarketDataProvider, ProviderId } from "./types";

const factories: Record<ProviderId, () => MarketDataProvider> = {
  coingecko: () => createCoinGeckoProvider(),
  frankfurter: () => createFrankfurterProvider(),
  fred: () => createFredProvider(),
  twelvedata: () => createTwelveDataProvider(),
};

const instances = new Map<ProviderId, MarketDataProvider>();

/** The provider that serves an asset class. Swapping a source means changing PROVIDER_FOR_CLASS. */
export function getProvider(assetClass: AssetClass): MarketDataProvider {
  const id = PROVIDER_FOR_CLASS[assetClass];
  // End-to-end tests replace every source with a deterministic one.
  const fake = process.env.MARKET_PROVIDER === "fake";
  if (fake && process.env.NODE_ENV === "production") {
    throw new Error("MARKET_PROVIDER=fake is not allowed in production");
  }
  let provider = instances.get(id);
  if (!provider) {
    provider = fake ? createFakeProvider(id) : factories[id]();
    instances.set(id, provider);
  }
  return provider;
}
