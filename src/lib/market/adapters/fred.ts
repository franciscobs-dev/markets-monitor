import { RANGE_DAYS, ProviderError, type MarketDataProvider, type Quote } from "../types";
import { daysAgo, fetchText, flatCandle, pctChange, toNumber } from "./http";

const BASE = "https://fred.stlouisfed.org/graph/fredgraph.csv";
/** Days requested for quotes: spans weekends and holidays and still holds two observations. */
const QUOTE_WINDOW_DAYS = 21;

type Observation = { date: string; value: number };

/** Parses FRED's two-column CSV, skipping days without a value ("." or empty). */
function parseCsv(csv: string): Observation[] {
  const [header, ...rows] = csv.trim().split(/\r?\n/);
  if (!header?.startsWith("observation_date,")) throw new ProviderError("FRED response is not the expected CSV");
  const observations: Observation[] = [];
  for (const row of rows) {
    const [date, raw] = row.split(",");
    const value = toNumber(raw);
    if (/^\d{4}-\d{2}-\d{2}$/.test(date ?? "") && value !== null) observations.push({ date, value });
  }
  return observations.sort((a, b) => a.date.localeCompare(b.date));
}

export function createFredProvider(
  fetchFn: typeof fetch = fetch,
  now: () => Date = () => new Date(),
): MarketDataProvider {
  // Several ids in one request return a ZIP, so each series is requested on its own.
  const load = async (seriesId: string, days: number) =>
    parseCsv(await fetchText(fetchFn, `${BASE}?id=${seriesId}&cosd=${daysAgo(now(), days)}`));

  return {
    id: "fred",

    async getQuotes(instruments) {
      if (instruments.length === 0) return [];
      const results = await Promise.allSettled(instruments.map((i) => load(i.symbols.fred!, QUOTE_WINDOW_DAYS)));

      const quotes: Quote[] = [];
      results.forEach((result, index) => {
        if (result.status !== "fulfilled" || result.value.length === 0) return;
        const observations = result.value;
        const latest = observations[observations.length - 1];
        const previous = observations[observations.length - 2];
        quotes.push({
          instrumentId: instruments[index].id,
          price: latest.value,
          change: previous ? latest.value - previous.value : 0,
          changePct: previous ? pctChange(latest.value, previous.value) : 0,
          asOf: `${latest.date}T00:00:00.000Z`,
          delayed: true,
          stale: false,
          dateOnly: true,
        });
      });
      if (quotes.length === 0) throw new ProviderError("FRED returned no usable series");
      return quotes;
    },

    async getHistory(instrument, range) {
      const observations = await load(instrument.symbols.fred!, RANGE_DAYS[range]);
      return observations.map((o) => flatCandle(o.date, o.value));
    },
  };
}
