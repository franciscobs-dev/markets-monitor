// @vitest-environment node
import { ProviderError } from "../types";
import { createCoinGeckoProvider } from "./coingecko";
import { failingFetch, fakeFetch, fixture, instrument } from "./test-helpers";

const prices = fixture("coingecko/simple-price.json");

test("maps a successful response to Quote[] with exact fixture values", async () => {
  const { fn } = fakeFetch(() => ({ body: prices }));
  const [btc] = await createCoinGeckoProvider(fn).getQuotes([instrument("btc")]);
  expect(btc.instrumentId).toBe("btc");
  expect(btc.price).toBe(73729);
  expect(btc.changePct).toBe(-2.025420729232196);
  // 24h ago the price was 73729 / (1 - 0.02025420729232196)
  expect(btc.change).toBeCloseTo(73729 - 73729 / (1 - 0.02025420729232196), 6);
  expect(btc.asOf).toBe(new Date(1794355262 * 1000).toISOString());
  expect(btc.delayed).toBe(false);
  expect(btc.stale).toBe(false);
});

test("builds a single batched request for several instruments", async () => {
  const { fn, calls } = fakeFetch(() => ({ body: prices }));
  await createCoinGeckoProvider(fn).getQuotes([instrument("btc"), instrument("eth"), instrument("avax")]);
  expect(calls).toHaveLength(1);
  expect(new URL(calls[0].url).searchParams.get("ids")).toBe("bitcoin,ethereum,avalanche-2");
});

test("sends the demo key header only when a key is configured", async () => {
  const withKey = fakeFetch(() => ({ body: prices }));
  await createCoinGeckoProvider(withKey.fn, "demo-key").getQuotes([instrument("btc")]);
  expect(withKey.calls[0].headers["x-cg-demo-api-key"]).toBe("demo-key");
  const noKey = fakeFetch(() => ({ body: prices }));
  await createCoinGeckoProvider(noKey.fn).getQuotes([instrument("btc")]);
  expect(noKey.calls[0].headers["x-cg-demo-api-key"]).toBeUndefined();
});

test("throws ProviderError on non-2xx", async () => {
  const { fn } = fakeFetch(() => ({ status: 429, body: fixture("coingecko/rate-limit.json") }));
  await expect(createCoinGeckoProvider(fn).getQuotes([instrument("btc")])).rejects.toBeInstanceOf(ProviderError);
});

test("throws ProviderError on HTTP 200 with an error body", async () => {
  const { fn } = fakeFetch(() => ({ body: fixture("coingecko/rate-limit.json") }));
  await expect(createCoinGeckoProvider(fn).getQuotes([instrument("btc")])).rejects.toBeInstanceOf(ProviderError);
});

test("throws ProviderError on a network failure", async () => {
  await expect(createCoinGeckoProvider(failingFetch).getQuotes([instrument("btc")])).rejects.toBeInstanceOf(ProviderError);
});

test("omits instruments whose price is null or missing", async () => {
  const body = JSON.parse(prices);
  body.bitcoin.usd = null;
  delete body.ethereum;
  const { fn } = fakeFetch(() => ({ body: JSON.stringify(body) }));
  const quotes = await createCoinGeckoProvider(fn).getQuotes([instrument("btc"), instrument("eth"), instrument("sol")]);
  expect(quotes.map((q) => q.instrumentId)).toEqual(["sol"]);
});

test("getHistory returns ascending daily candles for 1M, one per day", async () => {
  const { fn, calls } = fakeFetch(() => ({ body: fixture("coingecko/market-chart.json") }));
  const candles = await createCoinGeckoProvider(fn).getHistory(instrument("btc"), "1M");
  expect(candles.map((c) => c.time)).toEqual(["2026-11-06", "2026-11-07", "2026-11-08", "2026-11-09", "2026-11-10", "2026-11-11"]);
  expect(candles[0]).toEqual({ time: "2026-11-06", open: 76005.50915811297, high: 76005.50915811297, low: 76005.50915811297, close: 76005.50915811297 });
  expect(new URL(calls[0].url).searchParams.get("days")).toBe("30");
});
