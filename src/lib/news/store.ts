import type { AssetClass } from "../market/types";
import type { NewsItem, Region } from "./types";

export type NewsQuery = { since: Date; limit: number; region?: Region; assetClass?: AssetClass; instrument?: string };

export type SourceState = { fetchedAt: Date | null; failedAt: Date | null; itemCount: number };

/** Persistence for headlines and for the state of each news source. */
export interface NewsStore {
  getSourceStates(): Promise<Map<string, SourceState>>;
  markFetched(sourceId: string, at: Date, itemCount: number): Promise<void>;
  markFailed(sourceId: string, at: Date): Promise<void>;
  /** Inserts new headlines; one already stored (same id) is left as it is. */
  upsertItems(items: NewsItem[]): Promise<void>;
  deleteOlderThan(at: Date): Promise<void>;
  /** Newest first, filtered before the limit is applied. */
  listItems(query: NewsQuery): Promise<NewsItem[]>;
}

/** In-memory store, used by tests. */
export function createMemoryNewsStore(): NewsStore {
  const states = new Map<string, SourceState>();
  const items = new Map<string, NewsItem>();
  const state = (id: string) => states.get(id) ?? { fetchedAt: null, failedAt: null, itemCount: 0 };

  return {
    async getSourceStates() {
      return new Map(states);
    },
    async markFetched(id, at, itemCount) {
      states.set(id, { ...state(id), fetchedAt: at, itemCount });
    },
    async markFailed(id, at) {
      states.set(id, { ...state(id), failedAt: at });
    },
    async upsertItems(list) {
      for (const item of list) if (!items.has(item.id)) items.set(item.id, item);
    },
    async deleteOlderThan(at) {
      for (const [id, item] of items) if (Date.parse(item.publishedAt) < at.getTime()) items.delete(id);
    },
    async listItems({ since, limit, region, assetClass, instrument }) {
      return [...items.values()]
        .filter(
          (i) =>
            Date.parse(i.publishedAt) >= since.getTime() &&
            (!region || i.regions.includes(region)) &&
            (!assetClass || i.assetClasses.includes(assetClass)) &&
            (!instrument || i.instrumentIds.includes(instrument)),
        )
        .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
        .slice(0, limit);
    },
  };
}
