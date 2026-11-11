import type { FeatureCollection } from "geojson";

/** The cable map changes a few times a year: read it at most once a day. */
export const CABLES_TTL_MS = 24 * 60 * 60_000;
export const CABLES_RETRY_MS = 10 * 60_000;

export type CablesApiDeps = {
  getUser: () => Promise<{ id: string } | null>;
  load: () => Promise<FeatureCollection>;
  now?: () => Date;
};

/** GET /api/geo/cables: submarine cables as GeoJSON lines, cached in memory. */
export function createCablesHandler(deps: CablesApiDeps) {
  const now = deps.now ?? (() => new Date());
  let cache: { data: FeatureCollection; fetchedAt: Date } | null = null;
  let failedAt: Date | null = null;
  let pending: Promise<void> | undefined;

  return async (): Promise<Response> => {
    const headers = { "cache-control": "private, max-age=3600" };
    try {
      if (!(await deps.getUser())) return Response.json({ error: "unauthorized" }, { status: 401, headers: { "cache-control": "private, no-store" } });
      const at = now().getTime();
      const fresh = cache && at - cache.fetchedAt.getTime() < CABLES_TTL_MS;
      const resting = failedAt && at - failedAt.getTime() < CABLES_RETRY_MS;
      if (!fresh && !resting) {
        await (pending ??= deps.load()
          .then((data) => { cache = { data, fetchedAt: now() }; failedAt = null; })
          .catch((error) => { console.error("[cables] failed", error); failedAt = now(); })
          .finally(() => { pending = undefined; }));
      }
      if (!cache) return Response.json({ error: "source unavailable" }, { status: 502, headers: { "cache-control": "private, no-store" } });
      return Response.json(cache.data, { headers });
    } catch (error) {
      console.error("[api] cables failed", error);
      return Response.json({ error: "internal" }, { status: 500 });
    }
  };
}
