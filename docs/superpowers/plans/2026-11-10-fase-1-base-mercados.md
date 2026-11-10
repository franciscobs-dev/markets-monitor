# Markets Monitor — Fase 1 (base e mercados) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar uma aplicação web com login onde o utilizador vê cotações reais de mercados globais ao lado de um mapa, gere watchlists e abre a página de um ativo com gráfico histórico.

**Architecture:** Next.js (App Router) serve a interface e rotas `/api/*` que são o único ponto de contacto com fontes externas. Uma camada `MarketDataProvider` com um adaptador por fonte fica atrás de uma cache em Postgres com orçamento de pedidos por fornecedor. Supabase trata de autenticação e dados do utilizador, protegidos por RLS.

**Tech Stack:** Next.js (versão estável atual, App Router), TypeScript estrito, Tailwind CSS, Supabase (`@supabase/supabase-js`, `@supabase/ssr`), SWR, MapLibre GL, lightweight-charts, Vitest, Playwright, Supabase CLI (base de dados local para testes; requer Docker).

**Spec:** `docs/superpowers/specs/2026-11-10-fase-1-base-mercados-design.md`

## Global Constraints

- O browser nunca chama APIs externas; só `/api/*` do próprio site e o cliente Supabase.
- Chaves de fornecedores e a chave de serviço do Supabase só existem no servidor. Nenhuma variável com segredo leva o prefixo `NEXT_PUBLIC_`.
- Todas as rotas `/api/*` exigem sessão válida; sem sessão devolvem 401.
- RLS ativa em todas as tabelas.
- Toda a cotação apresentada mostra a hora do dado (`asOf`). `delayed` mostra a etiqueta "atrasado"; `stale` mostra aviso de desatualizado.
- Subidas e descidas distinguem-se por cor e por sinal (`+` / `−`).
- Números em fonte tabular (`font-variant-numeric: tabular-nums`), alinhados à direita.
- Tema escuro por omissão, claro opcional. Textos em PT e EN, sem strings fixas nos componentes.
- Os testes não chamam APIs externas reais.
- Só o hook `useQuotes` pede cotações no cliente.
- Identificadores no código em inglês; rotas visíveis em português (`/ativo/[id]`, `/registo`, `/definicoes`).

## Review Focus

1. **Fornecedor responde HTTP 200 com corpo de erro ou preço nulo** (limite atingido, símbolo desconhecido). Esperado: tratado como falha, nunca como preço 0. Teste na Task 4.
2. **Mercado fechado ou fim de semana.** `asOf` tem horas ou dias, mas o dado é o mais recente que existe. Esperado: não é marcado `stale`, e não se gastam pedidos a atualizá-lo. Teste na Task 5.
3. **Pedidos simultâneos pelos mesmos ativos expirados.** Esperado: uma só chamada ao fornecedor por instância, sem gastar orçamento a dobrar. Teste na Task 5.
4. **`ids` malformado em `/api/quotes`:** vazio, repetidos, desconhecidos, mais de 100. Esperado: 400 para vazio ou mais de 100; repetidos e desconhecidos ignorados sem erro. Teste na Task 6.
5. **Watchlist nos extremos:** mesmo ativo adicionado duas vezes, lista vazia, apagar a última lista. Esperado: sem duplicados, estado vazio com instrução, utilizador nunca fica sem lista. Testes nas Tasks 3 e 10.

---

## Estrutura de ficheiros

```
data/catalog.json                     catálogo curado (fonte do seed)
docs/providers.md                     limites, cobertura e termos verificados
supabase/migrations/0001_init.sql     tabelas, RLS, trigger de perfil
supabase/seed.sql                     gerado a partir de data/catalog.json
scripts/build-seed.ts                 catalog.json -> seed.sql
src/lib/market/types.ts               tipos partilhados
src/lib/market/config.ts              TTL e orçamento por fornecedor
src/lib/market/adapters/*.ts          coingecko, frankfurter, fred, twelvedata
src/lib/market/router.ts              classe de ativo -> adaptador
src/lib/market/store.ts               QuoteStore: cache e contagem de uso
src/lib/market/service.ts             cotações com cache, orçamento, stale
src/lib/market/status.ts              bolsas abertas ou fechadas
src/lib/supabase/{client,server,admin}.ts
src/lib/auth.ts                       requireUser()
src/lib/format.ts                     formatação de números e horas
src/i18n/{pt,en}.ts, src/i18n/index.ts
src/app/api/{quotes,history,instruments}/route.ts
src/app/api/markets/status/route.ts
src/hooks/useQuotes.ts
src/components/{TickerBar,MarketTabs,QuoteTable,Watchlist,MapPanel,NewsPanel,InstrumentChart,PanelBoundary}.tsx
src/app/(auth)/{login,registo}/page.tsx
src/app/(app)/page.tsx                ecrã principal
src/app/(app)/ativo/[id]/page.tsx
src/app/(app)/definicoes/page.tsx
src/middleware.ts                     redireciona sem sessão para /login
tests/fixtures/<provider>/*.json      respostas gravadas
e2e/*.spec.ts
```

---

### Task 1: Verificar fornecedores e fixar o catálogo

Sem código de aplicação. O resultado decide valores usados nas Tasks 2, 4 e 5.

