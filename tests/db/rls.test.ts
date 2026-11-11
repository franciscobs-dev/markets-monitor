// @vitest-environment node
import { adminClient, signedInUser } from "./helpers";

type User = Awaited<ReturnType<typeof signedInUser>>;
let a: User;
let b: User;
let aListId: string;

beforeAll(async () => {
  a = await signedInUser("a");
  b = await signedInUser("b");
  const { data } = await a.client.from("watchlists").select("id").single();
  aListId = data!.id;
});

test("signup creates a profile and a 'Principal' watchlist", async () => {
  const profile = await a.client.from("profiles").select("locale, theme").single();
  expect(profile.data).toEqual({ locale: "pt", theme: "dark" });
  const lists = await a.client.from("watchlists").select("name");
  expect(lists.data).toEqual([{ name: "Principal" }]);
});

test("B cannot read A's watchlists", async () => {
  const { data } = await b.client.from("watchlists").select("id").eq("id", aListId);
  expect(data).toEqual([]);
});

test("B cannot insert an item into A's watchlist", async () => {
  const { error } = await b.client
    .from("watchlist_items")
    .insert({ watchlist_id: aListId, instrument_id: "btc", position: 0 });
  expect(error?.code).toBe("42501");
});

test("B cannot update A's profile", async () => {
  const { data } = await b.client.from("profiles").update({ theme: "light" }).eq("id", a.id).select();
  expect(data).toEqual([]);
  const mine = await a.client.from("profiles").select("theme").single();
  expect(mine.data?.theme).toBe("dark");
});

test("authenticated user can read instruments but not write", async () => {
  const read = await a.client.from("instruments").select("id").eq("id", "btc");
  expect(read.data).toEqual([{ id: "btc" }]);
  const write = await a.client.from("instruments").update({ name: "hacked" }).eq("id", "btc").select();
  expect(write.data ?? []).toEqual([]);
  const after = await adminClient().from("instruments").select("name").eq("id", "btc").single();
  expect(after.data?.name).toBe("Bitcoin");
});

test("authenticated user cannot read quote_cache or provider_usage", async () => {
  const admin = adminClient();
  await admin.from("quote_cache").upsert({ instrument_id: "btc", quote: { price: 1 }, fetched_at: new Date().toISOString() });
  await admin.from("provider_usage").upsert({ provider: "coingecko", day: "2026-01-01", count: 1 });
  expect((await a.client.from("quote_cache").select("*")).data ?? []).toEqual([]);
  expect((await a.client.from("provider_usage").select("*")).data ?? []).toEqual([]);
  expect((await admin.from("quote_cache").select("instrument_id")).data).toContainEqual({ instrument_id: "btc" });
});

test("adding the same instrument twice is rejected", async () => {
  const row = { watchlist_id: aListId, instrument_id: "eth", position: 0 };
  expect((await a.client.from("watchlist_items").insert(row)).error).toBeNull();
  expect((await a.client.from("watchlist_items").insert(row)).error?.code).toBe("23505");
});

test("deleting the last watchlist is rejected", async () => {
  const { error } = await a.client.from("watchlists").delete().eq("id", aListId);
  expect(error?.message).toMatch(/last watchlist/);
  const second = await a.client.from("watchlists").insert({ user_id: a.id, name: "Segunda", position: 1 }).select("id").single();
  expect(second.error).toBeNull();
  expect((await a.client.from("watchlists").delete().eq("id", second.data!.id)).error).toBeNull();
});

test("a user cannot create a watchlist for another user", async () => {
  const { error } = await b.client.from("watchlists").insert({ user_id: a.id, name: "x", position: 5 });
  expect(error?.code).toBe("42501");
});

test("deleting a user removes their data", async () => {
  const c = await signedInUser("c");
  const admin = adminClient();
  expect((await admin.auth.admin.deleteUser(c.id)).error).toBeNull();
  expect((await admin.from("watchlists").select("id").eq("user_id", c.id)).data).toEqual([]);
});
