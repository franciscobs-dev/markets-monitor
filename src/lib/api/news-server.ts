import "server-only";
import { getUser } from "../auth";
import { createNewsCollector } from "../news/collector";
import { FAKE_NEWS_SOURCES, fetchFakeSource } from "../news/fake";
import { fetchSource } from "../news/fetch";
import { NEWS_SOURCES } from "../news/sources";
import { createSupabaseNewsStore } from "../news/store.supabase";
import { createNewsHandler } from "./news";

function wiring() {
  // End-to-end tests replace every news source with a deterministic one.
  const fake = process.env.MARKET_PROVIDER === "fake";
  if (fake && process.env.NODE_ENV === "production") {
    throw new Error("MARKET_PROVIDER=fake is not allowed in production");
  }
  const store = createSupabaseNewsStore();
  const sources = fake ? FAKE_NEWS_SOURCES : NEWS_SOURCES;
  const collector = createNewsCollector({
    store,
    sources,
    fetchSource: fake ? fetchFakeSource : (source, now) => fetchSource(source, fetch, now),
  });
  return createNewsHandler({
    getUser,
    refresh: () => collector.refresh(),
    listItems: (query) => store.listItems(query),
    getSourceStates: () => store.getSourceStates(),
    sources,
  });
}

let handler: ReturnType<typeof wiring> | undefined;

/** GET /api/news with the real session, store and sources. */
export const newsHandler = (request: Request) => (handler ??= wiring())(request);
