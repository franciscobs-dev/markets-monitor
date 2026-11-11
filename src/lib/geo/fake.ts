import type { GeoEvent, LiveLayer, TimeRange } from "./types";

/** Deterministic points for end-to-end tests (MARKET_PROVIDER=fake). */
export async function loadFakeLayer(layer: LiveLayer, _range: TimeRange, now: Date = new Date()): Promise<GeoEvent[]> {
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000).toISOString();
  if (layer === "fighting") {
    return [
      { id: "fake:f1", layer, title: "Test clash near the front", lat: 48.1, lon: 37.7, at: hoursAgo(5), url: "https://example.com/", fatalities: 2, place: "Test Town, Ukraine" },
    ];
  }
  return layer === "quakes"
    ? [
        { id: "fake:q1", layer, title: "M 6.1 - Test Trench, Chile", lat: -22.5, lon: -69.2, at: hoursAgo(3), url: "https://earthquake.usgs.gov/", magnitude: 6.1 },
        { id: "fake:q2", layer, title: "M 4.8 - Test Island, Japan", lat: 36.1, lon: 141.2, at: hoursAgo(20), url: "https://earthquake.usgs.gov/", magnitude: 4.8 },
      ]
    : [
        { id: "fake:n1", layer, title: "Tropical Cyclone Test", lat: -13.5, lon: 52.6, at: hoursAgo(6), url: "https://eonet.gsfc.nasa.gov/", category: "severeStorms" },
      ];
}
