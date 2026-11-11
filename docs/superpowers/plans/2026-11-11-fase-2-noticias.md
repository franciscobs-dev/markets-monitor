# Markets Monitor — Fase 2 (notícias) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Fill the news panel with recent headlines from RSS feeds and GDELT, with "breaking" and "hottest" views, filters, and related news on instrument pages.

**Architecture:** Same shape as market data: one parser per source kind behind a `NewsSource` config, an on-demand collector with a 5-minute interval and failure cool-down, rows in Postgres, a framework-free API handler, SWR on the client.

**Tech Stack:** existing stack + `fast-xml-parser` 5.

**Spec:** `docs/superpowers/specs/2026-11-11-fase-2-noticias-design.md`

## Global Constraints

- Only `http:`/`https:` URLs are stored; titles are plain text (tags stripped, entities decoded).
- External links: `target="_blank" rel="noopener noreferrer"`.
- No article text is stored or shown.
- `/api/news` requires a session (same `guarded` wrapper).
- Tests never call real feeds.
- All visible text through `pt.ts`/`en.ts`.

## Review Focus

1. A feed item with a `javascript:` or relative link — dropped, never rendered. Test in Task 2.
2. A title with HTML tags or entities (`&amp;`, `<b>`) — shown as clean text. Test in Task 2.
3. A feed date in the future or unparseable — future clamps to fetch time; unparseable item dropped. Test in Task 2.
4. GDELT 429 with a plain-text body — a failure, not a crash, and cool-down applies. Test in Tasks 2 and 4.
5. Two requests during a slow collection — one collection. Test in Task 4.

---

### Task 1: Schema

**Files:** `supabase/migrations/0003_news.sql`, `tests/db/news-rls.test.ts`

- Tables `news_items(id text pk, url text, title text, source text, published_at timestamptz, fetched_at timestamptz, regions text[], asset_classes text[], instrument_ids text[])`, index on `published_at desc`; `news_sources(source_id text pk, fetched_at timestamptz, failed_at timestamptz, item_count int)`.
- RLS on both; `news_items` select for `authenticated`; `news_sources` no policies.
- Tests: authenticated reads `news_items`, cannot insert/update/delete; cannot read `news_sources`; anon cannot read `news_items`.

### Task 2: Parsers and sources

**Files:** `src/lib/news/types.ts`, `src/lib/news/sources.ts`, `src/lib/news/parse.ts`, `src/lib/news/fetch.ts`, tests beside them.

- `type RawItem = { url: string; title: string; source: string; publishedAt: string }`.
- `type NewsSource = { id: string; name: string; kind: "rss" | "gdelt"; url: string }`.
- `parseRss(xml: string, source: string, now: Date): RawItem[]` — RSS 2.0 and Atom; drops items without title, with non-http(s) link, or unparseable date; clamps future dates to `now`; strips tags, decodes entities, collapses whitespace.
- `parseGdelt(json: string, now: Date): RawItem[]` — `articles[].{url,title,seendate,domain}`, `seendate` `YYYYMMDDTHHMMSSZ`; source is `domain`; `{}` gives `[]`; non-JSON throws `NewsSourceError`.
- `fetchSource(source, fetchFn, now): Promise<RawItem[]>` — 10 s timeout, non-2xx throws `NewsSourceError`.
- `cleanText(s: string): string`, `safeUrl(s: string): string | null` exported for tests.

### Task 3: Tagging and clustering

**Files:** `src/lib/news/tagger.ts`, `src/lib/news/cluster.ts`, tests.

- `tag(title: string): { regions: Region[]; assetClasses: AssetClass[]; instrumentIds: string[] }`, `Region = "americas" | "europe" | "asia" | "mea"`. Whole-word, case-insensitive matching.
- `clusterItems(items: NewsItem[]): Cluster[]` — `Cluster = { lead: NewsItem; sources: string[]; score: number }`; Jaccard ≥ 0.35 over significant tokens (lowercase, ≥3 letters, minus stop words), items ≤12 h apart; score = distinct sources × 0.5^(ageHours/6) of the newest item; sorted by score desc.

### Task 4: Collector

**Files:** `src/lib/news/store.ts` (memory + Supabase), `src/lib/news/collector.ts`, tests (`tests/db/news-store.test.ts` for the Supabase store).

- `NewsStore`: `getSourceStates()`, `markFetched(id, at, count)`, `markFailed(id, at)`, `upsertItems(items)`, `deleteOlderThan(at)`, `listItems({ since, limit })`.
- `createNewsCollector({ store, sources, fetchSource, now })` → `{ refresh(): Promise<void> }`: sources due when `now - fetched_at > 300 s` and `now - failed_at > 300 s`; one refresh at a time per instance; items tagged and given `id = sha1(url)`; deletes items older than 48 h.

### Task 5: API

**Files:** `src/lib/api/news.ts`, route `src/app/api/news/route.ts`, test `tests/api/news.test.ts`.

- `GET /api/news?view=latest|hot&region=&class=&instrument=&limit=` → `{ items: NewsView[], sources: { id, name, ok, fetchedAt }[] }`; `NewsView = { id, title, url, source, publishedAt, regions, assetClasses, instrumentIds, breaking, sourceCount }`.
- Defaults `view=latest`, `limit=40` (max 100). Invalid `view`/`region`/`class`/`limit` → 400. Refresh is awaited before reading; refresh failure does not fail the request.

### Task 6: UI

**Files:** `src/components/NewsPanel.tsx`, `src/components/NewsList.tsx`, `src/hooks/useNews.ts`, i18n keys, tests.

- Tabs "Última hora" / "Mais quentes" (`role="tablist"`), selects for region and class, list items with link, source, relative time (`há 5 min`), tags, "Última hora" badge, "N fontes" in hot view; footer naming failed sources; empty state. Polls every 60 s while visible.
- Instrument page: `<NewsList instrument={id} />` under the chart.
- Dashboard: news panel taller (scrolls inside, max 28rem).

### Task 7: End-to-end and docs

- Fake news source when `MARKET_PROVIDER=fake`; e2e: panel shows items, hot view, filter, instrument related news, failing source footer.
- README section on news sources and limits; `docs/providers.md` news section.
