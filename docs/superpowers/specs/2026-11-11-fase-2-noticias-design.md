# Markets Monitor — Fase 2: notícias

Data: 2026-11-11
Estado: aprovado no chat ("força"), escrito depois da aprovação.

## 1. Objetivo

Encher o painel "Notícias" com títulos recentes de fontes financeiras e
mundiais, com destaque para o que acabou de sair e para o que está a ser mais
coberto.

### Critérios de sucesso

1. O painel mostra títulos reais, com fonte, hora e ligação para o artigo.
2. Notícias com menos de 30 minutos têm o selo "Última hora".
3. O separador "Mais quentes" junta a mesma história vinda de várias fontes e
   ordena por cobertura e recência.
4. Filtros por região e por classe de ativo.
5. A página de cada ativo mostra as notícias relacionadas.
6. Uma fonte que falha não derruba o painel; o painel diz qual falhou.

### Fora do âmbito

- Texto completo dos artigos ou resumos copiados: só título, fonte, hora e
  ligação.
- Tradução dos títulos (ficam na língua original, quase sempre inglês).
- Análise de sentimento, alertas por notícia.
- Atualização em tempo real por push.

## 2. Fontes

| Fonte | Tipo | Conteúdo |
|---|---|---|
| BBC Business | RSS | economia e empresas |
| BBC World | RSS | mundo |
| The Guardian Business | RSS | economia |
| The Guardian World | RSS | mundo |
| CNBC Top News | RSS | mercados |
| Federal Reserve | RSS | comunicados da Fed |
| BCE | RSS | comunicados do BCE |
| GDELT DOC 2.0 | API JSON | cobertura mundial, milhares de meios |

Cada fonte é um registo de configuração. Acrescentar uma fonte RSS é
acrescentar uma linha.

Limites conhecidos: GDELT aceita no máximo um pedido a cada 5 segundos por IP
e responde 429 com texto simples. Os termos dos feeds RSS permitem mostrar
título e ligação; o texto dos artigos não é reproduzido.

## 3. Comportamento

### Recolha

- A pedido, como as cotações: quando alguém tem o site aberto, cada fonte é
  relida se a última leitura tiver mais de 5 minutos.
- Uma fonte que falha não é tentada de novo durante 5 minutos.
- Uma só recolha de cada vez por instância do servidor.
- Notícias com mais de 48 horas são apagadas.
- Notícias com data no futuro (relógio errado da fonte) ficam com a hora da
  recolha.

### Etiquetas

Por regras de palavras-chave, no título:

- **Região**: Américas, Europa, Ásia-Pacífico, Médio Oriente e África, a
  partir de nomes de países, cidades e instituições (Fed, BCE, BoJ...).
- **Classe de ativo**: índices, forex, matérias-primas, obrigações e juros,
  cripto.
- **Ativos**: ligação direta a ativos do catálogo (por exemplo "bitcoin" para
  `btc`, "petróleo Brent" para `brent`, "Japão" para o índice do Japão).

As etiquetas podem errar; são uma ajuda à filtragem, não uma classificação.

### Mais quentes

- Títulos da mesma história agrupam-se quando partilham uma parte grande das
  palavras significativas (semelhança de Jaccard ≥ 0,35) e saíram com menos
  de 12 horas de diferença.
- Pontuação de um grupo: número de fontes distintas × decaimento pela idade da
  notícia mais recente (meia-vida de 6 horas).
- Cada grupo mostra o título mais recente e "N fontes".

### Última hora

- Ordem cronológica, mais recentes primeiro.
- Selo "Última hora" em notícias com menos de 30 minutos.

## 4. Dados

Tabela `news_items`: id (hash do URL), título, URL, fonte, publicada em,
recolhida em, regiões, classes de ativo, ativos. Leitura para utilizadores
autenticados; escrita só pelo servidor.

Tabela `news_sources`: estado de cada fonte (última leitura, última falha,
número de notícias). Só servidor.

## 5. Interface

- Painel "Notícias": separadores "Última hora" e "Mais quentes", filtros de
  região e classe, lista com título (ligação, abre noutro separador), fonte,
  hora relativa, etiquetas e selo. Rodapé com fontes em falha.
- Página de ativo: secção "Notícias relacionadas".
- Atualização da lista a cada 60 segundos com o separador visível.

## 6. Segurança

- Só ligações `http:` e `https:` chegam à interface. Qualquer outro esquema
  (por exemplo `javascript:`) é descartado na recolha.
- Títulos tratados como texto: entidades HTML descodificadas, etiquetas
  removidas, nada é injetado como HTML.
- Ligações externas com `rel="noopener noreferrer"`.

## 7. Erros

- Fonte em baixo: as outras continuam; o rodapé diz quais falharam.
- Todas em baixo: a lista mostra o que já estava guardado, com a hora da
  última recolha.
- Sem nada guardado: "Sem notícias de momento".

## 8. Testes

- Leitor RSS com uma resposta real da BBC gravada, mais casos de RSS e Atom
  malformados.
- GDELT com a resposta 429 real e uma resposta de sucesso no formato
  documentado.
- Etiquetas, agrupamento e pontuação com casos fixos.
- Serviço de recolha: intervalo de 5 minutos, pausa após falha, uma recolha
  de cada vez, limpeza de 48 horas.
- Rota `/api/news`: sessão, filtros, validação.
- Interface: separadores, filtros, selo, rodapé de falhas, ligação segura.
- Ponta a ponta com fonte falsa.
