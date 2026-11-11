import { GeoSourceError, NATURAL_CATEGORIES, type GeoEvent, type NaturalCategory } from "./types";

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const validPoint = (lon: unknown, lat: unknown): [number, number] | null =>
  isNum(lon) && isNum(lat) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lon, lat] : null;

function readJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    throw new GeoSourceError("unreadable JSON");
  }
}

/** USGS summary feed (GeoJSON). Keeps quakes at or after `since`, strongest first. */
export function parseUsgs(body: string, since: Date): GeoEvent[] {
  const data = readJson(body) as { features?: unknown };
  if (!Array.isArray(data.features)) throw new GeoSourceError("USGS: no features");
  const events: GeoEvent[] = [];
  for (const f of data.features as { id?: unknown; properties?: Record<string, unknown>; geometry?: { coordinates?: unknown[] } }[]) {
    const p = f.properties ?? {};
    const point = validPoint(f.geometry?.coordinates?.[0], f.geometry?.coordinates?.[1]);
    if (!point || typeof f.id !== "string" || !isNum(p.time) || !isNum(p.mag)) continue;
    if (p.time < since.getTime()) continue;
    events.push({
      id: `usgs:${f.id}`,
      layer: "quakes",
      title: typeof p.title === "string" ? p.title : `M ${p.mag}`,
      lon: point[0],
      lat: point[1],
      at: new Date(p.time).toISOString(),
      url: typeof p.url === "string" && p.url.startsWith("https://") ? p.url : "https://earthquake.usgs.gov/",
      magnitude: Math.round(p.mag * 10) / 10,
    });
  }
  return events.sort((a, b) => (b.magnitude ?? 0) - (a.magnitude ?? 0));
}

/** NASA EONET v3 events. Keeps the categories that matter for markets, at their latest position. */
export function parseEonet(body: string, since: Date): GeoEvent[] {
  const data = readJson(body) as { events?: unknown };
  if (!Array.isArray(data.events)) throw new GeoSourceError("EONET: no events");
  const events: GeoEvent[] = [];
  for (const e of data.events as {
    id?: unknown; title?: unknown; link?: unknown;
    categories?: { id?: unknown }[]; sources?: { url?: unknown }[];
    geometry?: { date?: unknown; type?: unknown; coordinates?: unknown[] }[];
  }[]) {
    const category = e.categories?.map((c) => c.id).find((c): c is NaturalCategory => NATURAL_CATEGORIES.includes(c as NaturalCategory));
    if (!category || typeof e.id !== "string" || typeof e.title !== "string") continue;
    const points = (e.geometry ?? []).filter((g) => g.type === "Point" && typeof g.date === "string");
    const last = points.reduce<(typeof points)[number] | undefined>((a, g) => (!a || String(g.date) > String(a.date) ? g : a), undefined);
    const point = last && validPoint(last.coordinates?.[0], last.coordinates?.[1]);
    if (!last || !point) continue;
    const at = Date.parse(String(last.date));
    if (!Number.isFinite(at) || at < since.getTime()) continue;
    const source = e.sources?.map((s) => s.url).find((u): u is string => typeof u === "string" && u.startsWith("https://"));
    events.push({
      id: `eonet:${e.id}`,
      layer: "natural",
      title: e.title,
      lon: point[0],
      lat: point[1],
      at: new Date(at).toISOString(),
      url: source ?? (typeof e.link === "string" ? e.link : "https://eonet.gsfc.nasa.gov/"),
      category,
    });
  }
  return events.sort((a, b) => b.at.localeCompare(a.at));
}
