import { WAR_ZONES } from "../geo/static";
import { countryFeedUrl, isCountryCode, searchUrl, splitOutlet } from "../news/google";
import type { RawItem } from "../news/types";

/** Each feed is read from Google News at most this often. */
export const FEED_TTL_MS = 15 * 60_000;
/** After a failure the feed is left alone for this long. */
export const FEED_RETRY_MS = 2 * 60_000;
/** Most feeds kept in memory at once; the least recently used goes first. */
const MAX_ENTRIES = 300;
const MAX_ITEMS = 40;

export type FeedItem = { url: string; title: string; source: string; publishedAt: string };

export type FeedApiDeps = {
  getUser: () => Promise<{ id: string } | null>;
  /** Reads one RSS feed. */
  load: (url: string) => Promise<RawItem[]>;
  now?: () => Date;
};

type Entry = { items: FeedItem[]; fetchedAt: Date | null; failedAt: Date | null; pending?: Promise<void> };

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/** Google's titles end in " - Outlet": the outlet becomes the source, newest first, duplicates dropped. */
export function toFeedItems(raw: RawItem[]): FeedItem[] {
  const seen = new Set<string>();
  return raw
    .map((item) => {
      const { title, outlet } = splitOutlet(item.title);
      return { url: item.url, title, source: outlet ?? item.source, publishedAt: item.publishedAt };
    })
    .filter((item) => {
      const key = item.title.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, MAX_ITEMS);
}

/** The feed a request asks for, or null. Only known countries and conflicts: no free-text queries reach Google. */
export function feedFor(params: URLSearchParams): { key: string; url: string } | null {
  const country = params.get("country");
  const conflict = params.get("conflict");
  if (country !== null) {
    if (!isCountryCode(country)) return null;
    const mode = params.get("mode") === "about" ? "about" : "local";
    return { key: `country:${country}:${mode}`, url: countryFeedUrl(country, mode) };
  }
  if (conflict !== null) {
    const zone = WAR_ZONES.find((z) => z.id === conflict);
    return zone ? { key: `conflict:${zone.id}`, url: searchUrl(zone.query, 3) } : null;
  }
  const cable = params.get("cable");
  if (cable !== null) {
    // Cable ids are slugs ("2africa", "sea-me-we-6"): letters, digits and dashes only.
    if (!/^[a-z0-9][a-z0-9-]{1,79}$/.test(cable)) return null;
    const words = cable.replace(/-/g, " ").replace(/\b(cable|system|submarine)\b/g, "").trim();
    return { key: `cable:${cable}`, url: searchUrl(`${words} (subsea OR submarine) cable`, 30) };
  }
  return null;
}

/**
 * GET /api/news/feed?country=PT[&mode=local|about], ?conflict=<id> or ?cable=<id>:
 * headlines for one country or one war, read from Google News and cached in
 * memory. A failed refresh still serves the last good copy.
 */
export function createFeedHandler(deps: FeedApiDeps) {
  const now = deps.now ?? (() => new Date());
  const cache = new Map<string, Entry>();

  const refresh = (key: string, url: string, entry: Entry) =>
    (entry.pending ??= deps.load(url)
      .then((raw) => { entry.items = toFeedItems(raw); entry.fetchedAt = now(); entry.failedAt = null; })
      .catch((error) => { console.error(`[feed] ${key} failed`, error); entry.failedAt = now(); })
      .finally(() => { entry.pending = undefined; }));

  return async (request: Request): Promise<Response> => {
    try {
      if (!(await deps.getUser())) return json({ error: "unauthorized" }, 401);
      const feed = feedFor(new URL(request.url).searchParams);
      if (!feed) return json({ error: "invalid feed" }, 400);

      let entry = cache.get(feed.key);
      if (entry) cache.delete(feed.key);
      else entry = { items: [], fetchedAt: null, failedAt: null };
      cache.set(feed.key, entry);
      if (cache.size > MAX_ENTRIES) cache.delete(cache.keys().next().value!);

      const at = now().getTime();
      const fresh = entry.fetchedAt && at - entry.fetchedAt.getTime() < FEED_TTL_MS;
      const resting = entry.failedAt && at - entry.failedAt.getTime() < FEED_RETRY_MS;
      if (!fresh && !resting) await refresh(feed.key, feed.url, entry);

      if (!entry.fetchedAt) return json({ error: "source unavailable" }, 502);
      const stale = Boolean(entry.failedAt && entry.failedAt > entry.fetchedAt);
      return json({ items: entry.items, fetchedAt: entry.fetchedAt.toISOString(), stale });
    } catch (error) {
      console.error("[api] feed failed", error);
      return json({ error: "internal" }, 500);
    }
  };
}
