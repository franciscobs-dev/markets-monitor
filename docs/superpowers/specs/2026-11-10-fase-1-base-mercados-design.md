# Markets Monitor — Fase 1: base e mercados

Data: 2026-11-10
Estado: aguarda revisão

"Markets Monitor" é um nome de trabalho. Pode mudar sem afetar o design.

## 1. Objetivo

Ferramenta profissional para traders e analistas acompanharem mercados globais,
notícias e contexto geopolítico num único ecrã. A referência é o
worldmonitor.app, com três diferenças:

- interface organizada em zonas fixas em vez de dezenas de painéis soltos;
- mercados com o mesmo peso visual do mapa;
- geopolítica reduzida às camadas que mexem com preços.

### Decisões do utilizador

- Público: equipa ou clientes profissionais.
- Dados: apenas fontes gratuitas.
- Ecrã principal: mapa e mercados lado a lado.
- Contas com login, com watchlists e layouts guardados no servidor.
- Arquitetura: Next.js + Supabase + Vercel.

### Pressupostos

- Interface em português e inglês.
- Desktop primeiro. Em telemóvel a ferramenta funciona, com as zonas empilhadas.
- Cotações atrasadas são aceitáveis, desde que a hora do dado esteja sempre visível.
- Dezenas de utilizadores no início, não milhares.

### Critérios de sucesso da fase 1

1. Um utilizador regista-se, entra e vê o ecrã principal com cotações reais.
2. Cria uma watchlist, adiciona ativos, e encontra-a igual noutro dispositivo.
3. Abre a página de um ativo e vê o gráfico histórico.
4. Quando um fornecedor falha, o ecrã continua utilizável e indica que o dado
   está desatualizado.
5. O uso diário normal não esgota os limites dos planos gratuitos.

## 2. Divisão em fases

O projeto completo não cabe numa só spec. Cada fase tem spec, plano e entrega
próprios.

| Fase | Conteúdo |
|------|----------|
| 1 (esta spec) | Projeto, login, layout, fita de cotações, separadores de mercados, watchlist, página de ativo, camada simples no mapa |
| 2 | Recolha de notícias (RSS + GDELT), feed filtrável, ligação notícia–ativo |
| 3 | Camadas do mapa: conflitos, sanções, energia. Clique num país filtra mercados e notícias |
| 4 | Alertas de preço e calendário económico |

### Fora do âmbito da fase 1

- Notícias (a zona existe no layout, com estado "em breve").
- Camadas geopolíticas do mapa.
- Alertas, calendário económico.
- Dados em tempo real por WebSocket.
- Planos pagos, faturação, gestão de equipas.

## 3. Interface

### Ecrã principal: quatro zonas fixas

```
+---------------------------------------------------------------+
| Fita de cotações | pesquisa | estado das bolsas | utilizador  |
+--------------------------------+------------------------------+
|                                | Separadores de mercados      |
|  Mapa (~55%)                   | Índices | Forex | Matérias-  |
|  desempenho das bolsas         | primas | Obrigações | Cripto |
|  por país                      +------------------------------+
|                                | Watchlist                    |
+--------------------------------+------------------------------+
| Notícias (fase 2: "em breve")                                 |
+---------------------------------------------------------------+
```

- **Barra superior.** Fita com os principais índices, pares de forex, petróleo,
  ouro e BTC. Pesquisa global de ativos. Indicador de bolsas abertas ou
  fechadas. Menu do utilizador.
- **Mapa.** Na fase 1 tem uma só camada: cada país é colorido pela variação
  diária do seu índice principal. Países sem índice no catálogo ficam neutros.
- **Mercados.** Um separador por classe de ativo. Cada um mostra uma tabela com
  nome, último preço, variação absoluta e percentual, e hora do dado.
- **Watchlist.** Lista do utilizador, com a mesma tabela. O utilizador pode ter
  várias listas e alternar entre elas.
- **Notícias.** Painel reservado, sem dados nesta fase.

### Outras páginas

