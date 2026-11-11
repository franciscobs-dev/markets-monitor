# Fase 1 — decisões tomadas na implementação e pendentes

Registo das decisões tomadas durante a execução do plano ("Ruling") e dos
pontos menores que a revisão final apontou e ficaram por fazer. Cada decisão
indica o motivo e o custo se estiver errada.

## Decisões

- Setup: Ruling: work on branch fase-1 in place, no worktree — repo is new and has only docs on master — cost if wrong: none, branch is isolated.
- Setup: Ruling: Supabase local stack cannot pull supabase/postgres image here (registry "Data limit exceeded"); tests run against host Postgres 16 + gotrue + postgrest containers + small gateway (scripts/local-stack.sh) — same APIs as `supabase start` — cost if wrong: a behaviour difference between this stack and real Supabase goes unnoticed until first deploy.
- Task 1: Ruling: FRED via public fredgraph.csv (host fred.stlouisfed.org), one series per request, no API key — official API needs a key that cannot be injected as a query parameter here, and removes a signup step — cost if wrong: unofficial endpoint changes; swap adapter to official API.
- Task 1: Ruling: all indices are US-listed ETFs (native indices not on free plan); 7 of 8 commodities are ETFs — per spec section 5 fallback — cost if wrong: users read ETF USD moves as local index moves; names carry "(via X)" and docs/providers.md explains.
- Task 1: Ruling: Twelve Data TTL 30 min (15 min exceeds 90% of 800/day) — plan rule — cost: slower index refresh.
- Task 1: Ruling: CoinGecko TTL 120 s, not spec's 60 s — keeps under reported 10k/month — cost: crypto quotes up to 2 min old.
- Task 1: Ruling: licence texts taken from search results, not from the terms pages (blocked by network) — flagged in docs/providers.md — cost if wrong: licence summary inaccurate; must be re-read before non-personal use.
- Task 1: Ruling: continue despite Twelve Data Basic being personal/non-commercial only — a free usable plan exists for development, adapter is swappable, user informed — cost if wrong: user deploys for clients on a plan that forbids it.
- Task 3: Ruling: added instruments.position (catalog order) — Task 11 needs "first index per country by catalog order" and SQL has no row order — cost if wrong: one unused column.
- Task 3: Ruling: watchlists.user_id and layouts.user_id default to auth.uid() — client inserts need not send it — cost: none.
- Task 3: Ruling: two extra RLS tests (cannot create watchlist for another user; deleting a user cascades despite last-watchlist trigger) — cost: none.
- Task 4: Ruling: FRED adapter sends one request per series (multi-id returns a ZIP); "single batched request" test replaced by "requests one series per instrument" — cost: 8 requests per refresh instead of 1, four times a day.
- Task 4: Ruling: API keys go in headers (Authorization: apikey …, x-cg-demo-api-key), never in URLs — keeps keys out of logs — cost: none.
- Task 4: Ruling: factories take optional (fetchFn, apiKey/now) beyond the plan's (fetchFn) — needed for deterministic date tests — cost: none.
- Task 5: Ruling: service takes an extra dep lastClose(exchange, now) — rule 2 needs the last close and isOpen alone cannot give it — cost: none.
- Task 5: Ruling: QuoteStore has getHistory/putHistory besides the plan's four methods; history still lives in quote_cache under history:<id>:<range> — typed access — cost: none.
- Task 5: Ruling: Supabase store lives in store.supabase.ts so the memory store imports no server-only code; usage increment is SQL function add_provider_usage (migration 0002) — cost: none.
- Task 5: Ruling: usage is charged before the provider call, and per provider one refresh runs at a time (queue) — a failed call still spent quota; a second concurrent caller then finds a fresh cache — cost: concurrent callers wait for the first refresh.
- Task 5: Ruling: PROVIDER_CONFIG gains chargedPerSymbol (twelvedata, fred true) — budget must count what the provider counts — cost: none.
- Task 6/7: Ruling: Task 7 (status) done before Task 6 (routes) — routes compose the real service, which needs isOpen/lastClose — cost: none.
- Task 6: Ruling: handlers live in src/lib/api/handlers.ts (framework-free, injected deps); route files only bind them — testable without Next — cost: none.
- Task 6: Ruling: API returns instruments without provider symbols (PublicInstrument) — the browser has no use for them — cost: none.
- Task 6: Ruling: history returns 503 {error:"unavailable"} on ProviderError — plan was silent; UI shows "histórico indisponível" — cost: none.
- Task 6: Ruling: catalog read with service role and memoised 5 min per instance — avoids a DB round trip on every poll — cost: catalog edits take up to 5 min to show.
- Task 8: Ruling: Next 16 renamed middleware to proxy — file is src/proxy.ts — cost: none.
- Task 8: Ruling: Cache Components (scaffold default) turned off in next.config.ts — every page is behind login and live — cost: no static shell; revisit if public pages are added.
- Task 8: Ruling: fonts from the local `geist` package, not next/font/google — build must not depend on fetching fonts — cost: none.
- Task 8: Ruling: auth forms use method="post" — a submit before hydration put the password in the URL (seen in browser check) — cost: none.
- Task 8: Ruling: translate()/MESSAGES in src/i18n/messages.ts (server-safe), hooks in src/i18n/index.tsx — a server layout cannot call a client module's function — cost: none.
- Task 9: Ruling: useQuotes takes instruments, not ids — the refresh interval depends on asset class — cost: none.
- Task 9: Ruling: PanelBoundary is named Panel (chrome + error boundary in one) — cost: none.
- Task 9: Ruling: ticker ids are sp500, nasdaq100, msci-de, msci-jp, eurusd, usdjpy, brent, gold, us10y, btc (real catalog ids) and the strip scrolls by hand, no marquee — cost: none.
- Task 10: Ruling: panel (Watchlist) holds list selector + add + table; create/rename/delete live in WatchlistManager on the settings page, as spec section 3 puts list management there — cost: none.
- Task 10: Ruling: InstrumentSearch (planned in Task 13) built here with onSelect, reused for "add to list" and header search — cost: none.
- Task 10: Ruling: last open list saved in layouts.prefs.watchlistId — uses the spec's layouts table — cost: none.
- Task 11: Ruling: colorForChange returns the CSS variable name; buildCountryChanges returns {changePct, instrumentId, name, asOf} per country — tooltip and table need the index name and time — cost: none.
- Task 11: Ruling: Hong Kong and Singapore are not in the 1:110m shapes; they appear in the markets table and the map's accessible table only — cost: two catalog countries not drawn. Fix would be 1:50m shapes (larger file).
- Task 11: Ruling: MapLibre's worker is copied to public/maplibre by a postinstall script and set with setWorkerUrl — Turbopack did not resolve the library's own worker URL ("Worker failed to load") — cost: one more generated folder.
- Task 11: Ruling: map colours read from CSS variables at runtime and reapplied on theme change — cost: none.
- Task 12: Ruling: chart is an area line of closes via ChartCanvas (lightweight-charts v5 addSeries API); axis labels follow the UI language — cost: none.
- Task 13: Ruling: markets table scrolls inside its panel (max 30rem, sticky header) — 21 indices made the page very long — cost: none.
- Task 13: Ruling: MarketStatus is a strip under the ticker, not inside the header — 7 exchanges do not fit beside the search — cost: none.
- Task 13: Ruling: formatChange takes the price and uses its decimals — "−0,4600" beside "32,15" read badly in the browser check — cost: none.
- Task 13: Ruling: on phones the absolute-change column is hidden (name, last, %, time remain) — cost: none.
- Task 14: Ruling: fake provider lives in src/lib/market/adapters/fake.ts (not e2e/) and fails while the file in MARKET_PROVIDER_FAIL_FILE exists — the tests must break the provider mid-run, an env var cannot change in a running server — cost: test-only code ships in the bundle, guarded against production.
- Task 14: Ruling: e2e runs against `next dev`, since the fake provider is refused under NODE_ENV=production — cost: e2e does not exercise the production build; `next build` was run separately and passes.
- Task 14: Ruling: settings changes call router.refresh() — server-rendered texts did not follow a language change (found by e2e) — cost: none.
- Task 14: Ruling: Watchlist keeps a user's list choice when the saved choice arrives later — e2e found items going to the wrong list — unit test RED→GREEN — cost: none.

