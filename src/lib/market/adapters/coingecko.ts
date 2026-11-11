import { RANGE_DAYS, ProviderError, type Candle, type MarketDataProvider, type Quote } from "../types";
import { fetchJson, flatCandle, isRecord, toNumber } from "./http";

const BASE = "https://api.coingecko.com/api/v3";

export function createCoinGeckoProvider(
  fetchFn: typeof fetch = fetch,
  apiKey: string | undefined = process.env.COINGECKO_API_KEY,
): MarketDataProvider {
  const headers: Record<string, string> = apiKey ? { "x-cg-demo-api-key": apiKey } : {};

  return {
    id: "coingecko",

    async getQuotes(instruments) {
      if (instruments.length === 0) return [];
      const ids = instruments.map((i) => i.symbols.coingecko!).join(",");
      const url = `${BASE}/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true&include_last_updated_at=true`;
      const body = await fetchJson(fetchFn, url, headers);
      if (!isRecord(body) || "status" in body) throw new ProviderError("CoinGecko error response");

      const quotes: Quote[] = [];
      for (const instrument of instruments) {
        const entry = body[instrument.symbols.coingecko!];
        if (!isRecord(entry)) continue;
        const price = toNumber(entry.usd);
        const changePct = toNumber(entry.usd_24h_change);
        const seconds = toNumber(entry.last_updated_at);
        if (price === null || changePct === null || seconds === null) continue;
        const previous = price / (1 + changePct / 100);
        quotes.push({
          instrumentId: instrument.id,
          price,
          change: price - previous,
          changePct,
          asOf: new Date(seconds * 1000).toISOString(),
          delayed: false,
          stale: false,
        });
      }
      return quotes;
    },

    async getHistory(instrument, range) {
      const url = `${BASE}/coins/${instrument.symbols.coingecko}/market_chart?vs_currency=usd&days=${RANGE_DAYS[range]}&interval=daily`;
      const body = await fetchJson(fetchFn, url, headers);
      if (!isRecord(body) || !Array.isArray(body.prices)) throw new ProviderError("CoinGecko history unavailable");

      // One point per UTC day; the trailing "now" point replaces today's midnight point.
      const byDay = new Map<string, Candle>();
      for (const point of body.prices) {
        if (!Array.isArray(point)) continue;
        const ms = toNumber(point[0]);
        const price = toNumber(point[1]);
        if (ms === null || price === null) continue;
        const day = new Date(ms).toISOString().slice(0, 10);
        byDay.set(day, flatCandle(day, price));
      }
      return [...byDay.values()].sort((a, b) => a.time.localeCompare(b.time));
    },
  };
}