- `/login`, `/registo`: autenticação.
- `/ativo/[id]`: nome, cotação, gráfico histórico com intervalos 1M, 6M, 1A, 5A.
- `/definicoes`: idioma, tema, gestão de watchlists.

### Regras de apresentação

- Tema escuro por omissão, claro opcional.
- Toda a cotação mostra a hora do dado. Dados atrasados têm a etiqueta
  "atrasado".
- Subidas e descidas distinguem-se por cor e também por sinal (+/−), para não
  depender só da cor.
- Números em fonte tabular, alinhados à direita.

## 4. Arquitetura

```
Browser (React)
   |  apenas /api/* do próprio site
   v
Next.js (Vercel) ── rotas de servidor
   |                    |
   |                    v
   |             MarketDataProvider ── adaptadores ── APIs externas
   v
Supabase: Auth + Postgres (RLS)
```

- Next.js com App Router e TypeScript. Tailwind para estilos.
- O browser nunca chama APIs externas. As chaves ficam no servidor.
- Supabase Auth com email e palavra-passe, e link mágico.
- Deploy na Vercel. Base de dados e autenticação no plano gratuito do Supabase.

## 5. Camada de dados de mercado

### Interface

```ts
interface MarketDataProvider {
  getQuotes(instrumentIds: string[]): Promise<Quote[]>;
  getHistory(instrumentId: string, range: Range): Promise<Candle[]>;
}

type Quote = {
  instrumentId: string;
  price: number;
  change: number;
  changePct: number;
  asOf: string;      // hora do dado na fonte, ISO 8601
  delayed: boolean;
  stale: boolean;    // true quando servido de cache expirada
};
```

A pesquisa de ativos corre sobre o catálogo interno, não sobre os fornecedores.

### Adaptadores

Um adaptador por fonte. Trocar de fornecedor significa escrever um adaptador
novo; o resto do sistema não muda.

| Classe | Fonte | Frequência |
|--------|-------|------------|
| Cripto | CoinGecko | 60 s |
| Forex | Frankfurter (taxas de referência do BCE) | diária |
| Juros e obrigações | FRED | diária |
| Índices, ações, matérias-primas | Twelve Data | 15 min, ou 30 min se o limite diário verificado não chegar |

Um router escolhe o adaptador pela classe do ativo. Os métodos da interface
recebem o registo completo do ativo, não só o id, para os adaptadores não
dependerem da base de dados.

**Verificação obrigatória no início da implementação.** A primeira tarefa do
plano confirma, para cada fonte, os limites atuais do plano gratuito, a
cobertura dos símbolos do catálogo e os termos de uso. Se a Twelve Data não
cobrir um índice no plano gratuito, o catálogo usa um ETF que o replica, e a
interface identifica-o como tal (por exemplo "S&P 500 (via SPY)").

### Catálogo

A tabela `instruments` é a fonte única dos ativos suportados. Cada ativo tem um
id interno, classe, país, moeda e o símbolo usado em cada fornecedor. A fase 1
arranca com um catálogo curado de cerca de 60 ativos: cerca de 20 índices
nacionais, 12 pares de forex, 8 matérias-primas, 8 taxas de juro e 12
criptomoedas.

### Cache e orçamento de pedidos

- A cache vive na tabela `quote_cache` do Postgres, porque as funções da Vercel
  não partilham memória entre invocações.
- A recolha é feita a pedido: só há chamadas externas quando alguém tem o ecrã
  aberto. Sem utilizadores, não há consumo.
- Cada pedido a `/api/quotes` lê a cache. Só os ativos com cache expirada são
  pedidos ao fornecedor, em lote.
- Cada adaptador declara um orçamento diário e um limite por minuto. Ao atingir
  90% do orçamento diário, o adaptador deixa de chamar a fonte e passa a servir
  a cache com `stale: true` até ao dia seguinte (UTC).
- Quando há mais ativos expirados do que o limite por minuto permite, são
  atualizados primeiro os mais antigos. Os restantes são servidos com
  `stale: true` e atualizados nos pedidos seguintes.
- Ativos de bolsas fechadas não são atualizados: o último valor recolhido
  depois do fecho é o dado atual e não conta como desatualizado.