**Files:**
- Create: `docs/providers.md`
- Create: `data/catalog.json`
- Create: `tests/fixtures/{coingecko,frankfurter,fred,twelvedata}/*.json`

**Interfaces:**
- Produces: `data/catalog.json`, um array de
  `{ id, name, assetClass, country, currency, exchange, symbols }`, onde
  `assetClass` é `"index" | "forex" | "commodity" | "rate" | "crypto"`,
  `country` é ISO 3166-1 alpha-2 ou `null`, `exchange` é uma chave de
  `EXCHANGES` (Task 7) ou `null`, e `symbols` é
  `{ coingecko?, frankfurter?, fred?, twelvedata? }`. `id` é um slug estável em
  minúsculas (por exemplo `sp500`, `eurusd`, `brent`, `us10y`, `btc`).
- Produces: `docs/providers.md` com, por fornecedor: limite por dia, limite por
  minuto, custo por símbolo num pedido em lote, atraso dos dados, e a frase dos
  termos sobre uso comercial com a ligação.

- [ ] **Step 1:** Ler a documentação e os termos atuais de CoinGecko, Frankfurter, FRED e Twelve Data. Registar em `docs/providers.md` os campos acima. Registar a data da verificação.
- [ ] **Step 2:** Escrever `data/catalog.json` com cerca de 60 ativos: cerca de 20 índices nacionais, 12 pares de forex, 8 matérias-primas, 8 taxas de juro, 12 criptomoedas.
- [ ] **Step 3:** Para cada ativo, fazer um pedido real ao fornecedor e confirmar que devolve preço. Guardar uma resposta de sucesso e uma de erro por fornecedor em `tests/fixtures/<provider>/`, com as chaves removidas.
- [ ] **Step 4:** Índice sem cobertura no plano gratuito: trocar pelo ETF que o replica e pôr o nome no formato `"S&P 500 (via SPY)"`. Sem ETF disponível: retirar do catálogo e registar em `docs/providers.md`.
- [ ] **Step 5:** Calcular o TTL de índices e matérias-primas. Regra: pior caso diário = `n_símbolos × (horas de sessão × 60 / TTL)`; tem de ficar abaixo de 90% do limite diário. Usar 15 min se couber, senão 30 min. Se nem 30 min couber, reduzir o catálogo até caber. Registar a conta e o valor escolhido em `docs/providers.md`.
- [ ] **Step 6:** Commit: `docs: verify providers and fix instrument catalog`.

Se uma fonte prevista deixou de ter plano gratuito utilizável, parar e reportar antes de continuar.

---

### Task 2: Projeto, ferramentas e tipos

**Files:**
- Create: projeto Next.js na raiz (`package.json`, `tsconfig.json`, `next.config.ts`, `src/app/layout.tsx`)
- Create: `vitest.config.ts`, `playwright.config.ts`, `.env.example`
- Create: `src/lib/market/types.ts`, `src/lib/market/config.ts`
- Test: `src/lib/market/catalog.test.ts`

**Interfaces:**
- Produces, em `types.ts`:

```ts
export type AssetClass = "index" | "forex" | "commodity" | "rate" | "crypto";
export type ProviderId = "coingecko" | "frankfurter" | "fred" | "twelvedata";
export type Range = "1M" | "6M" | "1Y" | "5Y";
export type Instrument = {
  id: string; name: string; assetClass: AssetClass;
  country: string | null; currency: string; exchange: string | null;
  symbols: Partial<Record<ProviderId, string>>;
};
export type Quote = {
  instrumentId: string; price: number; change: number; changePct: number;
  asOf: string; delayed: boolean; stale: boolean;
};
export type Candle = { time: string; open: number; high: number; low: number; close: number };
export interface MarketDataProvider {
  id: ProviderId;
  getQuotes(instruments: Instrument[]): Promise<Quote[]>;
  getHistory(instrument: Instrument, range: Range): Promise<Candle[]>;
}
export class ProviderError extends Error {}
```

- Produces, em `config.ts`:
  `PROVIDER_CONFIG: Record<ProviderId, { ttlSeconds: number; perDay: number; perMinute: number }>`
  com os valores de `docs/providers.md`, e
  `PROVIDER_FOR_CLASS: Record<AssetClass, ProviderId>` =
  `{ crypto: "coingecko", forex: "frankfurter", rate: "fred", index: "twelvedata", commodity: "twelvedata" }`.
- `.env.example` lista: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `TWELVEDATA_API_KEY`, `FRED_API_KEY`, `COINGECKO_API_KEY`.

A interface difere da spec num ponto: os métodos recebem `Instrument` em vez de ids, para o adaptador não depender da base de dados.

- [ ] **Step 1:** Criar o projeto com `create-next-app` (TypeScript, Tailwind, App Router, pasta `src/`, ESLint). Ativar `"strict": true`. Instalar Vitest e Playwright.
- [ ] **Step 2:** Escrever o teste do catálogo:

