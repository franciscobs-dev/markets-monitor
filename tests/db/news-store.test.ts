// @vitest-environment node
import { createSupabaseNewsStore } from "@/lib/news/store.supabase";
import type { NewsItem } from "@/lib/news/types";
import { adminClient } from "./helpers";

const store = createSupabaseNewsStore(adminClient());
const tag = crypto.randomUUID();
const item = (n: number, publishedAt: string): NewsItem => ({
  id: `${tag}-${n}`, url: `https://example.test/${tag}/${n}`, title: `Headline ${n}`, source: `src-${tag}`,
  publishedAt, fetchedAt: "2031-05-01T12:00:00.000Z", regions: ["europe"], assetClasses: ["rate"], instrumentIds: ["eurusd"],
});

afterAll(async () => {
  await adminClient().from("news_items").delete().like("id", `${tag}%`);
  await adminClient().from("news_sources").delete().like("source_id", `${tag}%`);
});

test("items are stored and read back newest first, with all fields", async () => {
  await store.upsertItems([item(1, "2031-05-01T10:00:00.000Z"), item(2, "2031-05-01T11:00:00.000Z")]);
  const items = (await store.listItems({ since: new Date("2031-05-01T00:00:00Z"), limit: 500 })).filter((i) => i.id.startsWith(tag));
  expect(items).toEqual([item(2, "2031-05-01T11:00:00.000Z"), item(1, "2031-05-01T10:00:00.000Z")]);
});

test("storing an item again leaves the first copy", async () => {
  await store.upsertItems([{ ...item(1, "2031-05-01T10:00:00.000Z"), title: "Changed" }]);
  const [row] = (await store.listItems({ since: new Date("2031-05-01T00:00:00Z"), limit: 500 })).filter((i) => i.id === `${tag}-1`);
  expect(row.title).toBe("Headline 1");
});

test("old items are deleted", async () => {
  await store.deleteOlderThan(new Date("2031-05-01T10:30:00Z"));
  const ids = (await store.listItems({ since: new Date("2031-05-01T00:00:00Z"), limit: 500 })).map((i) => i.id).filter((id) => id.startsWith(tag));
  expect(ids).toEqual([`${tag}-2`]);
});

test("source states are recorded", async () => {
  const at = new Date("2031-05-01T12:00:00Z");
  await store.markFetched(`${tag}-s`, at, 7);
  await store.markFailed(`${tag}-s`, new Date("2031-05-01T12:05:00Z"));
  expect((await store.getSourceStates()).get(`${tag}-s`)).toEqual({ fetchedAt: at, failedAt: new Date("2031-05-01T12:05:00Z"), itemCount: 7 });
});

test("an empty list is a no-op", async () => {
  await expect(store.upsertItems([])).resolves.toBeUndefined();
});

test("filters run in the database", async () => {
  await store.upsertItems([{ ...item(9, "2031-05-01T11:30:00.000Z"), regions: ["asia"], assetClasses: ["crypto"], instrumentIds: ["btc"] }]);
  const since = new Date("2031-05-01T00:00:00Z");
  const mine = (list: { id: string }[]) => list.map((i) => i.id).filter((id) => id.startsWith(tag));
  expect(mine(await store.listItems({ since, limit: 500, instrument: "btc" }))).toEqual([`${tag}-9`]);
  expect(mine(await store.listItems({ since, limit: 500, region: "asia", assetClass: "crypto" }))).toEqual([`${tag}-9`]);
  expect(mine(await store.listItems({ since, limit: 500, region: "europe" }))).toEqual([`${tag}-2`]);
});
