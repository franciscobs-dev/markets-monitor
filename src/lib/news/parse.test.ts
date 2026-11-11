// @vitest-environment node
import { readFileSync } from "node:fs";
import { cleanText, parseGdelt, parseRss, safeUrl } from "./parse";
import { NewsSourceError } from "./types";

const fixture = (name: string) => readFileSync(`tests/fixtures/news/${name}`, "utf8");
const NOW = new Date("2026-11-11T12:00:00Z");

test("reads the recorded BBC feed: title, link and date of each item", () => {
  const items = parseRss(fixture("bbc-business.xml"), "BBC Business", NOW);
  expect(items).toHaveLength(6);
  expect(items[0]).toEqual({
    title: "Poundland set for more time to secure a rescue deal as emergency talks continue",
    url: expect.stringMatching(/^https:\/\/www\.bbc\.co\.uk\/news\/articles\//),
    source: "BBC Business",
    publishedAt: "2026-11-11T10:03:34.000Z",
  });
});

test("reads an Atom feed", () => {
  const atom = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Fed</title>
    <entry><title type="html">Fed announces &lt;b&gt;rate&lt;/b&gt; decision</title>
    <link rel="alternate" href="https://www.federalreserve.gov/a.htm"/><updated>2026-11-11T09:00:00Z</updated></entry></feed>`;
  expect(parseRss(atom, "Fed", NOW)).toEqual([
    { title: "Fed announces rate decision", url: "https://www.federalreserve.gov/a.htm", source: "Fed", publishedAt: "2026-11-11T09:00:00.000Z" },
  ]);
});

test("drops items with a non-web link, no title or no readable date", () => {
  const rss = `<rss><channel>
    <item><title>Script</title><link>javascript:alert(1)</link><pubDate>Wed, 11 Nov 2026 10:00:00 GMT</pubDate></item>
    <item><title>Relative</title><link>/news/1</link><pubDate>Wed, 11 Nov 2026 10:00:00 GMT</pubDate></item>
    <item><title></title><link>https://a.test/1</link><pubDate>Wed, 11 Nov 2026 10:00:00 GMT</pubDate></item>
    <item><title>No date</title><link>https://a.test/2</link><pubDate>someday</pubDate></item>
    <item><title>Good</title><link>https://a.test/3</link><pubDate>Wed, 11 Nov 2026 10:00:00 GMT</pubDate></item>
  </channel></rss>`;
  expect(parseRss(rss, "X", NOW).map((i) => i.title)).toEqual(["Good"]);
});

test("a date in the future is clamped to the time of collection", () => {
  const rss = `<rss><channel><item><title>Tomorrow</title><link>https://a.test/t</link><pubDate>Thu, 12 Nov 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
  expect(parseRss(rss, "X", NOW)[0].publishedAt).toBe(NOW.toISOString());
});

test("a single item is read, not skipped", () => {
  const rss = `<rss><channel><item><title>Only</title><link>https://a.test/o</link><pubDate>Wed, 11 Nov 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
  expect(parseRss(rss, "X", NOW)).toHaveLength(1);
});

test("a document that is not a feed throws NewsSourceError", () => {
  expect(() => parseRss("<html><body>Maintenance</body></html>", "X", NOW)).toThrow(NewsSourceError);
  expect(() => parseRss("not xml at all", "X", NOW)).toThrow(NewsSourceError);
});

test("an empty feed gives no items", () => {
  expect(parseRss("<rss><channel><title>x</title></channel></rss>", "X", NOW)).toEqual([]);
});

test("reads GDELT articles, keeping only web links with a date", () => {
  expect(parseGdelt(fixture("gdelt-ok.json"), NOW)).toEqual([
    { title: "Oil prices rise as OPEC+ extends cuts", url: "https://www.reuters.com/markets/oil-prices-rise-opec-cuts-2026-11-11/", source: "reuters.com", publishedAt: "2026-11-11T09:45:00.000Z" },
    { title: "ECB holds rates & signals patience", url: "https://www.ft.com/content/abc", source: "ft.com", publishedAt: "2026-11-11T09:15:00.000Z" },
  ]);
});

test("GDELT's empty answer gives no items", () => {
  expect(parseGdelt("{}", NOW)).toEqual([]);
});

test("GDELT's rate-limit text is an error, not a crash", () => {
  expect(() => parseGdelt(fixture("gdelt-429.txt"), NOW)).toThrow(NewsSourceError);
});

test("cleanText strips tags, decodes entities and collapses whitespace", () => {
  expect(cleanText("  <b>Stocks</b> &amp; bonds&#39;\n rally &quot;hard&quot; &#8212; ok ")).toBe("Stocks & bonds' rally \"hard\" — ok");
  expect(cleanText("<script>alert(1)</script>Title")).toBe("Title");
});

test("safeUrl accepts only absolute http and https links", () => {
  expect(safeUrl("https://a.test/x")).toBe("https://a.test/x");
  expect(safeUrl(" http://a.test/x ")).toBe("http://a.test/x");
  for (const bad of ["javascript:alert(1)", "JAVASCRIPT:alert(1)", "data:text/html,x", "/relative", "ftp://a.test", "", "https://"]) {
    expect(safeUrl(bad)).toBeNull();
  }
});

test("text with < and > that is not a tag is kept", () => {
  expect(cleanText("Yields &lt;4% as stocks &gt;5% higher")).toBe("Yields <4% as stocks >5% higher");
});

test("zone abbreviations and dates without a zone are read correctly", () => {
  const rss = (date: string) => `<rss><channel><item><title>T</title><link>https://a.test/x</link><pubDate>${date}</pubDate></item></channel></rss>`;
  expect(parseRss(rss("Wed, 11 Nov 2026 10:00:00 BST"), "X", NOW)[0].publishedAt).toBe("2026-11-11T09:00:00.000Z");
  expect(parseRss(rss("Wed, 11 Nov 2026 10:00:00 CET"), "X", NOW)[0].publishedAt).toBe("2026-11-11T09:00:00.000Z");
  expect(parseRss(rss("Wed, 11 Nov 2026 06:00:00 EST"), "X", NOW)[0].publishedAt).toBe("2026-11-11T11:00:00.000Z");
  expect(parseRss(rss("2026-11-11T10:00:00"), "X", NOW)[0].publishedAt).toBe("2026-11-11T10:00:00.000Z");
});

test("a GDELT body of null is a NewsSourceError", () => {
  expect(() => parseGdelt("null", NOW)).toThrow(NewsSourceError);
});

test("a GDELT date in the future is clamped", () => {
  const body = JSON.stringify({ articles: [{ url: "https://a.test/x", title: "T", seendate: "20991231T000000Z", domain: "a.test" }] });
  expect(parseGdelt(body, NOW)[0].publishedAt).toBe(NOW.toISOString());
});
