# Mapa de Rodovias Duplicadas do Brasil

Pacote de partida do site.

| Pasta | O que tem |
|---|---|
| `PROMPT.md` | o pedido para colar no Claude Code |
| `CLAUDE.md` | regras do projeto, lidas automaticamente pelo Claude Code |
| `dados/mapa.kmz` | exportação do My Maps, fonte da verdade |
| `dados/uf.geojson` | divisas dos estados, simplificadas |
| `scripts/converter.py` | KMZ → dados do site, só com Python 3 |
| `public/dados/` | dados prontos (gerados) e lista de cidades |
| `testes/` | testes do conversor |
| `referencia/prototipo/` | protótipo antigo, com dados velhos |

## Começar
1. Descompacte, entre na pasta e rode `git init`.
2. Abra o Claude Code nessa pasta.
3. Cole o conteúdo de `PROMPT.md`.

## Atualizar os dados
1. No My Maps, exporte o mapa inteiro como KMZ.
2. Substitua `dados/mapa.kmz`.
3. Rode `python3 scripts/converter.py` e corrija o que vier como ERRO.

Origem provável das bases auxiliares (confirme origem e licença antes de publicar): divisas do projeto click_that_hood e cidades do projeto municipios-brasileiros, ambos no GitHub.
