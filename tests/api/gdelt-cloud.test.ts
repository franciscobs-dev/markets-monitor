import { createActivityHandler } from "@/lib/api/activity";
import { checkChannel, createLiveHandler, parseLivePage } from "@/lib/api/live";
import { parseCountries, parseFighting } from "@/lib/geo/gdelt-cloud";
import { TV_CHANNELS } from "@/lib/live/channels";

const now = new Date("2026-11-11T13:00:00Z");

test("countries: counts per ISO-2 country and the day's top events, de-duplicated", () => {
  const out = parseCountries({
    data: [{ iso3: "UKR", events: 31, stories: 420 }, { iso3: "UNK", events: 3, stories: 1 }],
    event_metrics_by_country: [{
      iso3: "UKR",
      maxima: [
        { metric: "significance", value: 0.59, event: { title: "Russia attacks energy grid" } },
        { metric: "magnitude", value: 6, event: { title: "Russia attacks energy grid" } },
        { metric: "confidence", value: 0.98, event: { title: "Missiles fired at Kharkiv" } },
        { metric: "goldstein_scale", value: null, event: null },
      ],
    }],
  });
  expect(Object.keys(out)).toEqual(["UA"]);
  expect(out.UA.events).toBe(31);
  expect(out.UA.top.map((e) => e.title)).toEqual(["Russia attacks energy grid", "Missiles fired at Kharkiv"]);
});

test("fighting: points with coordinates and a web link; others skipped", () => {
  const events = parseFighting({
    data: [
      { id: "conflict_1", title: "Airstrikes in Borno", event_date: "2026-11-11", fatalities: 19,
        geo: { latitude: 12.36, longitude: 14.18, location: "Bulabulutube", country: "Nigeria" },
        top_articles: [{ url: "https://dailypost.ng/a" }] },
      { id: "conflict_2", title: "No place", geo: { latitude: null, longitude: null }, url: "https://x.com" },
      { id: "conflict_3", title: "Bad link", geo: { latitude: 1, longitude: 2 }, url: "javascript:alert(1)" },
    ],
  }, now);
  expect(events).toEqual([{
    id: "gdelt:conflict_1", layer: "fighting", title: "Airstrikes in Borno", lat: 12.36, lon: 14.18,
    at: "2026-11-11T12:00:00.000Z", url: "https://dailypost.ng/a", fatalities: 19, place: "Bulabulutube, Nigeria",
  }]);
  expect(() => parseFighting({ error: "quota" }, now)).toThrow();
});

test("activity: says when GDELT Cloud is not configured, caches for an hour otherwise", async () => {
  const off = createActivityHandler({ getUser: async () => ({ id: "u" }), load: null });
  expect(await (await off()).json()).toEqual({ configured: false });

  let calls = 0;
  let at = now;
  const on = createActivityHandler({
    getUser: async () => ({ id: "u" }),
    now: () => at,
    load: async (date) => { calls++; expect(date).toBe("2026-11-11"); return { UA: { events: 1, stories: 2, top: [] } }; },
  });
  expect((await (await on()).json()).countries.UA.events).toBe(1);
  at = new Date(at.getTime() + 30 * 60_000);
  await on();
  expect(calls).toBe(1);
});

test("live: reads the live video from a channel page, ignoring blocked embeds", () => {
  const page = '<link rel="canonical" href="https://www.youtube.com/watch?v=QB5BNdBFujE">"isLiveNow":true';
  expect(parseLivePage(page)).toEqual({ live: true, videoId: "QB5BNdBFujE" });
  expect(parseLivePage(`${page}"playableInEmbed":false`)).toEqual({ live: false, videoId: null });
  expect(parseLivePage("<html>offline</html>")).toEqual({ live: false, videoId: null });
});

test("live: a failed lookup is null, and the handler checks every channel once per window", async () => {
  expect(await checkChannel("UC", async () => { throw new Error("net"); })).toBeNull();
  let calls = 0;
  const handler = createLiveHandler({ getUser: async () => ({ id: "u" }), now: () => now, check: async () => { calls++; return { live: true, videoId: "abcdefghijk" }; } });
  const body = await (await handler()).json();
  await handler();
  expect(calls).toBe(TV_CHANNELS.length);
  expect(Object.keys(body.channels)).toHaveLength(TV_CHANNELS.length);
});

test("every TV channel id is unique and looks like a YouTube channel id", () => {
  expect(new Set(TV_CHANNELS.map((c) => c.id)).size).toBe(TV_CHANNELS.length);
  expect(new Set(TV_CHANNELS.map((c) => c.channelId)).size).toBe(TV_CHANNELS.length);
  for (const c of TV_CHANNELS) expect(c.channelId).toMatch(/^UC[\w-]{22}$/);
});
