import { PROVIDER_FOR_CLASS } from "./config";
import { createCoinGeckoProvider } from "./adapters/coingecko";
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
  let provider = instances.get(id);
  if (!provider) {
    provider = factories[id]();
    instances.set(id, provider);
  }
  return provider;
}
