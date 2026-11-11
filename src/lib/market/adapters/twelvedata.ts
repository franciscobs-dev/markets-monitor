import { RANGE_DAYS, ProviderError, type Candle, type Instrument, type MarketDataProvider, type Quote, type Range } from "../types";
import { daysAgo, fetchJson, isRecord, toNumber } from "./http";

const BASE = "https://api.twelvedata.com";

export function createTwelveDataProvider(
  fetchFn: typeof fetch = fetch,
  apiKey: string | undefined = process.env.TWELVEDATA_API_KEY,
  now: () => Date = () => new Date(),
): MarketDataProvider {
  const headers: Record<string, string> = apiKey ? { Authorization: `apikey ${apiKey}` } : {};
  const symbolOf = (i: Instrument) => i.symbols.twelvedata!;

  return {
    id: "twelvedata",

    async getQuotes(instruments) {
      if (instruments.length === 0) return [];
      const symbols = instruments.map(symbolOf);
      const url = `${BASE}/quote?symbol=${symbols.map(encodeURIComponent).join(",")}`.replace(/%2F/g, "/");
      const body = await fetchJson(fetchFn, url, headers);
      if (!isRecord(body)) throw new ProviderError("unexpected response");

      // A single symbol comes back as a flat object; several come keyed by symbol.
      const bySymbol: Record<string, unknown> = typeof body.symbol === "string" ? { [body.symbol]: body } : body;
      if (body.status === "error" && typeof body.symbol !== "string" && !symbols.some((s) => isRecord(body[s]))) {
        throw new ProviderError(`Twelve Data error ${String(body.code)}`);
      }

      const quotes: Quote[] = [];
      for (const instrument of instruments) {
        const entry = bySymbol[symbolOf(instrument)];
        if (!isRecord(entry) || entry.status === "error") continue;
        const price = toNumber(entry.close);
        const change = toNumber(entry.change);
        const changePct = toNumber(entry.percent_change);
        const seconds = toNumber(entry.last_quote_at) ?? toNumber(entry.timestamp);
        if (price === null || change === null || changePct === null || seconds === null) continue;
        quotes.push({
          instrumentId: instrument.id,
          price,
          change,
          changePct,
          asOf: new Date(seconds * 1000).toISOString(),
          delayed: true,
          stale: false,
        });
      }
      return quotes;
    },

    async getHistory(instrument, range: Range) {
      const url =
        `${BASE}/time_series?symbol=${symbolOf(instrument)}&interval=1day&outputsize=5000` +
        `&start_date=${daysAgo(now(), RANGE_DAYS[range])}`;
      const body = await fetchJson(fetchFn, url, headers);
      if (!isRecord(body) || body.status === "error" || !Array.isArray(body.values)) {
        throw new ProviderError("Twelve Data history unavailable");
      }
      const candles: Candle[] = [];
      for (const row of body.values) {
        if (!isRecord(row) || typeof row.datetime !== "string") continue;
        const [open, high, low, close] = [row.open, row.high, row.low, row.close].map(toNumber);
        if (open === null || high === null || low === null || close === null) continue;
        candles.push({ time: row.datetime.slice(0, 10), open, high, low, close });
      }
      return candles.sort((a, b) => a.time.localeCompare(b.time));
    },
  };
}
