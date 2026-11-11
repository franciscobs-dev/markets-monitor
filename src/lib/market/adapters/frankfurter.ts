import { RANGE_DAYS, ProviderError, type Candle, type Instrument, type MarketDataProvider, type Quote } from "../types";
import { daysAgo, fetchJson, flatCandle, isRecord, pctChange, toNumber } from "./http";

const BASE = "https://api.frankfurter.dev/v1";
/** Days requested for quotes: enough to span holidays and still hold two observations. */
const QUOTE_WINDOW_DAYS = 10;

type DailyRates = { date: string; eur: Record<string, number> };

const pairOf = (i: Instrument) => {
  const [base, quote] = i.symbols.frankfurter!.split("/");
  return { base, quote };
};

/** Rate of base/quote from rates expressed per 1 EUR. */
function cross(eur: Record<string, number>, base: string, quote: string): number | null {
  const b = base === "EUR" ? 1 : eur[base];
  const q = quote === "EUR" ? 1 : eur[quote];
  return b && q ? q / b : null;
}

export function createFrankfurterProvider(
  fetchFn: typeof fetch = fetch,
  now: () => Date = () => new Date(),
): MarketDataProvider {
  async function loadSeries(currencies: string[], days: number): Promise<DailyRates[]> {
    const symbols = [...new Set(currencies)].filter((c) => c !== "EUR").sort().join(",");
    const url = `${BASE}/${daysAgo(now(), days)}..?base=EUR&symbols=${symbols}`;
    const body = await fetchJson(fetchFn, url);
    if (!isRecord(body) || !isRecord(body.rates)) throw new ProviderError("Frankfurter error response");

    const series: DailyRates[] = [];
    for (const [date, values] of Object.entries(body.rates)) {
      if (!isRecord(values)) continue;
      const eur: Record<string, number> = {};
      for (const [currency, value] of Object.entries(values)) {
        const n = toNumber(value);
        if (n !== null && n > 0) eur[currency] = n;
      }
      series.push({ date, eur });
    }
    if (series.length === 0) throw new ProviderError("Frankfurter returned no observations");
    return series.sort((a, b) => a.date.localeCompare(b.date));
  }

  return {
    id: "frankfurter",

    async getQuotes(instruments) {
      if (instruments.length === 0) return [];
      const pairs = instruments.map(pairOf);
      const series = await loadSeries(pairs.flatMap((p) => [p.base, p.quote]), QUOTE_WINDOW_DAYS);
      const latest = series[series.length - 1];
      const previous = series[series.length - 2];

      const quotes: Quote[] = [];
      instruments.forEach((instrument, index) => {
        const { base, quote } = pairs[index];
        const price = cross(latest.eur, base, quote);
        if (price === null) return;
        const before = previous ? cross(previous.eur, base, quote) : null;
        quotes.push({
          instrumentId: instrument.id,
          price,
          change: before === null ? 0 : price - before,
          changePct: before === null ? 0 : pctChange(price, before),
          asOf: `${latest.date}T00:00:00.000Z`,
          delayed: true,
          stale: false,
          dateOnly: true,
        });
      });
      return quotes;
    },

    async getHistory(instrument, range) {
      const { base, quote } = pairOf(instrument);
      const series = await loadSeries([base, quote], RANGE_DAYS[range]);
      const candles: Candle[] = [];
      for (const day of series) {
        const value = cross(day.eur, base, quote);
        if (value !== null) candles.push(flatCandle(day.date, value));
      }
      return candles;
    },
  };
}
