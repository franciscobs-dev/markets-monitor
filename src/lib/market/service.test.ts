// @vitest-environment node
import { PROVIDER_CONFIG } from "./config";
import { createQuoteService } from "./service";
import { createMemoryStore } from "./store";
import { instrument } from "./adapters/test-helpers";
import { ProviderError, type AssetClass, type Candle, type Instrument, type MarketDataProvider, type ProviderId, type Quote } from "./types";

const T0 = new Date("2026-11-10T15:00:00Z");
const minutes = (n: number) => n * 60_000;

function fakeProvider(id: ProviderId) {
  const state = {
    quoteCalls: [] as string[][],
    historyCalls: 0,
    fail: false,
    delayMs: 0,
    price: 100,
    asOf: T0.toISOString(),
  };
  const provider: MarketDataProvider = {
    id,
    async getQuotes(instruments) {
      state.quoteCalls.push(instruments.map((i) => i.id));
      if (state.delayMs) await new Promise((r) => setTimeout(r, state.delayMs));
      if (state.fail) throw new ProviderError("down");
      return instruments.map((i) => quote(i.id, state.price, state.asOf));
    },
    async getHistory(): Promise<Candle[]> {
      state.historyCalls += 1;
      if (state.fail) throw new ProviderError("down");
      return [{ time: "2026-11-10", open: 1, high: 1, low: 1, close: 1 }];
    },
  };
  return { provider, state };
}

const quote = (instrumentId: string, price = 100, asOf = T0.toISOString()): Quote => ({
  instrumentId, price, change: 1, changePct: 1, asOf, delayed: true, stale: false,
});

function setup(options: { isOpen?: boolean; lastClose?: Date } = {}) {
  const store = createMemoryStore();
  const coingecko = fakeProvider("coingecko");
  const twelvedata = fakeProvider("twelvedata");
  const clock = { now: T0 };
  const byClass: Partial<Record<AssetClass, MarketDataProvider>> = {
    crypto: coingecko.provider,
    index: twelvedata.provider,
    commodity: twelvedata.provider,
  };
  const service = createQuoteService({
    store,
    getProvider: (c) => byClass[c]!,
    isOpen: () => options.isOpen ?? true,
    lastClose: () => options.lastClose ?? new Date(0),
    now: () => clock.now,
  });
  return { store, service, clock, coingecko: coingecko.state, twelvedata: twelvedata.state };
}

const btc = instrument("btc");
const eth = instrument("eth");
const indices = (n: number): Instrument[] =>
  ["sp500", "nasdaq100", "msci-de", "msci-gb", "msci-fr", "msci-jp", "msci-cn", "msci-hk", "msci-in", "msci-br"]
    .slice(0, n)
    .map(instrument);

test("fresh cache: no provider call", async () => {
  const { service, store, coingecko } = setup();
  await store.putCached([quote("btc", 5)], T0);
  const quotes = await service.getQuotes([btc]);
  expect(coingecko.quoteCalls).toHaveLength(0);
  expect(quotes).toEqual([quote("btc", 5)]);
});

test("expired cache: calls provider once, stores result, returns stale=false", async () => {
  const { service, store, clock, coingecko } = setup();
  await store.putCached([quote("btc", 5)], T0);
  clock.now = new Date(T0.getTime() + PROVIDER_CONFIG.coingecko.ttlSeconds * 1000 + 1);
  const quotes = await service.getQuotes([btc]);
  expect(coingecko.quoteCalls).toEqual([["btc"]]);
  expect(quotes).toEqual([quote("btc", 100)]);
  expect((await store.getCached(["btc"])).get("btc")?.quote.price).toBe(100);
});

test("only expired instruments are requested", async () => {
  const { service, store, clock, coingecko } = setup();
  await store.putCached([quote("btc")], T0);
  clock.now = new Date(T0.getTime() + minutes(5));
  await store.putCached([quote("eth")], clock.now);
  await service.getQuotes([btc, eth]);
  expect(coingecko.quoteCalls).toEqual([["btc"]]);
});

