// @vitest-environment node
import { ProviderError } from "../types";
import { createTwelveDataProvider } from "./twelvedata";
import { failingFetch, fakeFetch, fixture, instrument } from "./test-helpers";

const batch = fixture("twelvedata/quote-batch.json");

test("maps a successful response to Quote[] with exact fixture values", async () => {
  const { fn } = fakeFetch(() => ({ body: batch }));
  const quotes = await createTwelveDataProvider(fn).getQuotes([instrument("msci-de"), instrument("gold")]);
  expect(quotes).toEqual([
    {
      instrumentId: "msci-de",
      price: 42.95,
      change: -0.040000916,
      changePct: -0.09304702,
      asOf: new Date(1794344340 * 1000).toISOString(),
      delayed: true,
      stale: false,
    },
    {
      instrumentId: "gold",
      price: 4035.93034,
      change: 5.50623,
      changePct: 0.13661664,
      asOf: new Date(1794355080 * 1000).toISOString(),
      delayed: true,
      stale: false,
    },
  ]);
});

test("builds a single batched request for several instruments", async () => {
  const { fn, calls } = fakeFetch(() => ({ body: batch }));
  await createTwelveDataProvider(fn).getQuotes([instrument("msci-de"), instrument("msci-gb"), instrument("gold")]);
  expect(calls).toHaveLength(1);
  expect(new URL(calls[0].url).searchParams.get("symbol")).toBe("EWG,EWU,XAU/USD");
});

test("sends the API key in the Authorization header, not in the URL", async () => {
  const { fn, calls } = fakeFetch(() => ({ body: batch }));
  await createTwelveDataProvider(fn, "secret-key").getQuotes([instrument("msci-de")]);
  expect(calls[0].headers.authorization).toBe("apikey secret-key");
  expect(calls[0].url).not.toContain("secret-key");
});

test("maps the flat response returned for a single symbol", async () => {
  const { fn } = fakeFetch(() => ({ body: fixture("twelvedata/quote-single.json") }));
  const quotes = await createTwelveDataProvider(fn).getQuotes([instrument("sp500")]);
  expect(quotes).toHaveLength(1);
  expect(quotes[0]).toMatchObject({ instrumentId: "sp500", price: 749.91998, changePct: -0.36801599 });
});

test("throws ProviderError on non-2xx", async () => {
  const { fn } = fakeFetch(() => ({ status: 429, body: fixture("twelvedata/rate-limit.json") }));
  await expect(createTwelveDataProvider(fn).getQuotes([instrument("sp500")])).rejects.toBeInstanceOf(ProviderError);
});

test("throws ProviderError on HTTP 200 with an error body", async () => {
  const { fn } = fakeFetch(() => ({ body: fixture("twelvedata/rate-limit.json") }));
  await expect(createTwelveDataProvider(fn).getQuotes([instrument("sp500")])).rejects.toBeInstanceOf(ProviderError);
});

test("throws ProviderError on a network failure", async () => {
  await expect(createTwelveDataProvider(failingFetch).getQuotes([instrument("sp500")])).rejects.toBeInstanceOf(ProviderError);
});

test("throws ProviderError on a body that is not JSON", async () => {
  const { fn } = fakeFetch(() => ({ body: "<html>maintenance</html>" }));
  await expect(createTwelveDataProvider(fn).getQuotes([instrument("sp500")])).rejects.toBeInstanceOf(ProviderError);
});

test("omits instruments whose entry in the batch is an error", async () => {
  const { fn } = fakeFetch(() => ({ body: batch }));
  const withUnavailable = { ...instrument("sp500"), id: "spx", symbols: { twelvedata: "SPX" } };
  const quotes = await createTwelveDataProvider(fn).getQuotes([instrument("msci-de"), withUnavailable]);
  expect(quotes.map((q) => q.instrumentId)).toEqual(["msci-de"]);
});

test("never returns price 0 for a missing value", async () => {
  const body = JSON.parse(batch);
  body.EWG.close = null;
  body.EWU.close = "";
  const { fn } = fakeFetch(() => ({ body: JSON.stringify(body) }));
  const quotes = await createTwelveDataProvider(fn).getQuotes([instrument("msci-de"), instrument("msci-gb"), instrument("gold")]);
  expect(quotes.map((q) => q.instrumentId)).toEqual(["gold"]);
});

test("getHistory returns ascending daily candles for 1M", async () => {
  const { fn, calls } = fakeFetch(() => ({ body: fixture("twelvedata/time-series.json") }));
  const now = () => new Date("2026-11-10T12:00:00Z");
  const candles = await createTwelveDataProvider(fn, "k", now).getHistory(instrument("sp500"), "1M");
  expect(candles.map((c) => c.time)).toEqual(["2026-11-04", "2026-11-05", "2026-11-06", "2026-11-09", "2026-11-10"]);
  expect(candles[4]).toEqual({ time: "2026-11-10", open: 747.94, high: 752.13898, low: 744.87, close: 749.91998 });
  const params = new URL(calls[0].url).searchParams;
  expect(params.get("interval")).toBe("1day");
  expect(params.get("start_date")).toBe("2026-10-11");
});

test("getHistory throws ProviderError when the symbol is not available", async () => {
  const { fn } = fakeFetch(() => ({ status: 404, body: fixture("twelvedata/time-series-error.json") }));
  await expect(createTwelveDataProvider(fn).getHistory(instrument("sp500"), "1M")).rejects.toBeInstanceOf(ProviderError);
});
