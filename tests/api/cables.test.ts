import { createCablesHandler } from "@/lib/api/cables";
import { parseCables } from "@/lib/geo/cables";

test("keeps id, name, colour and line geometry, with rounded coordinates", () => {
  const out = parseCables({
    type: "FeatureCollection",
    features: [
      { type: "Feature", properties: { id: "2africa", name: "2Africa", color: "#939597" },
        geometry: { type: "MultiLineString", coordinates: [[[-11.947793, 58.056182], [12.123456, 1.5]]] } },
      { type: "Feature", properties: { id: "x", name: "Bad colour", color: "red" }, geometry: { type: "LineString", coordinates: [[0, 0], [1, 1]] } },
      { type: "Feature", properties: { id: "pt", name: "Point" }, geometry: { type: "Point", coordinates: [0, 0] } },
      { type: "Feature", properties: { name: "No id" }, geometry: { type: "LineString", coordinates: [[0, 0], [1, 1]] } },
    ],
  });
  expect(out.features).toHaveLength(2);
  expect(out.features[0]).toEqual({
    type: "Feature", properties: { id: "2africa", name: "2Africa", color: "#939597" },
    geometry: { type: "MultiLineString", coordinates: [[[-11.948, 58.056], [12.123, 1.5]]] },
  });
  expect(out.features[1].properties?.color).toBe("#4aa3df");
  expect(() => parseCables({ type: "FeatureCollection", features: [] })).toThrow();
});

test("reads the cable map once a day and asks for a session", async () => {
  let calls = 0;
  const data = { type: "FeatureCollection" as const, features: [] };
  const handler = createCablesHandler({ getUser: async () => ({ id: "u" }), load: async () => { calls++; return data; } });
  expect((await handler()).status).toBe(200);
  await handler();
  expect(calls).toBe(1);
  const anonymous = createCablesHandler({ getUser: async () => null, load: async () => data });
  expect((await anonymous()).status).toBe(401);
});