```ts
import catalog from "../../../data/catalog.json";
import { PROVIDER_FOR_CLASS } from "./config";

test("ids are unique lowercase slugs", () => {
  const ids = catalog.map((i) => i.id);
  expect(new Set(ids).size).toBe(ids.length);
  ids.forEach((id) => expect(id).toMatch(/^[a-z0-9-]+$/));
});
test("every instrument has a symbol for its provider", () => {
  catalog.forEach((i) =>
    expect(i.symbols[PROVIDER_FOR_CLASS[i.assetClass]]).toBeTruthy());
});
test("indices have a country and an exchange", () => {
  catalog.filter((i) => i.assetClass === "index")
    .forEach((i) => { expect(i.country).toMatch(/^[A-Z]{2}$/); expect(i.exchange).toBeTruthy(); });
});
```

- [ ] **Step 3:** Correr `npx vitest run src/lib/market/catalog.test.ts`. Esperado: FAIL, módulos em falta.
- [ ] **Step 4:** Escrever `types.ts` e `config.ts`.
- [ ] **Step 5:** Correr o teste. Esperado: PASS. Correr `npx tsc --noEmit`. Esperado: sem erros.
- [ ] **Step 6:** Commit: `chore: scaffold project, market types and config`.

---

### Task 3: Base de dados e RLS

**Files:**
- Create: `supabase/migrations/0001_init.sql`, `scripts/build-seed.ts`, `supabase/seed.sql`
- Create: `src/lib/supabase/{client,server,admin}.ts`
- Test: `tests/db/rls.test.ts`

**Interfaces:**
- Consumes: `data/catalog.json`.
- Produces: tabelas (colunas em snake_case):
  - `profiles(id uuid pk -> auth.users, locale text default 'pt' check in ('pt','en'), theme text default 'dark' check in ('dark','light'))`
  - `instruments(id text pk, name, asset_class, country, currency, exchange, symbols jsonb)`
  - `watchlists(id uuid pk, user_id uuid, name text, position int)`
  - `watchlist_items(watchlist_id uuid, instrument_id text, position int, primary key (watchlist_id, instrument_id))`
  - `layouts(user_id uuid pk, prefs jsonb)`
  - `quote_cache(instrument_id text pk, quote jsonb, fetched_at timestamptz)`
  - `provider_usage(provider text, day date, count int, minute timestamptz, minute_count int, primary key (provider, day))`
- Produces: trigger em `auth.users` que cria a linha em `profiles` e uma watchlist chamada `"Principal"`.
- Produces: trigger em `watchlists` que impede apagar a última lista de um utilizador (levanta exceção).
- Produces: `createBrowserClient()`, `createServerClient()` (sessão por cookies), `createAdminClient()` (chave de serviço, só servidor).
- Políticas: `profiles`, `watchlists`, `layouts` só para o dono; `watchlist_items` só quando a watchlist é do utilizador; `instruments` leitura para `authenticated`; `quote_cache` e `provider_usage` sem políticas (só chave de serviço).

- [ ] **Step 1:** Escrever `tests/db/rls.test.ts` contra o Supabase local. Criar utilizadores A e B com o cliente admin e iniciar sessão com cada um:

```ts
test("signup creates a profile and a 'Principal' watchlist");
test("B cannot read A's watchlists", /* select devolve [] */);
test("B cannot insert an item into A's watchlist", /* erro RLS */);
test("B cannot update A's profile", /* 0 linhas afetadas */);
test("authenticated user can read instruments but not write");
test("authenticated user cannot read quote_cache or provider_usage");
test("adding the same instrument twice is rejected", /* violação da chave primária */);
test("deleting the last watchlist is rejected");
```

- [ ] **Step 2:** `npx supabase start`; correr `npx vitest run tests/db`. Esperado: FAIL, tabelas inexistentes.
- [ ] **Step 3:** Escrever `0001_init.sql` com tabelas, políticas e os dois triggers.
- [ ] **Step 4:** Escrever `scripts/build-seed.ts`, que gera `supabase/seed.sql` com um `insert ... on conflict (id) do update` por ativo. Gerar o ficheiro.
- [ ] **Step 5:** Escrever os três clientes Supabase.
- [ ] **Step 6:** `npx supabase db reset`; correr os testes. Esperado: PASS.
- [ ] **Step 7:** Commit: `feat: database schema, RLS policies and catalog seed`.

---

### Task 4: Adaptadores de fornecedores

**Files:**
- Create: `src/lib/market/adapters/{coingecko,frankfurter,fred,twelvedata}.ts`, `src/lib/market/router.ts`
- Test: `src/lib/market/adapters/*.test.ts`, `src/lib/market/router.test.ts`

**Interfaces:**
- Consumes: tipos e `PROVIDER_FOR_CLASS` da Task 2; fixtures da Task 1.
- Produces: cada ficheiro exporta `create<Name>Provider(fetchFn?: typeof fetch): MarketDataProvider`.
- Produces: `getProvider(assetClass: AssetClass): MarketDataProvider` em `router.ts`.
- Regras comuns:
  - `stale` é sempre `false` à saída do adaptador.
  - `delayed` é `false` só para `coingecko`.
  - `asOf` é a hora da fonte. Fontes diárias: a data do dado às 00:00 UTC.
  - `frankfurter` e `fred` não dão variação diária: calcular a partir das duas últimas observações.
  - Um pedido em lote por chamada sempre que a fonte o permita.
  - Falha de rede, estado não 2xx, corpo de erro com HTTP 200, ou preço em falta, nulo ou não numérico: lançar `ProviderError`. Num lote com alguns símbolos em falta: devolver os válidos e omitir os outros.
  - Intervalos de histórico: `1M` = 30 dias, `6M` = 182, `1Y` = 365, `5Y` = 1825; velas diárias, ordem crescente.

