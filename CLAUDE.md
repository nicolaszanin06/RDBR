# Mapa de Rodovias Duplicadas do Brasil

Site público, em português do Brasil, que mostra as rodovias duplicadas do país e as que têm duplicação em obra, prevista, condicionada a tráfego ou em estudo. O dono é o Nicolas, autor do mapa original no Google My Maps, que tem dezenas de milhares de visualizações.

## Fluxo dos dados
O My Maps é a **única fonte da verdade**. O Nicolas edita lá, exporta o KMZ e substitui `dados/mapa.kmz`.

```
dados/mapa.kmz → scripts/converter.py → public/dados/trechos.geojson + resumo.json → site
```

- Nunca edite `public/dados/trechos.geojson` nem `resumo.json` à mão. Se o dado está errado, avise o Nicolas para corrigir no My Maps.
- `dados/novidades.json` é o histórico de mudanças entre mapas. O conversor acrescenta; não apague nem refaça.
- Nunca invente prazo, extensão, concessionária ou fonte. Se o campo está vazio, o site diz "não informado".
- Comandos: `python3 scripts/converter.py` e `python3 -m unittest discover testes`.
- `python3 scripts/trafego.py` baixa a contagem de tráfego do DNIT (PNCT) para `dados/pnct.json`. Só serve para comparar com o gatilho. Rode uma ou duas vezes por ano ou quando entrar trecho por gatilho novo.
- `python3 scripts/planilha_vmda.py "VMDa 2025.xlsx" 2025` lê a planilha anual do DNIT, baixada à mão, e completa os trechos por gatilho sem posto (`dados/pnct-planilha.json`). Só entram as linhas "Referencial"; as outras são modelo e chegam a ser o triplo do medido.
- `dados/gatilhos-nos-postos.json` é preenchido à mão, com o gatilho do PER no quilômetro de cada posto e a tabela de onde saiu.
- `python3 scripts/dispositivos.py PASTA_DOS_PERS` lê nos PERs passarelas, trevos, retornos e rotatórias com coordenada no contrato e grava `public/dados/dispositivos.json`. É a exceção à regra do My Maps: esses pontos vêm só do contrato. Precisa do PyMuPDF, só no computador de quem roda. Contrato escaneado ou que só dá o quilômetro é copiado à mão em `dados/dispositivos-transcritos.txt`, com a página de origem. Tabela de estudo ou projeto não é obra e fica de fora. Se uma concessão mudar de nome no My Maps, ajuste `CONTRATOS`.
- `python3 scripts/posicao_do_km.py` calcula, pelo DNIT e pelas placas do OpenStreetMap, onde fica o que o contrato só dá pelo quilômetro e grava `dados/posicoes-do-km.json`. Esses saem com `aproximado` e o site avisa; não tire o aviso. O erro do DNIT varia por rodovia (no PR passa de 10 km): antes de usar em rodovia nova, compare com placas ou coordenadas conhecidas. Rode antes do `dispositivos.py`.
- `python3 scripts/malha.py PASTA` baixa rodovias do OpenStreetMap e grava `public/dados/malha.bin`, usada só para achar o caminho em `viagem.html`. As categorias da viagem saem de `trechos.geojson` na hora. Mantenha o crédito ao OpenStreetMap.
- O conversor sai com código 1 em ERRO (nome quebrado, linha repetida, fora do Brasil). AVISO não bloqueia.

## Categorias
| id | nome no site | cor | significado |
|---|---|---|---|
| `duplicada` | Duplicada | `#E65100` | pista dupla hoje |
| `em_obras` | Em duplicação | `#1A237E` | obra em andamento |
| `prevista` | Duplicação prevista | `#0F9D58` | há obrigação ou plano, com ou sem prazo |
| `gatilho` | Prevista por gatilho | `#FFEA00` | só duplica se o tráfego atingir o nível do contrato |
| `projetada` | Projetada ou em discussão | `#757575` | em estudo, sem garantia |

As cores são as do mapa original e o público já as conhece. O amarelo some em fundo claro: use contorno escuro na linha. Não dependa só da cor (use também tracejado, rótulo ou ícone).

## Campos de cada trecho
- `id`: usado no link do trecho. Vem do título e do ponto médio, então pode mudar se a linha for muito editada.
- `titulo`, `rodovias` (lista; vazia em contornos e avenidas), `administracao` (pode ser nulo)
- `km` (medido na linha), `ufs` (`{"GO": 179.2, "DF": 31.6}`)
- `prazo_tipo`: `data`, `ano_concessao`, `a_definir`, `sem_prazo_no_per` ou nulo
- `prazo` (`AAAA-MM`), `ano_concessao`, `prazo_vencido`, `prazo_situacao` (`adiamento_em_analise`, `antecipacao_autorizada`, `data_proposta`)
- `segmento_per`, `km_per` (extensão no PER; pode diferir de `km`), `fonte`, `inicio_concessao`
- `gatilho_vdmaeq`: `{min, max, por_sentido, equivalente}`; `equivalente` falso quer dizer veículos por dia, sem conversão (contratos de SP). Não troque uma medida pela outra
- `notas`: frases já revisadas; mostre como estão

## Regras de conteúdo
- **PER** é o Programa de Exploração da Rodovia, anexo do contrato de concessão. Explique a sigla na primeira vez.
- O prazo é o **limite do contrato**, não previsão de entrega. Isso precisa aparecer perto de toda data. Escreva "até mar/2029", nunca "ficará pronto em mar/2029".
- `ano_concessao` sem `prazo` significa concessão que ainda não começou ou início não confirmado: mostre "até o 5º ano de concessão" e não converta em data.
- `prazo_vencido` não significa obra parada. Diga só "prazo do PER vencido".
- `adiamento_em_analise`: o prazo mostrado continua valendo até a agência reguladora decidir (ANTT ou a do estado).
- `data_proposta`: a data é a proposta no cronograma da ARTESP, não a do contrato. Mostre sempre o aviso e a data do contrato, que está nas notas. Decisão do Nicolas, porque é a data que deve valer.
- Extensões são aproximadas e medidas no traçado. Mostre sem casas decimais nos totais.

- Tráfego perto do gatilho é estimativa deste site, sempre em faixa ou com "cerca de", e com o aviso de que não é a medição oficial. Nunca diga que o gatilho foi atingido.

- Dispositivo tem o ano do contrato convertido pela data de início da concessão que está no mapa; sem ela, mostra só o ano. O site não sabe se a obra foi feita: diga isso perto do prazo.

## Critérios do mapa (decididos pelo Nicolas)
- Diferença de prazo em pedaço menor que 1,5 km não vira linha separada.
- Multifaixas não conta como duplicação. Multivias só conta quando há barreira central.
- Gatilho só para faixa adicional não entra no amarelo.
- Em estudo e sem concessionária vai para `projetada`.
- Transbrasiliana, Rota do Pequi e Nova Rota do Oeste estão sem prazo de propósito: os PERs vão mudar.
- Concessões estaduais ainda não foram revisadas por PER.

## Código
- Site estático, sem servidor, banco, login, cookies nem anúncios. A única medição é a contagem anônima de visitas da Vercel (`scripts/contagem.ts`), sem os filtros nem a posição do mapa.
- Textos, nomes de arquivos de conteúdo e commits em português.
- Mude o mínimo de dependências possível e explique cada uma nova.
- Não publique, não faça push e não crie nada fora do repositório sem o Nicolas confirmar.
