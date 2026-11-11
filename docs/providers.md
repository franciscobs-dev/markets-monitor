# Fornecedores de dados

Verificado em 2026-11-10 com pedidos reais a partir do ambiente de desenvolvimento.
As páginas de termos não estavam acessíveis desse ambiente; as frases sobre
licenças vêm de resultados de pesquisa e **têm de ser relidas na fonte antes de
qualquer uso além de desenvolvimento pessoal**.

## Notícias (fase 2)

Verificado em 2026-11-11.

| Fonte | Estado da verificação |
|---|---|
| BBC Business, BBC World (`feeds.bbci.co.uk`) | pedidos reais, RSS 2.0, 52 e 23 itens; resposta gravada em `tests/fixtures/news/` |
| GDELT DOC 2.0 (`api.gdeltproject.org`) | pedidos reais devolveram 429 ("one every 5 seconds") e ligações cortadas a partir do IP partilhado do ambiente de desenvolvimento; formato de sucesso segundo a documentação, não observado |
| The Guardian, CNBC, Federal Reserve, BCE | não verificado: rede do ambiente de desenvolvimento não os permitiu; seguem o padrão RSS/Atom |

Os termos da BBC para feeds RSS (no próprio feed: "see
https://www.bbc.co.uk/usingthebbc/terms-of-use/#15metadataandrssfeeds")
tratam da reutilização de títulos e ligações; não foram lidos na fonte. Como
nos dados de mercado, rever os termos de cada feed antes de uso não pessoal.

## Resumo

| Fornecedor | Classes | Chave | Limite/min | Limite/dia | Custo por símbolo | Atraso |
|---|---|---|---|---|---|---|
| Twelve Data (plano Basic) | índices via ETF, matérias-primas | sim | 8 créditos | 800 créditos | 1 crédito | ETFs: fim de dia ou atrasado; XAU/USD: quase em tempo real |
| CoinGecko (API pública) | cripto | não (chave Demo recomendada) | não publicado; 429 observado sem chave | — | 1 pedido por lote | ~1 min |
| Frankfurter v1 | forex | não | sem limite publicado ("contra abuso") | — | 1 pedido por lote | diário (BCE, ~16:00 CET) |
| FRED (`fredgraph.csv`) | juros | não | não publicado | — | 1 pedido por série | diário, 1 dia útil |

Limites da Twelve Data confirmados pelo endpoint `/api_usage`:
`plan_limit: 8`, `plan_daily_limit: 800`, `plan_category: basic`.

## Licenças

- **Twelve Data, plano Basic: só uso pessoal e não comercial; não permite
  mostrar nem redistribuir dados a terceiros.** Uso em nome de uma empresa
  exige um plano Business.
  Fontes: <https://support.twelvedata.com/en/articles/5332349-commercial-and-personal-usage>,
  <https://twelvedata.com/pricing>.
  Consequência: o plano gratuito serve para desenvolver e para uso pessoal.
  Pôr a ferramenta à frente de uma equipa ou de clientes exige um plano pago
  ou outra fonte.
- **CoinGecko:** o plano Demo exige atribuição ("Data provided by CoinGecko",
  com ligação) e não é uma licença comercial. Limites reportados: 30 pedidos/min
  (outra página diz 100) e 10 000 pedidos/mês. Fonte:
  <https://www.coingecko.com/en/api/pricing>.
- **Frankfurter:** software MIT, sem chave. Os dados são as taxas de referência
  do BCE; a política de reutilização do BCE não foi verificada. Fonte:
  <https://frankfurter.dev/>.
- **FRED:** os termos não foram verificados. `fredgraph.csv` é a ligação pública
  de descarga dos gráficos, não a API oficial. A API oficial
  (`api.stlouisfed.org`) exige chave gratuita e é a opção recomendada para
  produção.

## Cobertura no plano gratuito da Twelve Data

Testado com `/quote` para cada símbolo.

- Índices nativos: indisponíveis. `SPX`: "not available with your plan";
  `GDAXI`: "The index unavailable".
- ETFs cotados nos EUA: todos disponíveis (SPY, QQQ, EWG, EWU, EWQ, EWJ, MCHI,
  EWH, INDA, EWZ, EWC, EWA, EWY, EWT, EWW, EWP, EWI, EWL, EWN, EWS, EZA).
- Matérias-primas nativas: só `XAU/USD`. `XAG/USD`, `WTI/USD`, `XBR/USD`:
  indisponíveis no plano; `NG/USD`, `HG/USD`: não existem.
- ETFs de matérias-primas: todos disponíveis (SLV, USO, BNO, UNG, CPER, PPLT, DBA).

Por isso **todos os índices do catálogo são ETFs cotados em dólares nos EUA**.
A variação mostrada é a do ETF em USD, durante a sessão americana. Não é a
variação do índice local na moeda local: inclui o efeito cambial e só se
atualiza quando Nova Iorque está aberta. O nome de cada ativo diz o ETF usado.

Os ETFs de matérias-primas seguem contratos de futuros e podem divergir do
preço à vista.

## Formato das respostas (ver `tests/fixtures/`)

- Twelve Data `/quote` com vários símbolos: objeto indexado pelo símbolo. Com um
  só símbolo: objeto plano. Um símbolo indisponível num lote vem como
  `{code, message, status: "error"}` dentro do objeto, com HTTP 200.
- Twelve Data, limite por minuto excedido: HTTP 429 com `{code: 429, ...}`.
- CoinGecko sem chave: HTTP 429 frequente a partir de IPs partilhados.
- Frankfurter: base desconhecida devolve HTTP 404 `{"message":"not found"}`.
- FRED: série desconhecida devolve HTTP 404 com HTML. Pedir várias séries de uma
  vez devolve um ZIP, por isso o adaptador pede uma série por pedido. Dias sem
  observação vêm com valor vazio ou `.`.

## TTL e orçamento

Twelve Data: 28 ETFs + XAU/USD.

- ETFs: sessão de 6,5 h. Com TTL de 15 min: 28 × 26 = 728 créditos/dia.
  Com 30 min: 28 × 13 = 364.
- XAU/USD negoceia quase 24 h: com 30 min, 48 créditos/dia.
- 90% do limite diário = 720 créditos.

15 min dá 728 + 96 = 824, acima de 720. **TTL escolhido: 30 min** (412
créditos/dia no pior caso), o que deixa cerca de 300 créditos para pedidos de
histórico.

| Fornecedor | TTL | Por minuto | Por dia |
|---|---|---|---|
| twelvedata | 1800 s | 8 | 800 |
| coingecko | 120 s | 10 | 300 |
| frankfurter | 3600 s | 10 | 200 |
| fred | 21600 s | 10 | 200 |

CoinGecko: TTL de 120 s e 300 pedidos/dia mantêm o consumo abaixo de 10 000
pedidos/mês (limite reportado do plano Demo). A spec previa 60 s.
Os limites de Frankfurter e FRED são escolhas conservadoras nossas, não limites
publicados.
