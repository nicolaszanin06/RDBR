# Mapa de Rodovias Duplicadas do Brasil

Site com as rodovias duplicadas do Brasil e as que têm duplicação em obra, prevista, condicionada a tráfego ou em estudo.

Endereço: https://rodoviasduplicadas.vercel.app/

## Atualizar o mapa

**Basta editar no My Maps.** Todo dia, por volta das 6h, o GitHub baixa o mapa, confere e grava se algo mudou; em seguida a Vercel publica. Para não esperar, abra **Actions → Buscar o mapa no My Maps → Run workflow**.

- O mapa precisa continuar público no My Maps.
- Se houver erro, se uma camada sumir ou se o mapa perder mais de 5% das linhas, nada é publicado e o GitHub avisa por e-mail. Se a redução foi de propósito, use **Run workflow** com a opção de aceitar marcada.
- O GitHub desliga tarefas agendadas depois de 60 dias sem mudança no repositório. Se isso acontecer, clique em **Enable workflow** na mesma tela.
- Antes de mexer no projeto pelo computador, rode `git pull`: o mapa pode ter sido atualizado sozinho.

### Atualizar à mão

1. No My Maps, abra o menu do mapa (três pontos) e escolha **Exportar para KML/KMZ**, com o **mapa inteiro** e em **KMZ**.
2. Renomeie o arquivo para `mapa.kmz`.
3. Envie o arquivo para a pasta `dados` do repositório, de um destes jeitos:
   - **Pelo site do GitHub:** abra a pasta `dados`, clique em **Add file → Upload files**, solte o `mapa.kmz` e clique em **Commit changes**.
   - **Pelo computador:** substitua `dados/mapa.kmz` e rode:
     ```
     git add dados/mapa.kmz
     git commit -m "Atualiza o mapa"
     git push
     ```
4. Acompanhe no painel da Vercel, em **Deployments**. Com **Ready**, o site já está atualizado.

Não é preciso rodar o conversor antes: a publicação faz isso sozinha.

### Se der errado

Com **Error** na Vercel, nada foi publicado e o site continua na versão anterior. Abra o deployment e veja o registro: as linhas com `ERRO` dizem qual trecho corrigir no My Maps. As linhas com `AVISO` não impedem a publicação.

## Publicação

A Vercel publica a cada envio para a `main`, seguindo o `vercel.json`: converte o mapa, roda os testes e monta o site. O GitHub Pages ficou só para redirecionar o endereço antigo, com o conteúdo de `endereco-antigo/`.

## Rodar no computador

Precisa de [Node](https://nodejs.org) 22.18 ou mais novo e Python 3.

```
npm install
npm run dev
```

| Comando | Para quê |
|---|---|
| `python3 scripts/buscar_mapa.py` | baixa o mapa do My Maps, se mudou |
| `python3 scripts/converter.py` | gera os dados do site a partir do KMZ |
| `python3 -m unittest discover testes` | testa o conversor |
| `python3 scripts/dispositivos.py PASTA` | lê nos PERs passarelas, trevos e retornos; precisa de `pip install pymupdf`; só quando chegar contrato novo |
| `python3 scripts/posicao_do_km.py` | calcula a posição dos dispositivos que o contrato só localiza pelo quilômetro (`dados/dispositivos-transcritos.txt`); antes do anterior |
| `python3 scripts/malha.py PASTA` | refaz a malha da página da viagem com dados do OpenStreetMap; baixa uns 330 MB; uma vez por ano basta |
| `npm test` | testa filtros, busca, prazos e links |
| `npm run build` | monta o site em `dist/`, com as páginas por rodovia, estado e concessionária, a linha do tempo e as novidades |
| `npm run preview` | abre o site montado; em `npm run dev` essas páginas não existem |

No Windows, use `python` no lugar de `python3`.

## O que mudar e onde

| O quê | Onde |
|---|---|
| nome, endereço, contato, link do My Maps, mapa de fundo | `src/config.ts` |
| nomes, cores e traços das categorias | `src/dados/categorias.ts` |
| textos da página Sobre | `sobre.html` |
| imagem que aparece no WhatsApp | `public/previa.png` (1200 × 630) |

Nunca edite os arquivos `trechos.geojson`, `resumo.json` e `links.json` de `public/dados`: o conversor refaz os três.

Quando uma linha é renomeada, redesenhada ou dividida, o link dela muda. O conversor guarda os links antigos em `dados/links-antigos.json` e leva cada um ao trecho que está hoje no mesmo lugar. Não apague esse arquivo.

As novidades saem da comparação entre o mapa novo e o anterior e ficam em `dados/novidades.json`. Renomear, redesenhar ou dividir uma linha não conta; mudar de categoria, prazo ou administração, entrar ou sair conta. Para tirar um registro da página, apague-o desse arquivo.

Órgãos públicos (DNIT, DERs, prefeituras) não têm página de concessionária. Se aparecer um novo, acrescente-o à lista `ORGAOS` em `src/dados/rodovia.ts`.

A imagem de prévia é fixa. Ela não muda quando o mapa é atualizado.

## Pastas

| Pasta | O que tem |
|---|---|
| `dados/` | `mapa.kmz` (fonte), divisas dos estados, links antigos e novidades |
| `scripts/` | busca do mapa no My Maps e conversor para os dados do site; comparação entre mapas; páginas geradas e prévias |
| `public/` | arquivos servidos como estão: dados prontos, cidades, ícone, prévia |
| `src/dados/` | regras: categorias, filtros, busca, textos de prazo |
| `src/mapa/` | desenho do mapa |
| `src/interface/` | painel, ficha, filtros, legenda, lista |
| `testes/` | testes do conversor e do site |
| `referencia/` | protótipo antigo, com dados velhos |

## Dependências

- [MapLibre GL JS](https://maplibre.org): desenha o mapa.
- [Overpass](https://github.com/RedHatOfficial/Overpass): fonte inspirada na sinalização rodoviária, servida pelo próprio site.
- [Vite](https://vite.dev), TypeScript e `@types/node`: só para montar e testar.

## Créditos

- Mapa de fundo: [OpenFreeMap](https://openfreemap.org), com dados do [OpenStreetMap](https://www.openstreetmap.org/copyright).
- Caminhos da página da viagem (`public/dados/malha.bin`): © colaboradores do OpenStreetMap, licença [ODbL](https://opendatacommons.org/licenses/odbl/).
- Divisas dos estados: [click_that_hood](https://github.com/codeforgermany/click_that_hood) (MIT), simplificadas.
- Cidades: [municipios-brasileiros](https://github.com/kelvins/municipios-brasileiros) (MIT).