- [ ] **Step 1:** Por adaptador, escrever testes com `fetchFn` falso a devolver as fixtures:

```ts
test("maps a successful response to Quote[] with exact fixture values");
test("builds a single batched request for several instruments");
test("throws ProviderError on non-2xx");
test("throws ProviderError on HTTP 200 with an error body");
test("omits instruments whose price is null or missing");
test("never returns price 0 for a missing value");
test("getHistory returns ascending daily candles for 1M");
```

Para `frankfurter` e `fred`, acrescentar `test("computes change and changePct from the last two observations")` com os valores da fixture.

- [ ] **Step 2:** Correr `npx vitest run src/lib/market/adapters`. Esperado: FAIL.
- [ ] **Step 3:** Implementar os quatro adaptadores.
- [ ] **Step 4:** Escrever e passar `router.test.ts`: cada `AssetClass` devolve o adaptador de `PROVIDER_FOR_CLASS`.
- [ ] **Step 5:** Correr todos os testes da pasta. Esperado: PASS.
- [ ] **Step 6:** Commit: `feat: market data adapters and provider router`.

---

### Task 5: Cache, orçamento e serviço de cotações

**Files:**
- Create: `src/lib/market/store.ts`, `src/lib/market/service.ts`
- Test: `src/lib/market/service.test.ts`

**Interfaces:**
- Consumes: `getProvider`, `PROVIDER_CONFIG`, `isOpen` (Task 7; neste teste é injetado).
- Produces, em `store.ts`:

```ts
export interface QuoteStore {
  getCached(ids: string[]): Promise<Map<string, { quote: Quote; fetchedAt: Date }>>;
  putCached(quotes: Quote[], now: Date): Promise<void>;
  getUsage(provider: ProviderId, now: Date): Promise<{ day: number; minute: number }>;
  addUsage(provider: ProviderId, n: number, now: Date): Promise<void>;
}
export function createSupabaseStore(): QuoteStore;   // usa createAdminClient()
export function createMemoryStore(): QuoteStore;     // para testes
```

- Produces, em `service.ts`:

```ts
export function createQuoteService(deps: {
  store: QuoteStore;
  getProvider: (c: AssetClass) => MarketDataProvider;
  isOpen: (exchange: string | null, now: Date) => boolean;
  now?: () => Date;
}): {
  getQuotes(instruments: Instrument[]): Promise<Quote[]>;
  getHistory(instrument: Instrument, range: Range): Promise<Candle[]>;
};
```

- Regras de `getQuotes`:
  1. Ler a cache. Um ativo está expirado quando `now - fetchedAt > ttlSeconds` do seu fornecedor.
  2. Ativo expirado cujo mercado está fechado (`isOpen` falso) e cuja cache foi recolhida depois do último fecho: não atualizar, devolver com `stale: false`.
  3. Por fornecedor, o número de ativos a atualizar é limitado por `perMinute - usage.minute` e por `floor(0.9 × perDay) - usage.day`. Escolher os de `fetchedAt` mais antigo; ativos sem cache primeiro.
  4. Ativos expirados que ficaram de fora: devolver a cache com `stale: true`.
  5. Fornecedor lança `ProviderError`: devolver a cache com `stale: true`. O uso conta na mesma.
  6. Ativo sem cache e sem dados novos: omitir do resultado.
  7. Dia e minuto do orçamento contam em UTC.
  8. Pedidos simultâneos na mesma instância para o mesmo fornecedor partilham a chamada em curso.
- `getHistory`: TTL de 24 horas, guardado em `quote_cache` com a chave `history:<id>:<range>`; conta 1 no orçamento.

- [ ] **Step 1:** Escrever os testes com `createMemoryStore`, fornecedor falso com contador de chamadas e relógio injetado:

```ts
test("fresh cache: no provider call");
test("expired cache: calls provider once, stores result, returns stale=false");
test("only expired instruments are requested");
test("provider error: returns cached quote with stale=true");
test("provider error with no cache: instrument omitted");
test("per-minute limit: refreshes the oldest N, rest returned stale=true");
test("at 90% of perDay: no provider call, all expired returned stale=true");
test("usage resets on the next UTC day");
test("closed market with cache newer than last close: no call, stale=false");
test("two concurrent calls share one provider request");
test("history is cached for 24 hours");
```

- [ ] **Step 2:** Correr `npx vitest run src/lib/market/service.test.ts`. Esperado: FAIL.
- [ ] **Step 3:** Implementar `createMemoryStore` e `createQuoteService`.
- [ ] **Step 4:** Correr os testes. Esperado: PASS.
- [ ] **Step 5:** Implementar `createSupabaseStore`. `addUsage` faz o incremento numa única instrução SQL (upsert com `count = count + n`), para não perder contagens entre instâncias. Acrescentar um teste em `tests/db/store.test.ts` contra o Supabase local: dois `addUsage(…, 3)` em paralelo deixam `day` em 6.
- [ ] **Step 6:** Commit: `feat: quote service with cache, budget and stale fallback`.