- O histórico diário fica em cache durante 24 horas.

## 6. Base de dados

| Tabela | Conteúdo | Acesso |
|--------|----------|--------|
| `profiles` | utilizador, idioma, tema | só o dono |
| `instruments` | catálogo de ativos | leitura para utilizadores autenticados |
| `watchlists` | id, dono, nome, ordem | só o dono |
| `watchlist_items` | watchlist, ativo, ordem | só o dono da watchlist |
| `layouts` | dono, preferências em JSON | só o dono |
| `quote_cache` | ativo, cotação, hora da recolha | só o servidor |
| `provider_usage` | fornecedor, dia, pedidos feitos | só o servidor |

Row Level Security está ativa em todas as tabelas. As tabelas de servidor são
acedidas apenas com a chave de serviço, que nunca chega ao browser.

## 7. Rotas de servidor

| Rota | Função |
|------|--------|
| `GET /api/quotes?ids=` | cotações de uma lista de ativos |
| `GET /api/history?id=&range=` | histórico de um ativo |
| `GET /api/instruments?q=&class=` | pesquisa e listagem do catálogo |
| `GET /api/markets/status` | bolsas abertas ou fechadas, calculado por horários |

Todas exigem sessão válida. Watchlists, perfil e layouts usam o cliente
Supabase diretamente, protegidos por RLS.

## 8. Componentes

| Componente | Responsabilidade | Depende de |
|------------|------------------|------------|
| `TickerBar` | fita de cotações | `useQuotes` |
| `MarketTabs` | separadores por classe | `QuoteTable` |
| `QuoteTable` | tabela de cotações, reutilizada em mercados e watchlist | `useQuotes` |
| `Watchlist` | listas do utilizador | Supabase, `QuoteTable` |
| `MapPanel` | mapa com a camada de desempenho | MapLibre GL, `useQuotes` |
| `NewsPanel` | painel reservado | — |
| `InstrumentChart` | gráfico histórico | lightweight-charts, `/api/history` |

`useQuotes(ids)` é o único hook que pede cotações. Faz polling com SWR, ao
ritmo da classe de ativo mais rápida no conjunto pedido, e pausa quando o
separador do browser não está visível.

## 9. Tratamento de erros

- **Fornecedor falha ou orçamento esgotado.** O servidor devolve o último valor
  em cache com `stale: true`. A interface mostra a hora do dado e um aviso.
- **Sem valor em cache.** A célula mostra "indisponível". O resto do ecrã
  continua a funcionar.
- **Sessão expirada.** As rotas devolvem 401 e o cliente redireciona para
  `/login`.
- **Erro num painel.** Cada zona tem a sua fronteira de erro. Uma zona com erro
  não derruba as outras.

Um número nunca aparece sem a sua hora. Um valor desatualizado nunca aparece
como atual.

## 10. Testes

- **Unitários (Vitest).** Adaptadores com respostas gravadas; lógica de cache e
  orçamento; router de fornecedores; cálculo do estado das bolsas.
- **Integração.** Rotas `/api/*` com um fornecedor falso, incluindo falha do
  fornecedor e orçamento esgotado.
- **RLS.** Um teste confirma que o utilizador A não lê nem altera dados do
  utilizador B.
- **E2E (Playwright).** Registo e login; criar watchlist e adicionar ativo;
  abrir a página de um ativo.

Os testes não chamam APIs externas reais.

## 11. Riscos

- **Licenças.** Vários planos gratuitos proíbem uso comercial ou
  redistribuição. Enquanto a ferramenta for interna, o risco é baixo. Antes de
  cobrar a clientes, os termos de cada fonte têm de ser revistos, e é provável
  que seja necessário um plano pago. A camada de adaptadores existe para
  tornar essa troca barata.
- **Limites dos planos gratuitos.** Podem mudar sem aviso. O orçamento por
  adaptador e a cache com `stale` limitam o impacto.
- **Cobertura de índices.** Dados gratuitos de índices são escassos. A
  alternativa por ETF está prevista na secção 5.
