// @vitest-environment node
import { ProviderError } from "../types";
import { createFrankfurterProvider } from "./frankfurter";
import { failingFetch, fakeFetch, fixture, instrument } from "./test-helpers";

const series = fixture("frankfurter/series.json");
const now = () => new Date("2026-11-10T18:00:00Z");

test("maps a successful response to Quote[] with exact fixture values", async () => {
  const { fn } = fakeFetch(() => ({ body: series }));
  const [eurusd] = await createFrankfurterProvider(fn, now).getQuotes([instrument("eurusd")]);
  expect(eurusd).toMatchObject({ instrumentId: "eurusd", price: 1.1214, asOf: "2026-11-10T00:00:00.000Z", delayed: true, stale: false });
});

test("computes change and changePct from the last two observations", async () => {
  const { fn } = fakeFetch(() => ({ body: series }));
  const [eurusd] = await createFrankfurterProvider(fn, now).getQuotes([instrument("eurusd")]);
  expect(eurusd.change).toBeCloseTo(1.1214 - 1.1193, 10);
  expect(eurusd.changePct).toBeCloseTo(((1.1214 - 1.1193) / 1.1193) * 100, 10);
});

test("derives pairs that do not involve EUR from the EUR rates", async () => {
  const { fn } = fakeFetch(() => ({ body: series }));
  const [usdjpy, gbpusd] = await createFrankfurterProvider(fn, now).getQuotes([instrument("usdjpy"), instrument("gbpusd")]);
  expect(usdjpy.price).toBeCloseTo(177.38 / 1.1214, 10);
  expect(usdjpy.change).toBeCloseTo(177.38 / 1.1214 - 176.79 / 1.1193, 10);
  expect(gbpusd.price).toBeCloseTo(1.1214 / 0.83545, 10);
});

test("builds a single batched request for several instruments", async () => {
  const { fn, calls } = fakeFetch(() => ({ body: series }));
  await createFrankfurterProvider(fn, now).getQuotes([instrument("eurusd"), instrument("usdjpy"), instrument("eurgbp")]);
  expect(calls).toHaveLength(1);
  const url = new URL(calls[0].url);
  expect(url.pathname).toBe("/v1/2026-10-31..");
  expect(url.searchParams.get("base")).toBe("EUR");
  expect(url.searchParams.get("symbols")).toBe("GBP,JPY,USD");
});

test("throws ProviderError on non-2xx", async () => {
  const { fn } = fakeFetch(() => ({ status: 404, body: fixture("frankfurter/not-found.json") }));
  await expect(createFrankfurterProvider(fn, now).getQuotes([instrument("eurusd")])).rejects.toBeInstanceOf(ProviderError);
});

test("throws ProviderError on HTTP 200 with an error body", async () => {
  const { fn } = fakeFetch(() => ({ body: fixture("frankfurter/not-found.json") }));
  await expect(createFrankfurterProvider(fn, now).getQuotes([instrument("eurusd")])).rejects.toBeInstanceOf(ProviderError);
});

test("throws ProviderError on a network failure", async () => {
  await expect(createFrankfurterProvider(failingFetch, now).getQuotes([instrument("eurusd")])).rejects.toBeInstanceOf(ProviderError);
});

test("omits instruments whose currency is missing from the response", async () => {
  const body = JSON.parse(series);
  for (const day of Object.values<Record<string, number>>(body.rates)) delete day.JPY;
  const { fn } = fakeFetch(() => ({ body: JSON.stringify(body) }));
  const quotes = await createFrankfurterProvider(fn, now).getQuotes([instrument("eurusd"), instrument("usdjpy")]);
  expect(quotes.map((q) => q.instrumentId)).toEqual(["eurusd"]);
});

test("returns a quote with zero change when only one observation exists", async () => {
  const body = JSON.parse(series);
  body.rates = { "2026-11-10": body.rates["2026-11-10"] };
  const { fn } = fakeFetch(() => ({ body: JSON.stringify(body) }));
  const [eurusd] = await createFrankfurterProvider(fn, now).getQuotes([instrument("eurusd")]);
  expect(eurusd).toMatchObject({ price: 1.1214, change: 0, changePct: 0 });
});

test("getHistory returns ascending daily candles for 1M", async () => {
  const { fn, calls } = fakeFetch(() => ({ body: series }));
  const candles = await createFrankfurterProvider(fn, now).getHistory(instrument("usdjpy"), "1M");
  expect(candles.map((c) => c.time)).toEqual(["2026-11-04", "2026-11-05", "2026-11-06", "2026-11-09", "2026-11-10"]);
  expect(candles[4].close).toBeCloseTo(177.38 / 1.1214, 10);
  expect(new URL(calls[0].url).pathname).toBe("/v1/2026-10-11..");
});

test("quotes are marked date-only", async () => {
  const { fn } = fakeFetch(() => ({ body: series }));
  const [eurusd] = await createFrankfurterProvider(fn, now).getQuotes([instrument("eurusd")]);
  expect(eurusd.dateOnly).toBe(true);
});
