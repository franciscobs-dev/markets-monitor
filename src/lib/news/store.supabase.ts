import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "../supabase/admin";
import type { NewsStore, SourceState } from "./store";
import type { NewsItem } from "./types";

type Row = {
  id: string; url: string; title: string; source: string; published_at: string; fetched_at: string;
  regions: string[]; asset_classes: string[]; instrument_ids: string[];
};

const iso = (value: string) => new Date(value).toISOString();
const fromRow = (r: Row): NewsItem => ({
  id: r.id, url: r.url, title: r.title, source: r.source,
  publishedAt: iso(r.published_at), fetchedAt: iso(r.fetched_at),
  regions: r.regions as NewsItem["regions"], assetClasses: r.asset_classes as NewsItem["assetClasses"], instrumentIds: r.instrument_ids,
});

/** Store backed by `news_items` and `news_sources`, through the service role. */
export function createSupabaseNewsStore(client: SupabaseClient = createAdminClient()): NewsStore {
  const check = (action: string, error: { message: string } | null) => {
    if (error) throw new Error(`news store: ${action} failed: ${error.message}`);
  };

  return {
    async getSourceStates() {
      const { data, error } = await client.from("news_sources").select("source_id, fetched_at, failed_at, item_count");
      check("read sources", error);
      const states = new Map<string, SourceState>();
      for (const row of data ?? []) {
        states.set(row.source_id, {
          fetchedAt: row.fetched_at ? new Date(row.fetched_at) : null,
          failedAt: row.failed_at ? new Date(row.failed_at) : null,
          itemCount: row.item_count,
        });
      }
      return states;
    },

    async markFetched(sourceId, at, itemCount) {
      const { error } = await client.from("news_sources").upsert({ source_id: sourceId, fetched_at: at.toISOString(), item_count: itemCount });
      check("mark fetched", error);
    },

    async markFailed(sourceId, at) {
      const { error } = await client.from("news_sources").upsert({ source_id: sourceId, failed_at: at.toISOString() });
      check("mark failed", error);
    },

    async upsertItems(items) {
      if (items.length === 0) return;
      const rows: Row[] = items.map((i) => ({
        id: i.id, url: i.url, title: i.title, source: i.source, published_at: i.publishedAt, fetched_at: i.fetchedAt,
        regions: i.regions, asset_classes: i.assetClasses, instrument_ids: i.instrumentIds,
      }));
      const { error } = await client.from("news_items").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
      check("write items", error);
    },

    async deleteOlderThan(at) {
      const { error } = await client.from("news_items").delete().lt("published_at", at.toISOString());
      check("delete old items", error);
    },

    async listItems({ since, limit, region, assetClass, instrument }) {
      let query = client
        .from("news_items")
        .select("id, url, title, source, published_at, fetched_at, regions, asset_classes, instrument_ids")
        .gte("published_at", since.toISOString());
      if (region) query = query.contains("regions", [region]);
      if (assetClass) query = query.contains("asset_classes", [assetClass]);
      if (instrument) query = query.contains("instrument_ids", [instrument]);
      const { data, error } = await query.order("published_at", { ascending: false }).limit(limit);
      check("read items", error);
      return (data ?? []).map((r) => fromRow(r as Row));
    },
  };
}
