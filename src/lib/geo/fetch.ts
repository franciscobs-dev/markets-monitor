import { fetchFighting } from "./gdelt-cloud";
import { parseEonet, parseUsgs } from "./parse";
import { GeoSourceError, RANGE_DAYS, type GeoEvent, type LiveLayer, type TimeRange } from "./types";

const TIMEOUT_MS = 15_000;
/** The month of M4.5+ quakes is about 0.5 MB; anything far larger is refused. */
const MAX_BYTES = 5 * 1024 * 1024;

const USGS_FEED: Record<TimeRange, string> = { "24h": "4.5_day", "7d": "4.5_week", "30d": "4.5_month" };

export function sourceUrl(layer: Exclude<LiveLayer, "fighting">, range: TimeRange): string {
  return layer === "quakes"
    ? `https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${USGS_FEED[range]}.geojson`
    : `https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=${RANGE_DAYS[range]}`;
}

/** Reads one live layer. Any failure becomes a GeoSourceError. */
export async function fetchLayer(layer: LiveLayer, range: TimeRange, fetchFn: typeof fetch = fetch, now: Date = new Date()): Promise<GeoEvent[]> {
  if (layer === "fighting") {
    const key = process.env.GDELT_API_KEY;
    if (!key) throw new GeoSourceError("fighting: GDELT_API_KEY is not set");
    return fetchFighting(key, range, fetchFn, now);
  }
  let body: string;
  try {
    const response = await fetchFn(sourceUrl(layer, range), {
      headers: { accept: "application/json, application/geo+json", "user-agent": "MarketsMonitor/1.0" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) throw new GeoSourceError(`${layer}: HTTP ${response.status}`);
    const declared = Number(response.headers.get("content-length"));
    if (Number.isFinite(declared) && declared > MAX_BYTES) throw new GeoSourceError(`${layer}: response too large`);
    body = await response.text();
    if (body.length > MAX_BYTES) throw new GeoSourceError(`${layer}: response too large`);
  } catch (cause) {
    if (cause instanceof GeoSourceError) throw cause;
    throw new GeoSourceError(`${layer}: request failed: ${cause instanceof Error ? cause.message : String(cause)}`);
  }
  const since = new Date(now.getTime() - RANGE_DAYS[range] * 86_400_000);
  return layer === "quakes" ? parseUsgs(body, since) : parseEonet(body, since);
}