test("provider error: returns cached quote with stale=true", async () => {
  const { service, store, clock, coingecko } = setup();
  await store.putCached([quote("btc", 5)], T0);
  clock.now = new Date(T0.getTime() + minutes(5));
  coingecko.fail = true;
  expect(await service.getQuotes([btc])).toEqual([{ ...quote("btc", 5), stale: true }]);
});

test("provider error with no cache: instrument omitted", async () => {
  const { service, coingecko } = setup();
  coingecko.fail = true;
  expect(await service.getQuotes([btc])).toEqual([]);
});

test("a failed call still counts against the budget", async () => {
  const { service, store, coingecko } = setup();
  coingecko.fail = true;
  await service.getQuotes([btc]);
  expect((await store.getUsage("coingecko", T0)).day).toBe(1);
});

test("a provider throwing an unexpected error is handled like a provider error", async () => {
  const { service, store, clock } = setup();
  await store.putCached([quote("btc", 5)], T0);
  clock.now = new Date(T0.getTime() + minutes(5));
  const broken = createQuoteService({
    store,
    getProvider: () => ({ id: "coingecko", getQuotes: async () => { throw new TypeError("bug"); }, getHistory: async () => [] }),
    isOpen: () => true,
    lastClose: () => new Date(0),
    now: () => clock.now,
  });
  expect(await broken.getQuotes([btc])).toEqual([{ ...quote("btc", 5), stale: true }]);
  void service;
});

test("per-minute limit: refreshes the oldest N, rest returned stale=true", async () => {
  const { service, store, clock, twelvedata } = setup();
  const ten = indices(10);
  // sp500 is the oldest entry, msci-br the newest; all are expired at `now`.
  for (const [n, i] of ten.entries()) await store.putCached([quote(i.id, 5)], new Date(T0.getTime() + minutes(n)));
  clock.now = new Date(T0.getTime() + minutes(60));
  const quotes = await service.getQuotes(ten);
  expect(twelvedata.quoteCalls).toEqual([ten.slice(0, 8).map((i) => i.id)]);
  expect(quotes.filter((q) => q.stale).map((q) => q.instrumentId)).toEqual(["msci-in", "msci-br"]);
  expect(quotes.filter((q) => !q.stale)).toHaveLength(8);
});

test("per-minute limit: instruments without a cache entry go first", async () => {
  const { service, store, clock, twelvedata } = setup();
  const ten = indices(10);
  for (const i of ten.slice(0, 9)) await store.putCached([quote(i.id, 5)], T0);
  clock.now = new Date(T0.getTime() + minutes(60));
  await service.getQuotes(ten);
  expect(twelvedata.quoteCalls[0]).toContain("msci-br");
  expect(twelvedata.quoteCalls[0]).toHaveLength(8);
});

test("the next minute refreshes the instruments left out", async () => {
  const { service, store, clock, twelvedata } = setup();
  const ten = indices(10);
  for (const [n, i] of ten.entries()) await store.putCached([quote(i.id, 5)], new Date(T0.getTime() + minutes(n)));
  clock.now = new Date(T0.getTime() + minutes(60));
  await service.getQuotes(ten);
  clock.now = new Date(T0.getTime() + minutes(61));
  const quotes = await service.getQuotes(ten);
  expect(twelvedata.quoteCalls[1]).toEqual(["msci-in", "msci-br"]);
  expect(quotes.every((q) => !q.stale)).toBe(true);
});

test("at 90% of perDay: no provider call, all expired returned stale=true", async () => {
  const { service, store, clock, twelvedata } = setup();
  await store.putCached([quote("sp500", 5)], T0);
  await store.addUsage("twelvedata", Math.floor(PROVIDER_CONFIG.twelvedata.perDay * 0.9), T0);
  clock.now = new Date(T0.getTime() + minutes(60));
  const quotes = await service.getQuotes([instrument("sp500")]);
  expect(twelvedata.quoteCalls).toHaveLength(0);
  expect(quotes).toEqual([{ ...quote("sp500", 5), stale: true }]);
});

