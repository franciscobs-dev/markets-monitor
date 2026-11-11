import { parseEonet, parseUsgs } from "./parse";
import { GeoSourceError } from "./types";

const NOW = new Date("2026-11-11T12:00:00Z");
const hoursAgo = (h: number) => NOW.getTime() - h * 3_600_000;
const SINCE = new Date(hoursAgo(24));

const quake = (id: string, mag: number, timeMs: number, coords: unknown[] = [-69.17, -22.54, 91]) => ({
  type: "Feature", id,
  properties: { mag, time: timeMs, title: `M ${mag} - Somewhere`, url: `https://earthquake.usgs.gov/earthquakes/eventpage/${id}` },
  geometry: { type: "Point", coordinates: coords },
});

test("USGS: keeps quakes in the window, strongest first, with a rounded magnitude", () => {
  const body = JSON.stringify({ features: [quake("a", 4.61, hoursAgo(2)), quake("b", 6.2, hoursAgo(10)), quake("old", 7, hoursAgo(30))] });
  const events = parseUsgs(body, SINCE);
  expect(events.map((e) => e.id)).toEqual(["usgs:b", "usgs:a"]);
  expect(events[1]).toMatchObject({ layer: "quakes", magnitude: 4.6, lat: -22.54, lon: -69.17, at: new Date(hoursAgo(2)).toISOString() });
});

test("USGS: skips features with bad coordinates or missing fields, and keeps only https links", () => {
  const bad = { ...quake("c", 5, hoursAgo(1)), properties: { mag: 5, time: hoursAgo(1), url: "javascript:alert(1)" } };
  const body = JSON.stringify({ features: [quake("x", 5, hoursAgo(1), [200, 10]), quake("y", Number.NaN, hoursAgo(1)), bad] });
  const events = parseUsgs(body, SINCE);
  expect(events.map((e) => e.id)).toEqual(["usgs:c"]);
  expect(events[0].url).toBe("https://earthquake.usgs.gov/");
});

test("USGS: unreadable or unexpected bodies are source errors", () => {
  expect(() => parseUsgs("<html>", SINCE)).toThrow(GeoSourceError);
  expect(() => parseUsgs("{}", SINCE)).toThrow(GeoSourceError);
});

test("EONET: keeps market-relevant categories at their latest point", () => {
  const body = JSON.stringify({
    events: [
      {
        id: "E1", title: "Tropical Cyclone 03S", link: "https://eonet.gsfc.nasa.gov/api/v3/events/E1",
        categories: [{ id: "severeStorms" }], sources: [{ url: "https://www.metoc.navy.mil/x" }],
        geometry: [
          { date: new Date(hoursAgo(12)).toISOString(), type: "Point", coordinates: [52.6, -13.5] },
          { date: new Date(hoursAgo(3)).toISOString(), type: "Point", coordinates: [50.5, -11.3] },
        ],
      },
      { id: "E2", title: "Iceberg A23", categories: [{ id: "seaLakeIce" }], geometry: [{ date: new Date(hoursAgo(1)).toISOString(), type: "Point", coordinates: [0, -60] }] },
      { id: "E3", title: "Old fire", categories: [{ id: "wildfires" }], geometry: [{ date: new Date(hoursAgo(50)).toISOString(), type: "Point", coordinates: [10, 10] }] },
      { id: "E4", title: "Polygon flood", categories: [{ id: "floods" }], geometry: [{ date: new Date(hoursAgo(1)).toISOString(), type: "Polygon", coordinates: [] }] },
    ],
  });
  const events = parseEonet(body, SINCE);
  expect(events).toEqual([{
    id: "eonet:E1", layer: "natural", title: "Tropical Cyclone 03S", lon: 50.5, lat: -11.3,
    at: new Date(hoursAgo(3)).toISOString(), url: "https://www.metoc.navy.mil/x", category: "severeStorms",
  }]);
});