---

### Task 6: Rotas de servidor

**Files:**
- Create: `src/lib/auth.ts`, `src/app/api/{quotes,history,instruments}/route.ts`
- Test: `tests/api/*.test.ts`

**Interfaces:**
- Consumes: `createQuoteService`, `createServerClient`.
- Produces: `requireUser(): Promise<User>` em `auth.ts`; lança uma resposta 401 sem sessão.
- Produces:
  - `GET /api/quotes?ids=a,b,c` -> `{ quotes: Quote[] }`
  - `GET /api/history?id=&range=` -> `{ candles: Candle[] }`
  - `GET /api/instruments?q=&class=` -> `{ instruments: Instrument[] }`
- Validação:
  - `ids` vazio ou em falta: 400. Mais de 100 ids distintos: 400. Repetidos: tratados uma vez. Desconhecidos: ignorados.
  - `range` fora de `1M|6M|1Y|5Y`: 400. `id` desconhecido: 404.
  - `class` fora de `AssetClass`: 400. `q` procura em `name` e `id`, sem distinção de maiúsculas; máximo 50 resultados.
- Erro inesperado: 500 com `{ error: "internal" }`, sem detalhes internos.

- [ ] **Step 1:** Escrever os testes das rotas, chamando os handlers diretamente com o serviço e a sessão substituídos por falsos:

```ts
test("401 without a session, for each route");
test("quotes: 400 on empty ids");
test("quotes: 400 on 101 distinct ids");
test("quotes: duplicates and unknown ids are ignored");
test("quotes: provider failure still returns 200 with stale quotes");
test("history: 400 on invalid range, 404 on unknown id");
test("instruments: filters by class and by q, case-insensitive");
test("unexpected error returns 500 with { error: 'internal' }");
```

- [ ] **Step 2:** Correr `npx vitest run tests/api`. Esperado: FAIL.
- [ ] **Step 3:** Implementar `requireUser` e as três rotas.
- [ ] **Step 4:** Correr os testes. Esperado: PASS.
- [ ] **Step 5:** Commit: `feat: authenticated API routes for quotes, history and instruments`.

---

### Task 7: Estado das bolsas

**Files:**
- Create: `src/lib/market/status.ts`, `src/app/api/markets/status/route.ts`
- Test: `src/lib/market/status.test.ts`

**Interfaces:**
- Produces:

```ts
export const EXCHANGES: Record<string, { name: string; tz: string; open: string; close: string; days: number[] }>;
export function isOpen(exchange: string | null, now: Date): boolean;
export function lastClose(exchange: string, now: Date): Date;
export function getStatuses(now: Date): { exchange: string; name: string; open: boolean }[];
```

- `EXCHANGES` cobre todas as chaves `exchange` usadas em `data/catalog.json`. Horas em tempo local da bolsa (`tz` IANA), `days` com 1 = segunda … 7 = domingo.
- `isOpen(null, …)` devolve `true` (forex e cripto negoceiam sempre).
- Feriados ficam fora desta fase; o cálculo usa só horário e dia da semana.
- `GET /api/markets/status` -> `{ statuses: [...] }`, com sessão obrigatória.

- [ ] **Step 1:** Escrever os testes:

```ts
test("NYSE open at 15:00 UTC on a Wednesday in January");
test("NYSE closed at 22:00 UTC on a Wednesday in January");
test("NYSE closed on Saturday");
test("NYSE opens one hour earlier in UTC during US daylight time");
test("null exchange is always open");
test("lastClose on a Monday morning is the previous Friday close");
test("every exchange in the catalog exists in EXCHANGES");
```

- [ ] **Step 2:** Correr. Esperado: FAIL.
- [ ] **Step 3:** Implementar com `Intl.DateTimeFormat` e `timeZone`, sem biblioteca de datas.
- [ ] **Step 4:** Correr. Esperado: PASS. Ligar `isOpen` real ao serviço usado pelas rotas da Task 6.
- [ ] **Step 5:** Commit: `feat: exchange open/closed status`.

---

### Task 8: Autenticação, idioma e tema

**Files:**
- Create: `src/middleware.ts`, `src/app/(auth)/login/page.tsx`, `src/app/(auth)/registo/page.tsx`, `src/app/auth/callback/route.ts`
- Create: `src/i18n/{pt,en,index}.ts`, `src/lib/format.ts`
- Modify: `src/app/layout.tsx`, `src/app/globals.css`
- Test: `src/lib/format.test.ts`, `src/i18n/i18n.test.ts`

**Interfaces:**
- Produces: `useT(): (key: keyof typeof pt) => string`; `pt.ts` é a referência das chaves.
- Produces, em `format.ts`:

```ts
export function formatPrice(n: number, locale: "pt" | "en"): string;
export function formatChange(n: number, locale: "pt" | "en"): string;    // sempre com sinal: "+1,23" / "−1,23"
export function formatPct(n: number, locale: "pt" | "en"): string;       // "+0,45%" / "−0,45%"
export function formatAsOf(iso: string, locale: "pt" | "en", now: Date): string;
```

