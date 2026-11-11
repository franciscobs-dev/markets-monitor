# Fase 2 (notícias) — decisões tomadas na implementação e pendentes

## Decisões

- Setup: Ruling: only BBC and GDELT hosts allowed here (environment service refused the others); other feeds are configured but verified only against format fixtures — cost if wrong: a configured feed fails on first deploy and shows in the failed-sources footer.
- Task 1: Ruling: news_items.url has a CHECK for http(s) — defence in depth behind the parser — cost: none.
- Task 3: Ruling: country names give region + the country's index, not the "index" class — "Germany's economy shrinks" is not an equities story — cost: such headlines do not show under the Índices filter.
- Task 3: Ruling: tokens drop a plural "s" (light stemming) — "jumps"/"jump", "cuts"/"cut" otherwise kept the same story apart — cost: none.
- Task 3: Ruling: a headline with fewer than 2 significant words never joins a cluster — cost: none.
- Task 4: Ruling: concurrent refresh calls share one promise per instance; across instances fetched_at in the database spaces reads, but two instances can occasionally read the same source together — cost: an extra request to a feed now and then; GDELT may answer 429 and the cool-down absorbs it.
- Task 5: Ruling: the request awaits the refresh before reading — first visit after 5 min waits for the feeds (up to the 10 s fetch timeout) instead of showing older items — cost: slower panel load now and then.
- Task 5: Ruling: hot view also returns `sources` (names) besides sourceCount — tooltip shows who covers it — cost: none.
- Task 7 (early): Ruling: fake news sources wired in Task 5 (news-server.ts) with the same production guard as the fake market provider — cost: none.
- Task 6: Ruling: on phones the news panel comes second (after markets, before watchlist and map) — news was the user's most asked-for feature — cost: map further down on phones.
- Task 6: Ruling: links are checked again with safeUrl in the browser before rendering — defence in depth — cost: none.
- Task 7: Ruling: e2e global setup/teardown also clears news_items and news_sources — fake headlines must not stay as if real — cost: real cached headlines are refetched after an e2e run.
- Final: Ruling: e2e global setup refuses to run unless Supabase is localhost/127.0.0.1 — reviewer's concern about fake headlines in a shared DB — cost: none.

## Revisão final

- Final review: fresh reviewer subagent, verdict "not ready" (fix 1-2, advise 3-4), no Critical/security finding.
- Final: fixed (1) filters applied after a 1000-row read — filters now run in the store (SQL contains + GIN indexes, migration 0004), latest window 48 h, hot window 24 h — store/API tests RED→GREEN.
- Final: fixed (2) "hottest" chained different stories — compare with the lead only, ≥3 distinctive words each, ≥2 shared, generic market words ignored, outlets counted by domain — cluster tests RED→GREEN.
- Final: fixed (3) unbounded feed body — 2 MB cap (header and stream), body read inside the try — fetch tests RED→GREEN.
- Final: fixed (4) relative times froze — 60 s clock in NewsList — panel test RED→GREEN.
- Final: fixed minors: last-collection time when all sources fail (5); zone abbreviations and zone-less dates, feeds with entries but none readable count as failures (6); "<4%" kept in titles (7); safeUrl moved to text.ts so the XML parser stays out of the browser (8); outlets de-duplicated (9); "fed" verb no longer Fed (10); request waits at most 12 s for a refresh (11); GDELT "null" (12); badge inside link, sources visible in hot view, Home/End keys, live regions.
- Final: suite vitest 326/326, playwright 18/18, typecheck clean, eslint clean.

## Pendentes (menores, não corrigidos)

- tags such as "Turkey", "Jordan", "pound", "rally" can still mis-tag.
- Atom titles of type="xhtml" are dropped.
- badge and small text contrast not measured.
