import { createFeedHandler, feedFor, toFeedItems } from "@/lib/api/feed";
import { countryFeedUrl, splitOutlet } from "@/lib/news/google";

const user = async () => ({ id: "u1" });
const raw = (title: string, publishedAt: string) => ({ url: `https://news.google.com/${encodeURIComponent(title)}`, title, source: "Google News", publishedAt });

test("google editions: local edition when the country has one, English search otherwise", () => {
  expect(countryFeedUrl("PT", "local")).toBe("https://news.google.com/rss?hl=pt-150&gl=PT&ceid=PT:pt-150");
  expect(countryFeedUrl("SD", "local")).toContain("/rss/search?q=%22Sudan%22");
  expect(countryFeedUrl("PT", "about")).toContain("/rss/search?q=%22Portugal%22");
});

test("the outlet after the last ' - ' becomes the source", () => {
  expect(splitOutlet("Rates hold - again - Reuters")).toEqual({ title: "Rates hold - again", outlet: "Reuters" });
  expect(splitOutlet("No outlet here")).toEqual({ title: "No outlet here", outlet: null });
});

test("feed items are newest first, without repeated titles", () => {
  const items = toFeedItems([
    raw("Old - A", "2026-11-10T10:00:00.000Z"),
    raw("New - B", "2026-11-11T10:00:00.000Z"),
    raw("new - C", "2026-11-11T09:00:00.000Z"),
  ]);
  expect(items.map((i) => [i.title, i.source])).toEqual([["New", "B"], ["Old", "A"]]);
});

test("only known countries and wars reach Google", () => {
  expect(feedFor(new URLSearchParams("country=PT"))?.key).toBe("country:PT:local");
  expect(feedFor(new URLSearchParams("country=ZZ"))).toBeNull();
  expect(feedFor(new URLSearchParams("country=pt"))).toBeNull();
  expect(feedFor(new URLSearchParams("conflict=ukraine"))?.url).toContain("when%3A3d");
  expect(feedFor(new URLSearchParams("conflict=nowhere"))).toBeNull();
  expect(feedFor(new URLSearchParams("q=anything"))).toBeNull();
  expect(feedFor(new URLSearchParams("cable=2africa"))?.key).toBe("cable:2africa");
  expect(feedFor(new URLSearchParams("cable=bad%20id%22"))).toBeNull();
});

test("caches each feed, serves the last copy after a failure, and asks for a session", async () => {
  let now = new Date("2026-11-11T12:00:00Z");
  let calls = 0;
  let fail = false;
  const handler = createFeedHandler({
    getUser: user,
    now: () => now,
    load: async () => {
      calls++;
      if (fail) throw new Error("down");
      return [raw("Headline - Outlet", "2026-11-11T11:00:00.000Z")];
    },
  });
  const get = () => handler(new Request("http://x/api/news/feed?country=PT"));

  const first = await (await get()).json();
  expect(first.items[0]).toMatchObject({ title: "Headline", source: "Outlet" });
  await get();
  expect(calls).toBe(1);

  now = new Date(now.getTime() + 16 * 60_000);
  fail = true;
  const stale = await (await get()).json();
  expect(calls).toBe(2);
  expect(stale.stale).toBe(true);
  expect(stale.items).toHaveLength(1);

  const anonymous = createFeedHandler({ getUser: async () => null, load: async () => [] });
  expect((await anonymous(new Request("http://x/api/news/feed?country=PT"))).status).toBe(401);
  expect((await handler(new Request("http://x/api/news/feed?country=XX"))).status).toBe(400);
});
