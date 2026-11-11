// @vitest-environment node
import { createNewsCollector } from "./collector";
import { createMemoryNewsStore } from "./store";
import { NewsSourceError, type NewsSource, type RawItem } from "./types";

const T0 = new Date("2026-11-11T12:00:00Z");
const minutes = (n: number) => n * 60_000;
const sources: NewsSource[] = [
  { id: "a", name: "A", kind: "rss", url: "https://a.test/rss" },
  { id: "b", name: "B", kind: "rss", url: "https://b.test/rss" },
];
const raw = (title: string, source = "A", publishedAt = T0.toISOString()): RawItem => ({
  title, source, publishedAt, url: `https://a.test/${encodeURIComponent(title)}`,
});

function setup(behaviour: Record<string, () => Promise<RawItem[]>> = {}) {
  const store = createMemoryNewsStore();
  const clock = { now: T0 };
  const calls: string[] = [];
  const collector = createNewsCollector({
    store,
    sources,
    now: () => clock.now,
    fetchSource: async (source) => {
      calls.push(source.id);
      return (behaviour[source.id] ?? (async () => [raw(`Story from ${source.name}`, source.name)]))();
    },
  });
  return { store, clock, calls, collector };
}

test("a first refresh reads every source and stores tagged items", async () => {
  const { collector, store, calls } = setup({ a: async () => [raw("Oil prices jump after OPEC+ cuts")] });
  await collector.refresh();
  expect(calls.sort()).toEqual(["a", "b"]);
  const items = await store.listItems({ since: new Date(0), limit: 10 });
  expect(items).toHaveLength(2);
  const oil = items.find((i) => i.title.startsWith("Oil"))!;
  expect(oil).toMatchObject({ assetClasses: ["commodity"], regions: ["mea"], fetchedAt: T0.toISOString() });
  expect(oil.id).toMatch(/^[0-9a-f]{40}$/);
});

test("a source read less than 5 minutes ago is not read again", async () => {
  const { collector, clock, calls } = setup();
  await collector.refresh();
  clock.now = new Date(T0.getTime() + minutes(4));
  await collector.refresh();
  expect(calls).toHaveLength(2);
  clock.now = new Date(T0.getTime() + minutes(5) + 1000);
  await collector.refresh();
  expect(calls).toHaveLength(4);
});

test("a failing source waits 5 minutes and does not stop the others", async () => {
  const { collector, clock, calls, store } = setup({ a: async () => { throw new NewsSourceError("down"); } });
  await collector.refresh();
  expect((await store.listItems({ since: new Date(0), limit: 10 })).map((i) => i.source)).toEqual(["B"]);
  const states = await store.getSourceStates();
  expect(states.get("a")?.failedAt).toEqual(T0);
  clock.now = new Date(T0.getTime() + minutes(3));
  await collector.refresh();
  expect(calls.filter((c) => c === "a")).toHaveLength(1);
  clock.now = new Date(T0.getTime() + minutes(6));
  await collector.refresh();
  expect(calls.filter((c) => c === "a")).toHaveLength(2);
});

test("an unexpected error in a source is treated as a failure, not a crash", async () => {
  const { collector, store } = setup({ a: async () => { throw new TypeError("bug"); } });
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  await expect(collector.refresh()).resolves.toBeUndefined();
  spy.mockRestore();
  expect((await store.getSourceStates()).get("a")?.failedAt).toEqual(T0);
});

test("two refreshes at once read each source once", async () => {
  const { collector, calls } = setup({ a: () => new Promise((r) => setTimeout(() => r([]), 20)) });
  await Promise.all([collector.refresh(), collector.refresh(), collector.refresh()]);
  expect(calls.sort()).toEqual(["a", "b"]);
});

test("the same article read twice is stored once", async () => {
  const { collector, clock, store } = setup({ a: async () => [raw("Same story")], b: async () => [] });
  await collector.refresh();
  clock.now = new Date(T0.getTime() + minutes(6));
  await collector.refresh();
  expect(await store.listItems({ since: new Date(0), limit: 10 })).toHaveLength(1);
});

test("items older than 48 hours are removed", async () => {
  const old = new Date(T0.getTime() - 49 * 3_600_000).toISOString();
  const { collector, store } = setup({ a: async () => [raw("Old story", "A", old), raw("Fresh story")], b: async () => [] });
  await collector.refresh();
  expect((await store.listItems({ since: new Date(0), limit: 10 })).map((i) => i.title)).toEqual(["Fresh story"]);
});

test("the store filters by region, class and instrument before applying the limit", async () => {
  const { collector, store } = setup({
    a: async () => Array.from({ length: 30 }, (_, n) => raw(`Generic market headline number ${n}`, "A", new Date(T0.getTime() - n * 1000).toISOString())),
    b: async () => [raw("Bitcoin slides below key level", "B", new Date(T0.getTime() - 3_600_000).toISOString())],
  });
  await collector.refresh();
  const since = new Date(0);
  expect((await store.listItems({ since, limit: 5, instrument: "btc" })).map((i) => i.title)).toEqual(["Bitcoin slides below key level"]);
  expect((await store.listItems({ since, limit: 5, assetClass: "crypto" }))).toHaveLength(1);
  expect((await store.listItems({ since, limit: 5, region: "europe" }))).toHaveLength(0);
});
