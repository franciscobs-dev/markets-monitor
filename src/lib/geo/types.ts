/** Live map layers, read through /api/geo. "fighting" needs GDELT_API_KEY. */
export const LIVE_LAYERS = ["quakes", "natural", "fighting"] as const;
export type LiveLayer = (typeof LIVE_LAYERS)[number];

/** Every layer the map can show. The first is the existing choropleth. */
export const MAP_LAYERS = ["performance", "conflicts", "chokepoints", "cables", ...LIVE_LAYERS] as const;
export type MapLayer = (typeof MAP_LAYERS)[number];

export const TIME_RANGES = ["24h", "7d", "30d"] as const;
export type TimeRange = (typeof TIME_RANGES)[number];
export const RANGE_DAYS: Record<TimeRange, number> = { "24h": 1, "7d": 7, "30d": 30 };

export const NATURAL_CATEGORIES = ["severeStorms", "wildfires", "volcanoes", "floods", "drought", "landslides"] as const;
export type NaturalCategory = (typeof NATURAL_CATEGORIES)[number];

/** One dot on the map. */
export type GeoEvent = {
  id: string;
  layer: LiveLayer;
  title: string;
  lat: number;
  lon: number;
  /** When it happened (quakes) or was last observed (natural events). */
  at: string;
  url: string;
  /** Richter-type magnitude, quakes only. */
  magnitude?: number;
  category?: NaturalCategory;
  /** Reported deaths, fighting only. */
  fatalities?: number;
  /** "Town, Country", fighting only. */
  place?: string;
};

export class GeoSourceError extends Error {}
