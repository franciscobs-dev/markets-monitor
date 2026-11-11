// @vitest-environment node
import { createGeoHandler, GEO_RETRY_MS, GEO_TTL_MS, type GeoApiDeps } from "@/lib/api/geo";
import type { GeoEvent } from "@/lib/geo/types";

let clock = new Date("2026-11-11T12:00:00Z").getTime();
const event = (id: string): GeoEvent => ({ id, layer: "quakes", title: id, lat: 0, lon: 0, at: new Date(clock).toISOString(), url: "https://usgs.test/" });

function setup(overrides: Partial<GeoApiDeps> = {}) {
  const loads: string[] = [];
  let fail = false;
  const handler = createGeoHandler({
    getUser: async () => ({ id: "u" }),
    load: async (layer, range) => {
      loads.push(`${layer}:${range}`);
      if (fail) throw new Error("down");
      return [event(`${layer}-${loads.length}`)];
    },
    now: () => new Date(clock),
    ...overrides,
  });
  return { handler, loads, setFail: (v: boolean) => (fail = v) };
}
const get = (q: string) => new Request(`http://localhost/api/geo${q}`);
beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

test("401 without a session, and nothing is loaded", async () => {
  const { handler, loads } = setup({ getUser: async () => null });
  expect((await handler(get("?layer=quakes"))).status).toBe(401);
  expect(loads).toEqual([]);
});

test("400 for an unknown layer or range", async () => {
  const { handler } = setup();
  expect((await handler(get("?layer=missiles"))).status).toBe(400);
  expect((await handler(get("?layer=quakes&range=1y"))).status).toBe(400);
});

test("serves points and caches them per layer and range for the TTL", async () => {
  const { handler, loads } = setup();
  const first = await (await handler(get("?layer=quakes&range=24h"))).json();
  expect(first).toMatchObject({ events: [{ id: "quakes-1" }], stale: false });
  await handler(get("?layer=quakes&range=24h"));
  await handler(get("?layer=natural&range=24h"));
  expect(loads).toEqual(["quakes:24h", "natural:24h"]);

  clock += GEO_TTL_MS;
  await handler(get("?layer=quakes&range=24h"));
  expect(loads).toEqual(["quakes:24h", "natural:24h", "quakes:24h"]);
});

test("a failed refresh keeps serving the last good copy, marked stale, and rests before retrying", async () => {
  const { handler, loads, setFail } = setup();
  await handler(get("?layer=quakes"));
  clock += GEO_TTL_MS;
  setFail(true);
  const body = await (await handler(get("?layer=quakes"))).json();
  expect(body).toMatchObject({ events: [{ id: "quakes-1" }], stale: true });

  clock += GEO_RETRY_MS - 1;
  await handler(get("?layer=quakes"));
  expect(loads).toHaveLength(2);
});

test("502 when the source has never answered", async () => {
  const { handler, setFail } = setup();
  setFail(true);
  expect((await handler(get("?layer=natural"))).status).toBe(502);
});
