// @vitest-environment node
import { readFileSync } from "node:fs";
import { fetchSource } from "./fetch";
import { NEWS_SOURCES } from "./sources";
import { NewsSourceError, type NewsSource } from "./types";

const NOW = new Date("2026-11-11T12:00:00Z");
const bbc = NEWS_SOURCES.find((s) => s.id === "bbc-business")!;
const gdelt = NEWS_SOURCES.find((s) => s.id === "gdelt")!;
const GOOD_ITEM = "<item><title>Good</title><link>https://a.test/g</link><pubDate>Wed, 11 Nov 2026 10:00:00 GMT</pubDate></item>";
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

test("a response larger than the cap is refused", async () => {
  // A valid feed, so only the size can make it fail.
  const big = (async () => new Response(`<rss><channel><title>${"x".repeat(2 * 1024 * 1024)}</title>${GOOD_ITEM}</channel></rss>`, { status: 200 })) as typeof fetch;
  await expect(fetchSource(bbc, big, NOW)).rejects.toBeInstanceOf(NewsSourceError);
});

test("a declared length over the cap is refused before reading", async () => {
  const declared = (async () => new Response(`<rss><channel>${GOOD_ITEM}</channel></rss>`, { status: 200, headers: { "content-length": String(50 * 1024 * 1024) } })) as typeof fetch;
  await expect(fetchSource(bbc, declared, NOW)).rejects.toBeInstanceOf(NewsSourceError);
});

test("an error while reading the body is a NewsSourceError", async () => {
  const broken = (async () => new Response(new ReadableStream({ start(c) { c.error(new DOMException("aborted", "AbortError")); } }), { status: 200 })) as typeof fetch;
  await expect(fetchSource(bbc, broken, NOW)).rejects.toBeInstanceOf(NewsSourceError);
});

test("a feed with entries but no readable item is a failure, so it shows in the footer", async () => {
  const xml = "<rss><channel><item><title>x</title><link>javascript:1</link><pubDate>Wed, 11 Nov 2026 10:00:00 GMT</pubDate></item></channel></rss>";
  await expect(fetchSource(bbc, (async () => new Response(xml)) as typeof fetch, NOW)).rejects.toBeInstanceOf(NewsSourceError);
});