test("just under 90% of perDay: only the remaining allowance is used", async () => {
  const { service, store, clock, twelvedata } = setup();
  await store.addUsage("twelvedata", Math.floor(PROVIDER_CONFIG.twelvedata.perDay * 0.9) - 2, T0);
  clock.now = new Date(T0.getTime() + minutes(60));
  await service.getQuotes(indices(5));
  expect(twelvedata.quoteCalls[0]).toHaveLength(2);
});

test("usage resets on the next UTC day", async () => {
  const { service, store, clock, twelvedata } = setup();
  await store.addUsage("twelvedata", PROVIDER_CONFIG.twelvedata.perDay, new Date("2026-11-10T23:59:00Z"));
  clock.now = new Date("2026-11-11T00:00:30Z");
  await service.getQuotes([instrument("sp500")]);
  expect(twelvedata.quoteCalls).toEqual([["sp500"]]);
});

test("a batch provider is charged one request per call, a per-symbol provider one per symbol", async () => {
  const { service, store } = setup();
  await service.getQuotes([btc, eth, ...indices(3)]);
  expect((await store.getUsage("coingecko", T0)).day).toBe(1);
  expect((await store.getUsage("twelvedata", T0)).day).toBe(3);
});

test("closed market with cache newer than last close: no call, stale=false", async () => {
  const lastClose = new Date("2026-11-10T21:00:00Z");
  const { service, store, clock, twelvedata } = setup({ isOpen: false, lastClose });
  await store.putCached([quote("sp500", 5)], new Date("2026-11-10T21:30:00Z"));
  clock.now = new Date("2026-11-11T09:00:00Z");
  const quotes = await service.getQuotes([instrument("sp500")]);
  expect(twelvedata.quoteCalls).toHaveLength(0);
  expect(quotes).toEqual([quote("sp500", 5)]);
});

test("closed market with cache older than last close: refreshed once", async () => {
  const lastClose = new Date("2026-11-10T21:00:00Z");
  const { service, store, clock, twelvedata } = setup({ isOpen: false, lastClose });
  await store.putCached([quote("sp500", 5)], new Date("2026-11-10T20:00:00Z"));
  clock.now = new Date("2026-11-11T09:00:00Z");
  await service.getQuotes([instrument("sp500")]);
  await service.getQuotes([instrument("sp500")]);
  expect(twelvedata.quoteCalls).toEqual([["sp500"]]);
});

test("two concurrent calls share one provider request", async () => {
  const { service, coingecko } = setup();
  coingecko.delayMs = 20;
  const [first, second] = await Promise.all([service.getQuotes([btc]), service.getQuotes([btc])]);
  expect(coingecko.quoteCalls).toHaveLength(1);
  expect(first).toEqual(second);
});

test("results keep the order of the requested instruments", async () => {
  const { service } = setup();
  const quotes = await service.getQuotes([instrument("sp500"), btc, instrument("msci-de"), eth]);
  expect(quotes.map((q) => q.instrumentId)).toEqual(["sp500", "btc", "msci-de", "eth"]);
});

test("history is cached for 24 hours", async () => {
  const { service, clock, coingecko } = setup();
  await service.getHistory(btc, "1M");
  clock.now = new Date(T0.getTime() + minutes(23 * 60));
  await service.getHistory(btc, "1M");
  expect(coingecko.historyCalls).toBe(1);
  clock.now = new Date(T0.getTime() + minutes(24 * 60 + 1));
  await service.getHistory(btc, "1M");
  expect(coingecko.historyCalls).toBe(2);
});

test("history ranges are cached separately", async () => {
  const { service, coingecko } = setup();
  await service.getHistory(btc, "1M");
  await service.getHistory(btc, "1Y");
  expect(coingecko.historyCalls).toBe(2);
});

