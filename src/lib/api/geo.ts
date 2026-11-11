import { LIVE_LAYERS, TIME_RANGES, type GeoEvent, type LiveLayer, type TimeRange } from "../geo/types";

/** Each layer and range is read from its source at most this often. */
export const GEO_TTL_MS = 10 * 60_000;
/** GDELT Cloud is paid per query: fighting is read at most every 30 minutes. */
export const FIGHTING_TTL_MS = 30 * 60_000;
/** After a failure, the source is left alone for this long. */
export const GEO_RETRY_MS = 2 * 60_000;

export type GeoApiDeps = {
  getUser: () => Promise<{ id: string } | null>;
  load: (layer: LiveLayer, range: TimeRange) => Promise<GeoEvent[]>;
  now?: () => Date;
};

type Entry = { events: GeoEvent[]; fetchedAt: Date | null; failedAt: Date | null; pending?: Promise<void> };

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/**
 * GET /api/geo?layer=quakes|natural&range=24h|7d|30d: points for one live map
 * layer, cached in memory. A failed refresh still serves the last good copy.
 */
export function createGeoHandler(deps: GeoApiDeps) {
  const now = deps.now ?? (() => new Date());
  const cache = new Map<string, Entry>();

  const refresh = (key: string, entry: Entry, layer: LiveLayer, range: TimeRange) =>
    (entry.pending ??= deps.load(layer, range)
      .then((events) => { entry.events = events; entry.fetchedAt = now(); entry.failedAt = null; })
      .catch((error) => { console.error(`[geo] ${key} failed`, error); entry.failedAt = now(); })
      .finally(() => { entry.pending = undefined; }));

  return async (request: Request): Promise<Response> => {
    try {
      if (!(await deps.getUser())) return json({ error: "unauthorized" }, 401);
      const params = new URL(request.url).searchParams;
      const layer = params.get("layer") as LiveLayer;
      if (!LIVE_LAYERS.includes(layer)) return json({ error: "invalid layer" }, 400);
      const range = (params.get("range") ?? "7d") as TimeRange;
      if (!TIME_RANGES.includes(range)) return json({ error: "invalid range" }, 400);

      const key = `${layer}:${range}`;
      let entry = cache.get(key);
      if (!entry) cache.set(key, (entry = { events: [], fetchedAt: null, failedAt: null }));
      const at = now().getTime();
      const ttl = layer === "fighting" ? FIGHTING_TTL_MS : GEO_TTL_MS;
      const fresh = entry.fetchedAt && at - entry.fetchedAt.getTime() < ttl;
      const resting = entry.failedAt && at - entry.failedAt.getTime() < GEO_RETRY_MS;
      if (!fresh && !resting) await refresh(key, entry, layer, range);

      if (!entry.fetchedAt) return json({ error: "source unavailable" }, 502);
      const failedLast = Boolean(entry.failedAt && entry.failedAt > entry.fetchedAt);
      return json({ events: entry.events, fetchedAt: entry.fetchedAt.toISOString(), stale: failedLast });
    } catch (error) {
      console.error("[api] geo failed", error);
      return json({ error: "internal" }, 500);
    }
  };
}
