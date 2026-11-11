// @vitest-environment node
import { readFileSync } from "node:fs";
import { fetchSource } from "./fetch";
import { NEWS_SOURCES } from "./sources";
import { NewsSourceError, type NewsSource } from "./types";

const NOW = new Date("2026-11-11T12:00:00Z");
const bbc = NEWS_SOURCES.find((s) => s.id === "bbc-business")!;
const gdelt = NEWS_SOURCES.find((s) => s.id === "gdelt")!;
const reply = (status: number, body: string) => (async () => new Response(body, { status })) as typeof fetch;

test("an RSS source is read with the source's display name", async () => {
  const items = await fetchSource(bbc, reply(200, readFileSync("tests/fixtures/news/bbc-business.xml", "utf8")), NOW);
  expect(items).toHaveLength(6);
  expect(items[0].source).toBe("BBC Business");
});

test("a GDELT source keeps each article's own domain as the source", async () => {
  const items = await fetchSource(gdelt, reply(200, readFileSync("tests/fixtures/news/gdelt-ok.json", "utf8")), NOW);
  expect(items.map((i) => i.source)).toEqual(["reuters.com", "ft.com"]);
});

test("GDELT's 429 rate-limit answer throws NewsSourceError", async () => {
  await expect(fetchSource(gdelt, reply(429, readFileSync("tests/fixtures/news/gdelt-429.txt", "utf8")), NOW)).rejects.toBeInstanceOf(NewsSourceError);
});

test("a network failure throws NewsSourceError", async () => {
  const failing = (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
  await expect(fetchSource(bbc, failing, NOW)).rejects.toBeInstanceOf(NewsSourceError);
});

test("every configured source has a unique id and an https URL", () => {
  const ids = NEWS_SOURCES.map((s: NewsSource) => s.id);
  expect(new Set(ids).size).toBe(ids.length);
  NEWS_SOURCES.forEach((s) => expect(s.url).toMatch(/^https:\/\//));
});