- `formatChange` e `formatPct` usam o sinal de menos tipográfico `−` (U+2212) e `+` para positivos; zero não leva sinal.
- `formatAsOf`: no mesmo dia mostra `HH:mm`; noutro dia mostra dia e mês abreviado.
- Middleware: sem sessão, qualquer rota fora de `/login`, `/registo` e `/auth/callback` redireciona para `/login`. Com sessão, `/login` e `/registo` redirecionam para `/`.
- Login: email e palavra-passe, e botão de link mágico. Registo: email e palavra-passe com mínimo de 8 caracteres.
- Tema: classe `dark` no `<html>`, a partir de `profiles.theme`; escuro por omissão. Idioma a partir de `profiles.locale`; antes do login, do cabeçalho `Accept-Language`, com `pt` por omissão.
- Cores definidas como variáveis CSS em `globals.css`, com os dois temas. Subida e descida têm variáveis próprias (`--up`, `--down`) com contraste mínimo de 4.5:1 sobre o fundo em ambos os temas.

- [ ] **Step 1:** Escrever os testes:

```ts
test("formatPct(0.45,'pt') === '+0,45%'");
test("formatPct(-0.45,'en') === '−0.45%'");
test("formatPct(0,'pt') === '0,00%'");
test("formatAsOf same day shows HH:mm");
test("formatAsOf previous day shows day and month");
test("en has exactly the same keys as pt");
```

- [ ] **Step 2:** Correr. Esperado: FAIL.
- [ ] **Step 3:** Implementar `format.ts` e o i18n.
- [ ] **Step 4:** Correr. Esperado: PASS.
- [ ] **Step 5:** Implementar middleware, páginas de login e registo, callback, tema e variáveis de cor.
- [ ] **Step 6:** Verificar à mão com `npm run dev` e Supabase local: registar, sair, entrar, e abrir `/` sem sessão redireciona para `/login`.
- [ ] **Step 7:** Commit: `feat: auth pages, route protection, i18n and theming`.

---

### Task 9: `useQuotes`, tabela, fita e separadores

**Files:**
- Create: `src/hooks/useQuotes.ts`, `src/components/{QuoteTable,TickerBar,MarketTabs,PanelBoundary}.tsx`
- Test: `src/components/QuoteTable.test.tsx`, `src/hooks/useQuotes.test.ts`

**Interfaces:**
- Consumes: `/api/quotes`, `/api/instruments`, `format.ts`, `useT`.
- Produces:

```ts
export function useQuotes(ids: string[]): {
  quotes: Map<string, Quote>; isLoading: boolean; error: Error | undefined;
};
export function QuoteTable(props: { instruments: Instrument[]; onRemove?: (id: string) => void }): JSX.Element;
export function TickerBar(): JSX.Element;
export function MarketTabs(): JSX.Element;
export function PanelBoundary(props: { title: string; children: React.ReactNode }): JSX.Element;
```

- `useQuotes`: SWR com chave feita dos ids ordenados; `refreshInterval` é o menor `ttlSeconds` entre as classes pedidas, com mínimo de 30 s; `refreshWhenHidden: false`. Resposta 401 redireciona para `/login`.
- `QuoteTable`: colunas nome, último, variação, variação %, hora. O nome liga a `/ativo/[id]`. Ativo sem cotação mostra "indisponível" nas colunas numéricas. `delayed` mostra a etiqueta "atrasado"; `stale` mostra um ícone de aviso com texto acessível. Durante o carregamento mostra linhas-esqueleto com a mesma altura.
- `TickerBar`: ids fixos `sp500`, `stoxx600`, `nikkei225`, `eurusd`, `usdjpy`, `brent`, `gold`, `us10y`, `btc` (ajustar aos ids reais do catálogo da Task 1).
- `MarketTabs`: separadores Índices, Forex, Matérias-primas, Obrigações, Cripto, por esta ordem; o separador ativo fica no parâmetro `?tab=` do URL.
- `PanelBoundary`: fronteira de erro por zona; em erro mostra o título, uma mensagem e um botão para tentar de novo.

- [ ] **Step 1:** Escrever os testes (Testing Library):

```ts
test("renders price, signed change and time for each instrument");
test("positive change has '+' and the up class; negative has '−' and the down class");
test("instrument without a quote shows 'indisponível'");
test("delayed quote shows the 'atrasado' label");
test("stale quote shows a warning with accessible text");
test("numeric cells are right-aligned with tabular-nums");
test("useQuotes requests sorted, de-duplicated ids");
test("PanelBoundary shows a retry button when a child throws");
```

- [ ] **Step 2:** Correr. Esperado: FAIL.
- [ ] **Step 3:** Implementar o hook e os quatro componentes.
- [ ] **Step 4:** Correr. Esperado: PASS.
- [ ] **Step 5:** Commit: `feat: quote table, ticker bar and market tabs`.

---

### Task 10: Watchlist

**Files:**
- Create: `src/components/Watchlist.tsx`, `src/lib/watchlists.ts`
- Test: `src/components/Watchlist.test.tsx`

**Interfaces:**
- Consumes: `createBrowserClient`, `QuoteTable`, `/api/instruments`.
- Produces, em `watchlists.ts` (todas usam o cliente Supabase do browser, com RLS):

