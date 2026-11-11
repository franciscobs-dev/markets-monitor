import { createHash } from "node:crypto";
import type { NewsStore } from "./store";
import { tag } from "./tagger";
import { NewsSourceError, type NewsItem, type NewsSource, type RawItem } from "./types";

/** A source is read again only after this long. */
export const NEWS_REFRESH_SECONDS = 5 * 60;
/** After a failure, a source waits this long before it is tried again. */
export const NEWS_FAILURE_COOLDOWN_SECONDS = 5 * 60;
/** Headlines older than this are deleted. */
export const NEWS_RETENTION_HOURS = 48;

export type NewsCollectorDeps = {
  store: NewsStore;
  sources: NewsSource[];
  fetchSource: (source: NewsSource, now: Date) => Promise<RawItem[]>;
  now?: () => Date;
};

export const newsId = (url: string) => createHash("sha1").update(url).digest("hex");

/**
 * Reads the news sources that are due, on demand. Sources are independent: one
 * failing is recorded and skipped for a while, and the rest carry on.
 */
export function createNewsCollector(deps: NewsCollectorDeps) {
  const now = deps.now ?? (() => new Date());
  let running: Promise<void> | null = null;

  async function readSource(source: NewsSource, at: Date) {
    try {
      const raw = await deps.fetchSource(source, at);
      const items: NewsItem[] = raw.map((item) => ({ ...item, id: newsId(item.url), fetchedAt: at.toISOString(), ...tagged(item.title) }));
      await deps.store.upsertItems(items);
      await deps.store.markFetched(source.id, at, items.length);
    } catch (error) {
      if (!(error instanceof NewsSourceError)) console.error(`[news] ${source.id} failed unexpectedly`, error);
      await deps.store.markFailed(source.id, at);
    }
  }

  const tagged = (title: string) => {
    const { regions, assetClasses, instrumentIds } = tag(title);
    return { regions, assetClasses, instrumentIds };
  };

  async function run() {
    const at = now();
    const states = await deps.store.getSourceStates();
    const elapsed = (when: Date | null | undefined) => (when ? (at.getTime() - when.getTime()) / 1000 : Infinity);
    const due = deps.sources.filter((source) => {
      const state = states.get(source.id);
      return elapsed(state?.fetchedAt) > NEWS_REFRESH_SECONDS && elapsed(state?.failedAt) > NEWS_FAILURE_COOLDOWN_SECONDS;
    });
    if (due.length === 0) return;
    await Promise.all(due.map((source) => readSource(source, at)));
    await deps.store.deleteOlderThan(new Date(at.getTime() - NEWS_RETENTION_HOURS * 3_600_000));
  }

  return {
    /** Reads the sources that are due. Concurrent calls share the refresh in progress. */
    refresh(): Promise<void> {
      running ??= run()
        .catch((error) => console.error("[news] refresh failed", error))
        .finally(() => {
          running = null;
        });
      return running;
    },
  };
}