test("history: provider failure serves the expired cache, or throws without one", async () => {
  const { service, clock, coingecko } = setup();
  const first = await service.getHistory(btc, "1M");
  clock.now = new Date(T0.getTime() + minutes(25 * 60));
  coingecko.fail = true;
  expect(await service.getHistory(btc, "1M")).toEqual(first);
  await expect(service.getHistory(eth, "1M")).rejects.toBeInstanceOf(ProviderError);
});

test("history: no call once the daily budget is spent", async () => {
  const { service, store, coingecko } = setup();
  await store.addUsage("coingecko", PROVIDER_CONFIG.coingecko.perDay, new Date(T0.getTime() - minutes(30)));
  await expect(service.getHistory(btc, "1M")).rejects.toBeInstanceOf(ProviderError);
  expect(coingecko.historyCalls).toBe(0);
});

test("closed market: a quote fetched right after the close is refreshed once more, since it may be a delayed pre-close price", async () => {
  const lastClose = new Date("2026-11-10T21:00:00Z");
  const { service, store, clock, twelvedata } = setup({ isOpen: false, lastClose });
  await store.putCached([quote("sp500", 5)], new Date("2026-11-10T21:01:00Z"));
  clock.now = new Date("2026-11-10T22:00:00Z");
  const [refreshed] = await service.getQuotes([instrument("sp500")]);
  expect(twelvedata.quoteCalls).toEqual([["sp500"]]);
  expect(refreshed.stale).toBe(false);
  clock.now = new Date("2026-11-11T09:00:00Z");
  await service.getQuotes([instrument("sp500")]);
  expect(twelvedata.quoteCalls).toHaveLength(1);
});

test("a failing provider is not called again, nor charged, during the cool-down", async () => {
  const { service, store, clock, twelvedata } = setup();
  twelvedata.fail = true;
  await service.getQuotes(indices(3));
  clock.now = new Date(T0.getTime() + minutes(1));
  await service.getQuotes(indices(3));
  clock.now = new Date(T0.getTime() + minutes(4));
  await service.getQuotes(indices(3));
  expect(twelvedata.quoteCalls).toHaveLength(1);
  expect((await store.getUsage("twelvedata", clock.now)).day).toBe(3);
});

test("after the cool-down a failed instrument is tried again", async () => {
  const { service, clock, twelvedata } = setup();
  twelvedata.fail = true;
  await service.getQuotes(indices(3));
  twelvedata.fail = false;
  clock.now = new Date(T0.getTime() + minutes(5) + 1000);
  const quotes = await service.getQuotes(indices(3));
  expect(twelvedata.quoteCalls).toHaveLength(2);
  expect(quotes).toHaveLength(3);
});

test("a symbol the provider never returns does not take a slot on every poll", async () => {
  const store = createMemoryStore();
  const calls: string[][] = [];
  const clock = { now: T0 };
  const provider: MarketDataProvider = {
    id: "twelvedata",
    async getQuotes(list) {
      calls.push(list.map((i) => i.id));
      return list.filter((i) => i.id !== "sp500").map((i) => quote(i.id));
    },
    async getHistory() { return []; },
  };
  const service = createQuoteService({ store, getProvider: () => provider, isOpen: () => true, lastClose: () => new Date(0), now: () => clock.now });
  await service.getQuotes(indices(3));
  clock.now = new Date(T0.getTime() + minutes(1));
  await service.getQuotes(indices(3));
  expect(calls).toEqual([["sp500", "nasdaq100", "msci-de"]]);
  clock.now = new Date(T0.getTime() + minutes(6));
  await service.getQuotes(indices(3));
  expect(calls[1]).toEqual(["sp500"]);
});

test("concurrent calls during a failure make one provider request and one charge", async () => {
  const { service, store, coingecko } = setup();
  coingecko.fail = true;
  coingecko.delayMs = 20;
  await Promise.all([service.getQuotes([btc]), service.getQuotes([btc]), service.getQuotes([btc])]);
  expect(coingecko.quoteCalls).toHaveLength(1);
  expect((await store.getUsage("coingecko", T0)).day).toBe(1);
});