```ts
export function listWatchlists(): Promise<{ id: string; name: string; position: number }[]>;
export function listItems(watchlistId: string): Promise<Instrument[]>;
export function addItem(watchlistId: string, instrumentId: string): Promise<void>;
export function removeItem(watchlistId: string, instrumentId: string): Promise<void>;
export function createWatchlist(name: string): Promise<string>;
export function renameWatchlist(id: string, name: string): Promise<void>;
export function deleteWatchlist(id: string): Promise<void>;
```

- `addItem` de um ativo já presente não dá erro ao utilizador e não cria duplicado.
- Nome da lista: entre 1 e 40 caracteres depois de aparar espaços.
- `Watchlist`: seletor de lista, campo de pesquisa para adicionar ativos, e `QuoteTable` com `onRemove`. Adicionar e remover atualizam a interface de imediato e revertem com mensagem se o pedido falhar.
- Lista vazia mostra um estado vazio com uma frase a explicar como adicionar o primeiro ativo.
- A ação de apagar fica desativada quando só existe uma lista.

- [ ] **Step 1:** Escrever os testes com `watchlists.ts` substituído por um falso:

```ts
test("shows the empty state when the list has no items");
test("adding an instrument shows it immediately");
test("a failed add is rolled back and shows an error message");
test("adding an instrument already in the list does not duplicate it");
test("delete is disabled when only one watchlist exists");
test("rejects an empty name and a name over 40 characters");
```

- [ ] **Step 2:** Correr. Esperado: FAIL.
- [ ] **Step 3:** Implementar `watchlists.ts` e `Watchlist.tsx`.
- [ ] **Step 4:** Correr. Esperado: PASS.
- [ ] **Step 5:** Commit: `feat: watchlists`.

---

### Task 11: Mapa com desempenho por país

**Files:**
- Create: `src/components/MapPanel.tsx`, `src/lib/map/colors.ts`, `public/geo/countries.geojson`
- Test: `src/lib/map/colors.test.ts`

**Interfaces:**
- Consumes: `useQuotes`, `/api/instruments?class=index`.
- Produces:

```ts
export function colorForChange(changePct: number | undefined): string;  // variável CSS
export function buildCountryChanges(indices: Instrument[], quotes: Map<string, Quote>): Record<string, number>;
```

- Escala de `colorForChange`, divergente em 7 passos: `≤ −2`, `≤ −1`, `< 0`, `0`, `> 0`, `≥ 1`, `≥ 2` (em %). `undefined` devolve a cor neutra.
- País com mais de um índice no catálogo: usa o primeiro pela ordem do catálogo.
- `countries.geojson`: Natural Earth 1:110m, domínio público, com a propriedade `ISO_A2`.
- Mapa sem tiles externos: só o GeoJSON sobre fundo liso, para não depender de um fornecedor de mapas.
- Passar o cursor sobre um país mostra nome do índice, variação % e hora do dado. País sem índice mostra o nome e "sem dados".
- O painel inclui uma legenda com os 7 passos e o rótulo de cada um, e uma tabela alternativa acessível (visualmente escondida) com país e variação.
- MapLibre é carregado com `next/dynamic` e `ssr: false`.

- [ ] **Step 1:** Escrever os testes:

```ts
test("colorForChange(undefined) is the neutral colour");
test("colorForChange(-2.5) is the strongest down step");
test("colorForChange(0) is the zero step");
test("colorForChange(1) is the second up step");
test("buildCountryChanges maps country code to changePct");
test("buildCountryChanges skips indices without a quote");
test("buildCountryChanges uses the first index for a country with several");
```

- [ ] **Step 2:** Correr. Esperado: FAIL.
- [ ] **Step 3:** Implementar `colors.ts`.
- [ ] **Step 4:** Correr. Esperado: PASS.
- [ ] **Step 5:** Implementar `MapPanel.tsx`.
- [ ] **Step 6:** Verificar à mão: o mapa aparece, os países com índice estão coloridos, a dica aparece ao passar o cursor, e a legenda corresponde às cores.
- [ ] **Step 7:** Commit: `feat: world map with index performance by country`.

---

### Task 12: Página de ativo

**Files:**
- Create: `src/app/(app)/ativo/[id]/page.tsx`, `src/components/InstrumentChart.tsx`
- Test: `src/components/InstrumentChart.test.tsx`

**Interfaces:**
- Consumes: `/api/history`, `useQuotes`, `format.ts`.
- Produces: `InstrumentChart(props: { instrumentId: string }): JSX.Element`.
- A página mostra nome, classe, moeda, último preço, variação, hora do dado, e o gráfico.
- Seletor de intervalo `1M`, `6M`, `1A`, `5A` (rótulos PT; `1Y`, `5Y` em EN), com `1A`/`1Y` por omissão. O valor enviado à API é sempre o `Range` da Task 2.
- Gráfico de linha com os fechos (lightweight-charts), carregado com `ssr: false`.
- `id` inexistente: página 404 do Next.
- Histórico vazio ou em erro: mensagem "histórico indisponível" no lugar do gráfico; o cabeçalho com a cotação continua visível.

- [ ] **Step 1:** Escrever os testes com a biblioteca de gráficos substituída por um falso:

