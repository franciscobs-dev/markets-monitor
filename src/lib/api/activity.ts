import type { CountryActivity } from "../geo/gdelt-cloud";

/** The day's activity is read from GDELT Cloud at most this often (it is billed per query). */
export const ACTIVITY_TTL_MS = 60 * 60_000;
export const ACTIVITY_RETRY_MS = 5 * 60_000;

export type ActivityApiDeps = {
  getUser: () => Promise<{ id: string } | null>;
  /** Null when GDELT Cloud is not configured. */
  load: ((date: string) => Promise<Record<string, CountryActivity>>) | null;
  now?: () => Date;
};

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/**
 * GET /api/geo/activity: today's (UTC) GDELT Cloud activity per country —
 * event and story counts and the most significant events. Answers
 * { configured: false } when no key is set.
 */
export function createActivityHandler(deps: ActivityApiDeps) {
  const now = deps.now ?? (() => new Date());
  let entry: { date: string; countries: Record<string, CountryActivity>; fetchedAt: Date } | null = null;
  let failedAt: Date | null = null;
  let pending: Promise<void> | undefined;

  return async (): Promise<Response> => {
    try {
      if (!(await deps.getUser())) return json({ error: "unauthorized" }, 401);
      const load = deps.load;
      if (!load) return json({ configured: false });

      const at = now();
      const date = at.toISOString().slice(0, 10);
      const fresh = entry && entry.date === date && at.getTime() - entry.fetchedAt.getTime() < ACTIVITY_TTL_MS;
      const resting = failedAt && at.getTime() - failedAt.getTime() < ACTIVITY_RETRY_MS;
      if (!fresh && !resting) {
        await (pending ??= load(date)
          .then((countries) => { entry = { date, countries, fetchedAt: now() }; failedAt = null; })
          .catch((error) => { console.error("[activity] failed", error); failedAt = now(); })
          .finally(() => { pending = undefined; }));
      }
      if (!entry) return json({ error: "source unavailable" }, 502);
      return json({ configured: true, date: entry.date, countries: entry.countries, fetchedAt: entry.fetchedAt.toISOString() });
    } catch (error) {
      console.error("[api] activity failed", error);
      return json({ error: "internal" }, 500);
    }
  };
}
