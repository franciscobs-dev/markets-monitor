// @vitest-environment node
import { createClient } from "@supabase/supabase-js";
import { adminClient, signedInUser } from "./helpers";

const id = `rls-${crypto.randomUUID()}`;
const row = {
  id, url: "https://example.test/a", title: "Headline", source: "Test",
  published_at: new Date().toISOString(), fetched_at: new Date().toISOString(),
};

beforeAll(async () => {
  const { error } = await adminClient().from("news_items").insert(row);
  if (error) throw error;
});
afterAll(async () => {
  await adminClient().from("news_items").delete().eq("id", id);
  await adminClient().from("news_sources").delete().eq("source_id", "rls-test");
});

test("a signed-in user can read news items", async () => {
  const { client } = await signedInUser("news");
  const { data } = await client.from("news_items").select("id, title").eq("id", id);
  expect(data).toEqual([{ id, title: "Headline" }]);
});

test("a signed-in user cannot add, change or delete news items", async () => {
  const { client } = await signedInUser("news-w");
  expect((await client.from("news_items").insert({ ...row, id: `${id}-x` })).error?.code).toBe("42501");
  expect((await client.from("news_items").update({ title: "hacked" }).eq("id", id).select()).data ?? []).toEqual([]);
  await client.from("news_items").delete().eq("id", id);
  const still = await adminClient().from("news_items").select("title").eq("id", id).single();
  expect(still.data?.title).toBe("Headline");
});

test("news source state is not readable by users", async () => {
  await adminClient().from("news_sources").upsert({ source_id: "rls-test", item_count: 1 });
  const { client } = await signedInUser("news-s");
  expect((await client.from("news_sources").select("*")).data ?? []).toEqual([]);
});

test("visitors without a session read nothing", async () => {
  const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  expect((await anon.from("news_items").select("id").eq("id", id)).data ?? []).toEqual([]);
});

test("a non-web link is refused by the database", async () => {
  const { error } = await adminClient().from("news_items").insert({ ...row, id: `${id}-js`, url: "javascript:alert(1)" });
  expect(error?.code).toBe("23514");
});