## Revisão final

- Final review: fresh reviewer subagent, verdict "ready with fixes", no security blocker.
- Final: fixed (1) index tab never converging under 8/min — client re-polls every 60 s while quotes are missing or stale — nextRefreshMs test RED→GREEN.
- Final: fixed (2) ticker hid the ETF name and showed no time — full name, time and stale mark — TickerBar tests RED→GREEN.
- Final: fixed (3) date-only data shown with a made-up time or shifted a day — Quote.dateOnly, formatted in UTC — format/fred/frankfurter tests RED→GREEN.
- Final: fixed (4) failed polling left old figures looking current — quotes marked stale and error shown — useQuotes/QuoteTable tests RED→GREEN.
- Final: fixed (5) failing provider or dead symbol burned the daily budget — 5 min cool-down per instrument, persisted — 4 service tests + store test RED→GREEN.
- Final: fixed (6) quote fetched right after the close frozen as closing value — 20 min margin — service test RED→GREEN.
- Final: fixed (own finding) end-to-end run left fake quotes in the shared cache, shown as real by the dev server — cache cleared before and after the run — verified: quote_cache empty after run.
- Final: suite vitest 227/227, playwright 13/13, typecheck clean, eslint clean.

## Pendentes (menores, não corrigidos)

- "indisponível" flashes while a tab's quotes load (QuoteTable).
- a missing previous value shows change 0,00% instead of "—" (frankfurter, fred).
- Twelve Data asOf falls back to session open time when last_quote_at is absent.
- keep_last_watchlist trigger has no lock; two concurrent deletes can leave zero lists.
- Watchlist does not show an item-load error; item positions can collide after a removal.
- InstrumentSearch shows "sem resultados" on 401/500.
- history from an expired cache carries no stale mark; empty history is cached 24 h.
- CoinGecko free history may be limited to 365 days, so crypto 5A may be unavailable.
- chart has no text alternative; map table lacks a time column; legend "a" not translated; negative rate uses ASCII minus.
- RLS tests lack cross-user cases for watchlist_items/layouts/profiles reads; no lastClose test across a DST change.
