import type { Feature, FeatureCollection, Geometry } from "geojson";
import { GeoSourceError } from "./types";

/**
 * Submarine cables from TeleGeography's Submarine Cable Map
 * (submarinecablemap.com, CC BY-NC-SA 3.0, personal use with attribution).
 */
export const CABLES_URL = "https://www.submarinecablemap.com/api/v3/cable/cable-geo.json";
export const cablePageUrl = (id: string) => `https://www.submarinecablemap.com/submarine-cable/${encodeURIComponent(id)}`;

const TIMEOUT_MS = 20_000;
const MAX_BYTES = 10 * 1024 * 1024;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null;
const round = (n: unknown) => (typeof n === "number" ? Math.round(n * 1000) / 1000 : n);

/** Rounds every coordinate to ~100 m, which is plenty for a world map and halves the payload. */
function roundCoords(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  if (value.length >= 2 && typeof value[0] === "number") return value.map(round);
  return value.map(roundCoords);
}

/** Keeps each cable's id, name, colour and line geometry. */
export function parseCables(doc: unknown): FeatureCollection {
  if (!isObj(doc) || !Array.isArray(doc.features)) throw new GeoSourceError("cables: not a feature collection");
  const features: Feature[] = [];
  for (const f of doc.features) {
    if (!isObj(f) || !isObj(f.geometry) || !isObj(f.properties)) continue;
    const type = f.geometry.type;
    if (type !== "LineString" && type !== "MultiLineString") continue;
    const id = typeof f.properties.id === "string" ? f.properties.id : "";
    const name = typeof f.properties.name === "string" ? f.properties.name : "";
    const color = typeof f.properties.color === "string" && /^#[0-9a-f]{6}$/i.test(f.properties.color) ? f.properties.color : "#4aa3df";
    if (!id || !name) continue;
    features.push({
      type: "Feature",
      properties: { id, name, color },
      geometry: { type, coordinates: roundCoords(f.geometry.coordinates) } as Geometry,
    });
  }
  if (features.length === 0) throw new GeoSourceError("cables: no cables in response");
  return { type: "FeatureCollection", features };
}

export async function fetchCables(fetchFn: typeof fetch = fetch): Promise<FeatureCollection> {
  let body: string;
  try {
    const response = await fetchFn(CABLES_URL, {
      headers: { accept: "application/json", "user-agent": "MarketsMonitor/1.0" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) throw new GeoSourceError(`cables: HTTP ${response.status}`);
    body = await response.text();
    if (body.length > MAX_BYTES) throw new GeoSourceError("cables: response too large");
  } catch (cause) {
    if (cause instanceof GeoSourceError) throw cause;
    throw new GeoSourceError(`cables: request failed: ${cause instanceof Error ? cause.message : String(cause)}`);
  }
  try {
    return parseCables(JSON.parse(body));
  } catch (cause) {
    if (cause instanceof GeoSourceError) throw cause;
    throw new GeoSourceError("cables: invalid JSON");
  }
}
