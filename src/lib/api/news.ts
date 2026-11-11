import { clusterItems } from "../news/cluster";
import type { NewsQuery, SourceState } from "../news/store";
import { REGIONS, type NewsItem, type NewsSource, type Region } from "../news/types";
import { ASSET_CLASSES, type AssetClass } from "../market/types";

/** A headline counts as breaking news for this long after publication. */
export const BREAKING_MINUTES = 30;
const DEFAULT_LIMIT = 40;
const MAX_LIMIT = 100;
/** Window of the latest view (matches what is kept). */
const LATEST_WINDOW_HOURS = 48;
/** Window of the hottest view: stories of the last day. */
const HOT_WINDOW_HOURS = 24;
/** Headlines read for clustering the hottest view (after filters). */
const HOT_READ_LIMIT = 1000;
/** The request waits at most this long for fresh headlines, then serves what is stored. */
export const REFRESH_WAIT_MS = 12_000;

export type NewsView = {
  id: string;
  title: string;
  url: string;
  source: string;
  publishedAt: string;
  regions: Region[];
  assetClasses: AssetClass[];
  instrumentIds: string[];
  breaking: boolean;
  /** Distinct sources covering the story (1 in the latest view). */
  sourceCount: number;
  sources: string[];
};

export type SourceStatus = { id: string; name: string; ok: boolean; fetchedAt: string | null };

export type NewsApiDeps = {
  getUser: () => Promise<{ id: string } | null>;
  refresh: () => Promise<void>;
  listItems: (query: NewsQuery) => Promise<NewsItem[]>;
  getSourceStates: () => Promise<Map<string, SourceState>>;
  sources: NewsSource[];
  now?: () => Date;
};

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/** GET /api/news: headlines, newest first or grouped by story ("hot"), with optional filters. */
export function createNewsHandler(deps: NewsApiDeps) {
  const now = deps.now ?? (() => new Date());

  return async (request: Request): Promise<Response> => {
    try {
      if (!(await deps.getUser())) return json({ error: "unauthorized" }, 401);
      const params = new URL(request.url).searchParams;

      const view = params.get("view") ?? "latest";
      if (view !== "latest" && view !== "hot") return json({ error: "invalid view" }, 400);
      const region = params.get("region");
      if (region !== null && !REGIONS.includes(region as Region)) return json({ error: "invalid region" }, 400);
      const assetClass = params.get("class");
      if (assetClass !== null && !ASSET_CLASSES.includes(assetClass as AssetClass)) return json({ error: "invalid class" }, 400);
      const instrument = params.get("instrument")?.trim().toLowerCase() || null;
      const limitParam = params.get("limit");
      const limit = limitParam === null ? DEFAULT_LIMIT : Number(limitParam);
      if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) return json({ error: "invalid limit" }, 400);

      // A failed or slow refresh still lets the stored headlines be served.
      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        deps.refresh().catch((error) => console.error("[news] refresh failed", error)),
        new Promise<void>((resolve) => { timer = setTimeout(resolve, REFRESH_WAIT_MS); }),
      ]);
      clearTimeout(timer);

      const at = now();
      const hot = view === "hot";
      // Filters run in the store, before the limit, so older matching headlines are not cut off.
      const matching = await deps.listItems({
        since: new Date(at.getTime() - (hot ? HOT_WINDOW_HOURS : LATEST_WINDOW_HOURS) * 3_600_000),
        limit: hot ? HOT_READ_LIMIT : limit,
        region: (region as Region | null) ?? undefined,
        assetClass: (assetClass as AssetClass | null) ?? undefined,
        instrument: instrument ?? undefined,
      });

      const toView = (item: NewsItem, sources: string[]): NewsView => ({
        id: item.id,
        title: item.title,
        url: item.url,
        source: item.source,
        publishedAt: item.publishedAt,
        regions: item.regions,
        assetClasses: item.assetClasses,
        instrumentIds: item.instrumentIds,
        breaking: at.getTime() - Date.parse(item.publishedAt) < BREAKING_MINUTES * 60_000,
        sourceCount: sources.length,
        sources,
      });

      const items =
        hot
          ? clusterItems(matching, at).slice(0, limit).map((c) => toView(c.lead, c.sources))
          : [...matching]
              .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
              .slice(0, limit)
              .map((item) => toView(item, [item.source]));

      const states = await deps.getSourceStates();
      const sources: SourceStatus[] = deps.sources.map((source) => {
        const state = states.get(source.id);
        const failedLast = Boolean(state?.failedAt && (!state.fetchedAt || state.failedAt > state.fetchedAt));
        return { id: source.id, name: source.name, ok: !failedLast, fetchedAt: state?.fetchedAt?.toISOString() ?? null };
      });

      return json({ items, sources });
    } catch (error) {
      console.error("[api] news failed", error);
      return json({ error: "internal" }, 500);
    }
  };
}
