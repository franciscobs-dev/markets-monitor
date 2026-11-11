// @vitest-environment node
import { createSupabaseStore } from "@/lib/market/store.supabase";
import { adminClient } from "./helpers";
import type { ProviderId, Quote } from "@/lib/market/types";

const store = createSupabaseStore(adminClient());
const NOW = new Date("2031-03-04T10:15:30Z");
// A provider name unique to this run keeps the counters independent of earlier runs.
const provider = `test-${crypto.randomUUID()}` as ProviderId;

const quote: Quote = {
  instrumentId: `store-test-${crypto.randomUUID()}`,
  price: 12.5, change: -0.5, changePct: -3.8, asOf: "2031-03-04T10:00:00.000Z", delayed: true, stale: false,
};

test("two parallel addUsage calls are both counted", async () => {
  await Promise.all([store.addUsage(provider, 3, NOW), store.addUsage(provider, 3, NOW)]);
  expect(await store.getUsage(provider, NOW)).toEqual({ day: 6, minute: 6 });
});

test("the minute count restarts in a new minute while the day count continues", async () => {
  const later = new Date(NOW.getTime() + 60_000);
  await store.addUsage(provider, 2, later);
  expect(await store.getUsage(provider, later)).toEqual({ day: 8, minute: 2 });
  expect(await store.getUsage(provider, new Date(later.getTime() + 60_000))).toEqual({ day: 8, minute: 0 });
});

test("usage of another UTC day is not counted", async () => {
  expect(await store.getUsage(provider, new Date("2031-03-05T00:00:00Z"))).toEqual({ day: 0, minute: 0 });
});

test("a cached quote is read back with its fetch time", async () => {
  await store.putCached([quote], NOW);
  const cached = await store.getCached([quote.instrumentId, "missing-id"]);
  expect([...cached.keys()]).toEqual([quote.instrumentId]);
  expect(cached.get(quote.instrumentId)).toEqual({ quote, fetchedAt: NOW });
});

test("putCached replaces the previous entry", async () => {
  const later = new Date(NOW.getTime() + 5000);
  await store.putCached([{ ...quote, price: 13 }], later);
  const cached = await store.getCached([quote.instrumentId]);
  expect(cached.get(quote.instrumentId)).toEqual({ quote: { ...quote, price: 13 }, fetchedAt: later });
});

test("history is stored under its own key", async () => {
  const key = `history:${quote.instrumentId}:1M`;
  expect(await store.getHistory(key)).toBeNull();
  const candles = [{ time: "2031-03-03", open: 1, high: 2, low: 0.5, close: 1.5 }];
  await store.putHistory(key, candles, NOW);
  expect(await store.getHistory(key)).toEqual({ candles, fetchedAt: NOW });
});

test("failed attempts are stored and read back per instrument", async () => {
  const id = `fail-test-${crypto.randomUUID()}`;
  expect((await store.getFailures([id])).size).toBe(0);
  await store.putFailures([id], NOW);
  expect((await store.getFailures([id, "other"])).get(id)).toEqual(NOW);
  expect((await store.getCached([id])).size).toBe(0);
});
