// @vitest-environment node
import { createApiHandlers, type ApiDeps } from "@/lib/api/handlers";
import catalog from "../../data/catalog.json";
import type { Instrument, Quote } from "@/lib/market/types";

const instruments = catalog as Instrument[];
const quoteOf = (instrumentId: string, stale = false): Quote => ({
  instrumentId, price: 10, change: 1, changePct: 1, asOf: "2026-11-10T15:00:00.000Z", delayed: true, stale,
});

function setup(overrides: Partial<ApiDeps> = {}) {
  const asked: string[][] = [];
  const deps: ApiDeps = {
    getUser: async () => ({ id: "user-1" }),
    getInstruments: async () => instruments,
    service: {
      getQuotes: async (list) => {
        asked.push(list.map((i) => i.id));
        return list.map((i) => quoteOf(i.id));
      },
      getHistory: async () => [{ time: "2026-11-10", open: 1, high: 1, low: 1, close: 1 }],
    },
    now: () => new Date("2026-01-14T15:00:00Z"),
    ...overrides,
  };
  return { api: createApiHandlers(deps), asked };
}

const get = (path: string) => new Request(`http://localhost${path}`);

test.each(["quotes", "history", "instruments", "status"] as const)("401 without a session: %s", async (name) => {
  const { api } = setup({ getUser: async () => null });
  const response = await api[name](get(`/api/x?ids=btc&id=btc&range=1M`));
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({ error: "unauthorized" });
});

test("quotes: returns the quotes of the requested instruments", async () => {
  const { api } = setup();
  const response = await api.quotes(get("/api/quotes?ids=btc,eth"));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ quotes: [quoteOf("btc"), quoteOf("eth")] });
  expect(response.headers.get("cache-control")).toBe("private, no-store");
});

test.each(["/api/quotes", "/api/quotes?ids=", "/api/quotes?ids=,,"])("quotes: 400 on empty ids (%s)", async (path) => {
  const { api } = setup();
  expect((await api.quotes(get(path))).status).toBe(400);
});

test("quotes: 400 on 101 distinct ids", async () => {
  const { api, asked } = setup();
  const ids = Array.from({ length: 101 }, (_, n) => `id-${n}`).join(",");
  expect((await api.quotes(get(`/api/quotes?ids=${ids}`))).status).toBe(400);
  expect(asked).toHaveLength(0);
});

test("quotes: 100 ids are accepted", async () => {
  const { api } = setup();
  const ids = Array.from({ length: 100 }, (_, n) => `id-${n}`).join(",");
  expect((await api.quotes(get(`/api/quotes?ids=${ids}`))).status).toBe(200);
});

test("quotes: duplicates and unknown ids are ignored", async () => {
  const { api, asked } = setup();
  const response = await api.quotes(get("/api/quotes?ids=btc,btc,nope,%20eth%20,BTC"));
  expect(response.status).toBe(200);
  expect(asked).toEqual([["btc", "eth"]]);
});

test("quotes: only unknown ids gives an empty list without calling the service", async () => {
  const { api, asked } = setup();
  const response = await api.quotes(get("/api/quotes?ids=nope"));
  expect(await response.json()).toEqual({ quotes: [] });
  expect(asked).toHaveLength(0);
});

test("quotes: provider failure still returns 200 with stale quotes", async () => {
  const { api } = setup({
    service: { getQuotes: async (list) => list.map((i) => quoteOf(i.id, true)), getHistory: async () => [] },
  });
  const response = await api.quotes(get("/api/quotes?ids=btc"));
  expect(response.status).toBe(200);
  expect((await response.json()).quotes[0].stale).toBe(true);
});

test("history: returns candles", async () => {
  const { api } = setup();
  const response = await api.history(get("/api/history?id=btc&range=1Y"));
  expect(await response.json()).toEqual({ candles: [{ time: "2026-11-10", open: 1, high: 1, low: 1, close: 1 }] });
});

test.each(["2Y", "", "1m"])("history: 400 on invalid range '%s'", async (range) => {
  const { api } = setup();
  expect((await api.history(get(`/api/history?id=btc&range=${range}`))).status).toBe(400);
});

test("history: 404 on unknown id", async () => {
  const { api } = setup();
  expect((await api.history(get("/api/history?id=nope&range=1M"))).status).toBe(404);
});

test("history: 503 when the provider cannot serve it", async () => {
  const { ProviderError } = await import("@/lib/market/types");
  const { api } = setup({
    service: { getQuotes: async () => [], getHistory: async () => { throw new ProviderError("down"); } },
  });
  const response = await api.history(get("/api/history?id=btc&range=1M"));
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: "unavailable" });
});

test("instruments: lists the whole catalog in catalog order", async () => {
  const { api } = setup();
  const body = await (await api.instruments(get("/api/instruments"))).json();
  expect(body.instruments).toHaveLength(instruments.length);
  expect(body.instruments[0].id).toBe("sp500");
});

test("instruments: filters by class and by q, case-insensitive", async () => {
  const { api } = setup();
  const byClass = await (await api.instruments(get("/api/instruments?class=crypto"))).json();
  expect(byClass.instruments).toHaveLength(12);
  const byName = await (await api.instruments(get("/api/instruments?q=BITCOIN"))).json();
  expect(byName.instruments.map((i: Instrument) => i.id)).toEqual(["btc"]);
  const byId = await (await api.instruments(get("/api/instruments?q=eurusd"))).json();
  expect(byId.instruments.map((i: Instrument) => i.id)).toEqual(["eurusd"]);
  const both = await (await api.instruments(get("/api/instruments?q=msci&class=crypto"))).json();
  expect(both.instruments).toEqual([]);
});

test("instruments: 400 on an unknown class", async () => {
  const { api } = setup();
  expect((await api.instruments(get("/api/instruments?class=stocks"))).status).toBe(400);
});

test("instruments: at most 50 results for a search", async () => {
  const many = Array.from({ length: 80 }, (_, n) => ({ ...instruments[0], id: `x-${n}`, name: `Match ${n}` }));
  const { api } = setup({ getInstruments: async () => many });
  const body = await (await api.instruments(get("/api/instruments?q=match"))).json();
  expect(body.instruments).toHaveLength(50);
});

test("instruments: provider symbols are not exposed", async () => {
  const { api } = setup();
  const body = await (await api.instruments(get("/api/instruments?q=bitcoin"))).json();
  expect(body.instruments[0]).toEqual({
    id: "btc", name: "Bitcoin", assetClass: "crypto", country: null, currency: "USD", exchange: null,
  });
});

test("status: lists exchanges with their state", async () => {
  const { api } = setup();
  const body = await (await api.status(get("/api/markets/status"))).json();
  expect(body.statuses.find((s: { exchange: string }) => s.exchange === "US")).toEqual({ exchange: "US", name: "New York", open: true });
});

test("unexpected error returns 500 with { error: 'internal' }", async () => {
  const { api } = setup({ getInstruments: async () => { throw new Error("db password is hunter2"); } });
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  const response = await api.quotes(get("/api/quotes?ids=btc"));
  spy.mockRestore();
  expect(response.status).toBe(500);
  expect(await response.text()).toBe('{"error":"internal"}');
});