```ts
test("requests history with range 1Y by default");
test("selecting 5A requests range 5Y");
test("shows 'histórico indisponível' when the request fails");
test("shows 'histórico indisponível' when candles is empty");
```

- [ ] **Step 2:** Correr. Esperado: FAIL.
- [ ] **Step 3:** Implementar o componente e a página.
- [ ] **Step 4:** Correr. Esperado: PASS.
- [ ] **Step 5:** Commit: `feat: instrument page with historical chart`.

---

### Task 13: Ecrã principal, definições e zonas

**Files:**
- Create: `src/app/(app)/layout.tsx`, `src/app/(app)/page.tsx`, `src/app/(app)/definicoes/page.tsx`
- Create: `src/components/{NewsPanel,MarketStatus,InstrumentSearch,UserMenu}.tsx`
- Test: `src/components/InstrumentSearch.test.tsx`

**Interfaces:**
- Consumes: todos os componentes das Tasks 9 a 12; `/api/markets/status`; `profiles`.
- Layout em ecrãs com 1024 px ou mais: barra superior fixa; por baixo, grelha de duas colunas com o mapa (55%) e a coluna de mercados (45%, com `MarketTabs` em cima e `Watchlist` em baixo); `NewsPanel` em toda a largura no fundo.
- Abaixo de 1024 px: zonas empilhadas pela ordem fita, mercados, watchlist, mapa, notícias. Sem deslocamento horizontal da página; tabelas largas deslocam dentro do seu painel.
- Cada zona fica dentro de um `PanelBoundary`.
- `NewsPanel`: título "Notícias" e o texto "Em breve". Sem pedidos de dados.
- `InstrumentSearch`: pesquisa com espera de 250 ms, lista de até 8 resultados, navegação por teclado (setas, Enter, Escape), e abre `/ativo/[id]`.
- `MarketStatus`: lista compacta de bolsas com indicação aberta ou fechada, por texto e por cor; atualiza a cada 60 s.
- `UserMenu`: email, ligação a `/definicoes`, sair.
- `/definicoes`: idioma (PT, EN), tema (escuro, claro), e gestão de watchlists (criar, mudar o nome, apagar). As mudanças de idioma e tema gravam em `profiles` e aplicam-se sem recarregar.

- [ ] **Step 1:** Escrever os testes de `InstrumentSearch`:

```ts
test("does not request before 250 ms of inactivity");
test("shows at most 8 results");
test("arrow keys move the active option and Enter navigates to /ativo/<id>");
test("Escape closes the list");
test("shows a 'sem resultados' message for an empty result");
```

- [ ] **Step 2:** Correr. Esperado: FAIL.
- [ ] **Step 3:** Implementar os quatro componentes, o layout e as duas páginas.
- [ ] **Step 4:** Correr. Esperado: PASS.
- [ ] **Step 5:** Verificar à mão a 1440 px, 1024 px e 390 px: sem deslocamento horizontal da página, todas as zonas visíveis, tema claro e escuro legíveis.
- [ ] **Step 6:** Commit: `feat: dashboard layout, search, market status and settings`.

---

### Task 14: Testes de ponta a ponta e entrega

**Files:**
- Create: `e2e/{auth,watchlist,instrument,degraded}.spec.ts`, `e2e/fake-provider.ts`, `README.md`
- Modify: `src/lib/market/router.ts`

**Interfaces:**
- Consumes: a aplicação completa, com Supabase local.
- Produces: variável de ambiente `MARKET_PROVIDER=fake`; quando definida, `getProvider` devolve um fornecedor determinístico de `e2e/fake-provider.ts`. `MARKET_PROVIDER_FAIL=1` faz esse fornecedor lançar `ProviderError`.
- O arranque recusa `MARKET_PROVIDER=fake` quando `NODE_ENV=production`.

- [ ] **Step 1:** Escrever os testes:

```ts
test("sign up, land on the dashboard, sign out, sign in again");
test("visiting / without a session redirects to /login");
test("create a watchlist, add an instrument, reload, the instrument is still there");
test("a second user does not see the first user's watchlist");
test("open an instrument page from the table and see the chart");
test("with the provider failing and a warm cache, quotes show the stale warning");
test("with the provider failing and no cache, cells show 'indisponível' and the page still works");
```

- [ ] **Step 2:** Correr `npx playwright test --trace off`. Esperado: FAIL nos passos ainda não suportados pelo fornecedor falso.
- [ ] **Step 3:** Implementar o fornecedor falso e a troca em `router.ts`.
- [ ] **Step 4:** Correr `npx playwright test --trace off`. Esperado: PASS.
- [ ] **Step 5:** Correr tudo: `npx tsc --noEmit && npx eslint . && npx vitest run && npx playwright test --trace off`. Esperado: sem erros.
- [ ] **Step 6:** Escrever `README.md`: requisitos, variáveis de ambiente, arranque local (`supabase start`, `npm run dev`), como correr os testes, e os passos de deploy (projeto Supabase, migração e seed, variáveis na Vercel).
- [ ] **Step 7:** Commit: `test: end-to-end coverage and setup documentation`.

O deploy em produção fica fora deste plano: exige contas e chaves do utilizador.
