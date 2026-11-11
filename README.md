# Markets Monitor

Painel de mercados globais para acompanhamento profissional: mapa-múndi com o
desempenho por país, cotações por classe de ativo, watchlists por utilizador,
página de detalhe com histórico e feed de notícias ("Última hora" e "Mais
quentes"). Fases 1 e 2 feitas; camadas geopolíticas do mapa, alertas e
calendário económico vêm nas fases seguintes (ver `docs/superpowers/specs/`).

## Antes de usar com outras pessoas

O plano gratuito da Twelve Data (índices e matérias-primas) é só para uso
pessoal e não comercial, e não permite mostrar dados a terceiros. Para uma
equipa ou para clientes é preciso um plano pago ou outra fonte. Detalhes e
restantes licenças em [`docs/providers.md`](docs/providers.md).

Os "índices" são ETFs cotados em dólares nos EUA (por exemplo, S&P 500 via
SPY, Alemanha via EWG). A variação é a do ETF em USD durante a sessão de Nova
Iorque, não a do índice local.

## Notícias

Fontes em `src/lib/news/sources.ts`: BBC Business e World, The Guardian
Business e World, CNBC, Federal Reserve, BCE (RSS) e GDELT (cobertura
mundial). Acrescentar um feed RSS é acrescentar uma linha a esse ficheiro.

- Cada fonte é relida no máximo a cada 5 minutos, e só quando alguém tem o
  site aberto. Uma fonte que falha espera 5 minutos e aparece no rodapé do
  painel ("Sem resposta de: …").
- Guarda-se só título, fonte, hora e ligação. Notícias com mais de 48 horas
  são apagadas.
- "Última hora": publicada há menos de 30 minutos.
- "Mais quentes": a mesma história vinda de várias fontes, ordenada por número
  de fontes e recência.
- Etiquetas de região, classe e ativo são automáticas, por palavras-chave, e
  podem errar.
- GDELT aceita um pedido a cada 5 segundos por IP e responde 429 quando
  excedido; em IPs partilhados (alguns servidores na cloud) pode falhar com
  frequência.

## Mapa e vídeo ao vivo

Camadas do mapa, ligadas e desligadas na lista do canto superior esquerdo (a
escolha fica guardada no browser):

- Desempenho por país: variação diária do ETF de cada país.
- Zonas de conflito: lista mantida à mão em `src/lib/geo/static.ts`, com a data
  da última revisão. Não se atualiza sozinha.
- Estreitos marítimos: pontos de estrangulamento do comércio de petróleo e
  contentores, no mesmo ficheiro.
- Sismos M4,5+ (USGS) e tempestades, incêndios, vulcões e cheias (NASA EONET):
  fontes públicas sem chave, lidas por `/api/geo` no máximo a cada 10 minutos.
  O período (24h, 7d, 30d) aplica-se a estas duas.

O painel "Ao vivo" mostra canais de notícias e webcams do YouTube
(`src/lib/live/channels.ts`). Os canais usam o direto do canal, por isso não
mudam quando o vídeo muda; uma webcam que deixe de emitir precisa de um id novo
nesse ficheiro.

## Requisitos

- Node.js 22
- Docker (para o Supabase local)
- Uma chave gratuita da [Twelve Data](https://twelvedata.com)
- Opcional: chave Demo da CoinGecko. Sem chave, a API pública responde 429 com
  frequência.

## Arranque local

```bash
npm install
```

```bash
cp .env.example .env.local
```

Preenche `TWELVEDATA_API_KEY` em `.env.local`. Depois arranca o Supabase:

```bash
npx supabase start
```

Copia para `.env.local` o `API URL`, a `anon key` e a `service_role key` que o
comando mostra, e aplica o esquema e o catálogo:

```bash
npx supabase db reset
```

```bash
npm run dev
```

Abre <http://localhost:3000> e cria uma conta em `/registo`.

Na primeira visita algumas cotações aparecem como "indisponível": o plano
gratuito permite 8 pedidos por minuto, por isso os 29 ativos da Twelve Data
levam cerca de 4 minutos a preencher. Depois ficam em cache.

### Onde `supabase start` não consegue descarregar as imagens

`scripts/local-stack.sh up` monta o equivalente com um PostgreSQL 16 instalado
na máquina mais os contentores GoTrue e PostgREST, e escreve as chaves em
`.env.local`. `reset` recria a base de dados; `down` pára tudo.

## Variáveis de ambiente

| Variável | Uso |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL do Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | chave pública; o acesso é limitado por RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | só servidor; ignora RLS, nunca a exponhas |
| `TWELVEDATA_API_KEY` | só servidor |
| `COINGECKO_API_KEY` | só servidor, opcional |

## Testes

```bash
npm test
```

Testes unitários e de integração. Os de `tests/db` precisam do Supabase local
a correr. Nenhum teste chama as fontes de dados reais.

```bash
npm run test:e2e
```

Testes de ponta a ponta no browser, com um fornecedor de dados determinístico
(`MARKET_PROVIDER=fake`, recusado em produção). Arrancam o seu próprio servidor
de desenvolvimento na porta 3100; pára o `npm run dev` antes.

```bash
npm run typecheck
```

```bash
npm run lint
```

## Estrutura

```
data/catalog.json            catálogo de ativos (fonte do seed)
supabase/migrations/         esquema, RLS e funções
src/lib/market/              tipos, adaptadores por fonte, cache e orçamento de pedidos
src/lib/api/                 handlers das rotas /api
src/components/              painéis da interface
src/app/                     páginas e rotas
e2e/                         testes de ponta a ponta
```

Para trocar uma fonte de dados: escreve um adaptador em
`src/lib/market/adapters/` que implemente `MarketDataProvider`, regista-o em
`router.ts` e aponta a classe de ativo para ele em `config.ts`.

Para alterar o catálogo: edita `data/catalog.json`, corre
`npx tsx scripts/build-seed.ts` e volta a aplicar o seed.

## Deploy

1. Cria um projeto em [supabase.com](https://supabase.com) e aplica
   `supabase/migrations/*.sql` e `supabase/seed.sql`
   (`npx supabase link` seguido de `npx supabase db push`, e o seed pelo editor SQL).
2. Em Authentication, define o Site URL e adiciona `https://<domínio>/auth/callback`
   aos Redirect URLs.
3. Importa o repositório na [Vercel](https://vercel.com) e define as variáveis
   de ambiente da tabela acima.

Antes de abrir a ferramenta a outras pessoas, relê a secção de licenças.
