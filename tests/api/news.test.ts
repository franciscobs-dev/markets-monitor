// @vitest-environment node
import { createNewsHandler, type NewsApiDeps } from "@/lib/api/news";
import { createMemoryNewsStore } from "@/lib/news/store";
import type { NewsItem } from "@/lib/news/types";

const NOW = new Date("2026-11-11T12:00:00Z");
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString();
const item = (id: string, title: string, source: string, ageMin: number, extra: Partial<NewsItem> = {}): NewsItem => ({
  id, title, source, url: `https://${source.toLowerCase().replace(/[^a-z0-9]/g, "")}.test/${id}`, publishedAt: minutesAgo(ageMin), fetchedAt: NOW.toISOString(),
  regions: [], assetClasses: [], instrumentIds: [], ...extra,
});

const ITEMS = [
  item("1", "Oil prices jump after OPEC+ extends output cuts", "reuters.com", 10, { regions: ["mea"], assetClasses: ["commodity"], instrumentIds: ["brent", "wti"] }),
  item("2", "OPEC+ extends output cuts, oil prices jump", "BBC Business", 50, { regions: ["mea"], assetClasses: ["commodity"], instrumentIds: ["brent", "wti"] }),
  item("3", "ECB signals December rate cut", "ft.com", 5, { regions: ["europe"], assetClasses: ["rate", "forex"], instrumentIds: ["eurusd"] }),
  item("4", "Bitcoin slides below key level", "cnbc.com", 120, { assetClasses: ["crypto"], instrumentIds: ["btc"] }),
];

function setup(overrides: Partial<NewsApiDeps> = {}) {
  const refreshes: number[] = [];
  const store = createMemoryNewsStore();
  void store.upsertItems(ITEMS);
  const deps: NewsApiDeps = {
    getUser: async () => ({ id: "u" }),
    refresh: async () => { refreshes.push(1); },
    listItems: (query) => store.listItems(query),
    getSourceStates: async () => new Map([
      ["bbc-business", { fetchedAt: NOW, failedAt: null, itemCount: 6 }],
      ["gdelt", { fetchedAt: null, failedAt: NOW, itemCount: 0 }],
    ]),
    sources: [
      { id: "bbc-business", name: "BBC Business", kind: "rss", url: "https://feeds.bbci.co.uk/x" },
      { id: "gdelt", name: "GDELT", kind: "gdelt", url: "https://api.gdeltproject.org/x" },
      { id: "fed", name: "Federal Reserve", kind: "rss", url: "https://www.federalreserve.gov/x" },
    ],
    now: () => NOW,
    ...overrides,
  };
  return { handler: createNewsHandler(deps), refreshes };
}
const get = (q = "") => new Request(`http://localhost/api/news${q}`);

test("401 without a session, and no refresh", async () => {
  const { handler, refreshes } = setup({ getUser: async () => null });
  expect((await handler(get())).status).toBe(401);
  expect(refreshes).toEqual([]);
});

test("latest: newest first, breaking flag under 30 minutes", async () => {
  const { handler, refreshes } = setup();
  const body = await (await handler(get())).json();
  expect(refreshes).toHaveLength(1);
  expect(body.items.map((i: { id: string }) => i.id)).toEqual(["3", "1", "2", "4"]);
  expect(body.items.map((i: { breaking: boolean }) => i.breaking)).toEqual([true, true, false, false]);
  expect(body.items[0]).toMatchObject({ title: "ECB signals December rate cut", url: "https://ftcom.test/3", source: "ft.com", sourceCount: 1 });
});

test("hot: one entry per story, with how many sources cover it", async () => {
  const { handler } = setup();
  const body = await (await handler(get("?view=hot"))).json();
  expect(body.items[0]).toMatchObject({ id: "1", sourceCount: 2, sources: ["BBC Business", "reuters.com"] });
  expect(body.items).toHaveLength(3);
});

test("filters by region, class and instrument", async () => {
  const { handler } = setup();
  const ids = async (q: string) => (await (await handler(get(q))).json()).items.map((i: { id: string }) => i.id);
  expect(await ids("?region=europe")).toEqual(["3"]);
  expect(await ids("?class=commodity")).toEqual(["1", "2"]);
  expect(await ids("?instrument=btc")).toEqual(["4"]);
  expect(await ids("?region=europe&class=crypto")).toEqual([]);
});

test("filters and the time window are passed to the store, so old matching items are found", async () => {
  const queries: unknown[] = [];
  const { handler } = setup({ listItems: async (q) => { queries.push(q); return []; } });
  await handler(get("?region=europe&class=rate&instrument=EURUSD"));
  expect(queries[0]).toMatchObject({ region: "europe", assetClass: "rate", instrument: "eurusd", since: new Date(NOW.getTime() - 48 * 3_600_000) });
  await handler(get("?view=hot"));
  expect(queries[1]).toMatchObject({ since: new Date(NOW.getTime() - 24 * 3_600_000) });
});

test("a refresh that hangs does not hold the request", async () => {
  vi.useFakeTimers();
  const { handler } = setup({ refresh: () => new Promise(() => {}) });
  const pending = handler(get());
  await vi.advanceTimersByTimeAsync(12_001);
  const response = await pending;
  vi.useRealTimers();
  expect(response.status).toBe(200);
});

test("breaking is under 30 minutes exactly", async () => {
  const { handler } = setup({ listItems: async () => [item("a", "A", "s", 29), item("b", "B", "s", 31)] });
  const body = await (await handler(get())).json();
  expect(body.items.map((i: { breaking: boolean }) => i.breaking)).toEqual([true, false]);
});

test("limit caps the number of items", async () => {
  const { handler } = setup();
  expect((await (await handler(get("?limit=2"))).json()).items).toHaveLength(2);
});

test.each(["?view=top", "?region=mars", "?class=stocks", "?limit=0", "?limit=101", "?limit=abc"])("400 on %s", async (q) => {
  const { handler } = setup();
  expect((await handler(get(q))).status).toBe(400);
});

test("source status: ok, failing, and not yet read", async () => {
  const { handler } = setup();
  const body = await (await handler(get())).json();
  expect(body.sources).toEqual([
    { id: "bbc-business", name: "BBC Business", ok: true, fetchedAt: NOW.toISOString() },
    { id: "gdelt", name: "GDELT", ok: false, fetchedAt: null },
    { id: "fed", name: "Federal Reserve", ok: true, fetchedAt: null },
  ]);
});

test("a source that failed after its last success is reported as failing", async () => {
  const { handler } = setup({
    getSourceStates: async () => new Map([["bbc-business", { fetchedAt: new Date(NOW.getTime() - 600_000), failedAt: NOW, itemCount: 6 }]]),
  });
  const body = await (await handler(get())).json();
  expect(body.sources[0]).toMatchObject({ id: "bbc-business", ok: false });
});

test("a refresh that throws does not fail the request", async () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  const { handler } = setup({ refresh: async () => { throw new Error("db down"); } });
  const response = await handler(get());
  spy.mockRestore();
  expect(response.status).toBe(200);
  expect((await response.json()).items).toHaveLength(4);
});

test("a failure to read items is a 500 without details", async () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  const { handler } = setup({ listItems: async () => { throw new Error("secret detail"); } });
  const response = await handler(get());
  spy.mockRestore();
  expect(response.status).toBe(500);
  expect(await response.text()).toBe('{"error":"internal"}');
});
