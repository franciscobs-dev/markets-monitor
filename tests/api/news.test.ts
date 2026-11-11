// @vitest-environment node
import { createNewsHandler, type NewsApiDeps } from "@/lib/api/news";
import type { NewsItem } from "@/lib/news/types";

const NOW = new Date("2026-11-11T12:00:00Z");
const minutesAgo = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString();
const item = (id: string, title: string, source: string, ageMin: number, extra: Partial<NewsItem> = {}): NewsItem => ({
  id, title, source, url: `https://x.test/${id}`, publishedAt: minutesAgo(ageMin), fetchedAt: NOW.toISOString(),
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
  const deps: NewsApiDeps = {
    getUser: async () => ({ id: "u" }),
    refresh: async () => { refreshes.push(1); },
    listItems: async () => ITEMS,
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
  expect(body.items[0]).toMatchObject({ title: "ECB signals December rate cut", url: "https://x.test/3", source: "ft.com", sourceCount: 1 });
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
