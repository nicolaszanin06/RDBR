/**
 * Gera as páginas que não precisam do mapa: rodovias, estados, concessionárias, linha do tempo e novidades.
 * Roda depois do Vite, no "npm run build", e escreve em dist/. O cabeçalho e o estilo vêm da página Sobre já montada.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { CONFIG } from "../src/config.ts";
import { categoria, CATEGORIAS } from "../src/dados/categorias.ts";
import { DATA_PROPOSTA, dia, km, mesAno, numero, somaMeses, textoGatilho, textoPrazo, UFS } from "../src/dados/formato.ts";
import {
  ehConcessionaria, kmPorCategoria, linhaDoTempo, noEstado, paginaDaConcessionaria, paginaDaRodovia, paginaDoEstado, porcentagemDuplicada, resumoDaRodovia, trechosNoEstado,
} from "../src/dados/rodovia.ts";
import type { Trecho, Trechos } from "../src/dados/tipos.ts";
import { AVISO_TRAFEGO, textoContagem, textoPorcentagem, textoPosto, type Trafego } from "../src/dados/trafego.ts";
import { amostra } from "../src/interface/amostra.ts";
import { esc } from "../src/interface/html.ts";
import { CONTAGEM } from "./contagem.ts";
import { pintor } from "./previa.ts";

const raiz = new URL("../", import.meta.url), dist = new URL("dist/", raiz);
const json = (f: string) => JSON.parse(readFileSync(new URL(f, raiz), "utf8"));
const dados = json("public/dados/trechos.geojson") as Trechos;
const resumo = json("public/dados/resumo.json") as { mapa_exportado_em: string | null };
const trechos = dados.features.map((f) => f.properties);
const estilos = readFileSync(new URL("sobre.html", dist), "utf8").match(/<link rel="stylesheet"[^>]*>/g);
if (!estilos) throw new Error("dist/sobre.html não tem estilo. Rode o Vite antes.");

const colacao = new Intl.Collator("pt-BR", { numeric: true });
const rodovias = [...new Set(trechos.flatMap((p) => p.rodovias))].sort(colacao.compare);
const PER = "PER é o Programa de Exploração da Rodovia, anexo do contrato de concessão que lista as obras e os prazos.";
const LIMITE = "O prazo é o limite do contrato, não uma previsão de entrega.";
const atualizado = resumo.mapa_exportado_em ? `Dados atualizados em ${dia(resumo.mapa_exportado_em)}. ` : "";
/** O aviso de prazo vencido depende do dia da visita, e estas páginas só são refeitas quando o mapa muda. */
const VENCIDOS = `<script>{const h=new Date(),m=h.getFullYear()+"-"+String(h.getMonth()+1).padStart(2,"0");for(const e of document.querySelectorAll("[data-vence]"))e.hidden=e.dataset.vence>=m}</script>`;
const vence = (p: Trecho) => (p.prazo_situacao === "data_proposta" ? PROPOSTA : p.prazo ? `<span class="suave linha" data-vence="${p.prazo}" hidden>Prazo do PER vencido. Não significa que a obra parou.</span>` : "");

const PROPOSTA = `<span class="suave linha">${DATA_PROPOSTA}</span>`;

interface Pagina {
  caminho: string;
  titulo: string;
  descricao: string;
  corpo: string;
  previa?: string;
  previaTexto?: string;
}
const feitas: string[] = [];

function gravar({ caminho, titulo, descricao, corpo, previa = "previa.png", previaTexto = "Mapa do Brasil com as rodovias duplicadas, em duplicação e com duplicação prevista" }: Pagina) {
  const acima = "../".repeat(caminho.split("/").length - 1) || "./";
  const meta = (tipo: string, nome: string, valor: string) => `<meta ${tipo}="${nome}" content="${esc(valor)}" />`;
  const arquivo = new URL(caminho.endsWith("/") ? `${caminho}index.html` : caminho, dist);
  mkdirSync(new URL("./", arquivo), { recursive: true });
  writeFileSync(arquivo, `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="theme-color" content="#16191b" />
    <title>${esc(titulo)} | ${CONFIG.nome}</title>
    ${meta("name", "description", descricao)}
    <link rel="canonical" href="${CONFIG.endereco}${caminho}" />
    ${meta("property", "og:type", "website")}
    ${meta("property", "og:locale", "pt_BR")}
    ${meta("property", "og:site_name", CONFIG.nome)}
    ${meta("property", "og:title", titulo)}
    ${meta("property", "og:description", descricao)}
    ${meta("property", "og:url", CONFIG.endereco + caminho)}
    ${meta("property", "og:image", CONFIG.endereco + previa)}
    ${meta("property", "og:image:width", "1200")}
    ${meta("property", "og:image:height", "630")}
    ${meta("property", "og:image:alt", previaTexto)}
    ${meta("name", "twitter:card", "summary_large_image")}
    <link rel="icon" href="${acima}icone.svg" type="image/svg+xml" />
    ${estilos!.map((e) => e.replace('href="./', `href="${acima}`)).join("\n    ")}
    ${CONTAGEM}</head>
  <body class="pagina">
    <header class="topo">
      <a class="marca" href="${acima}" aria-label="${CONFIG.nome}"><img src="${acima}icone.svg" width="30" height="30" alt="" /><span>${CONFIG.nome}</span></a>
      <nav><a href="${acima}">Mapa</a><a href="${acima}rodovias.html">Rodovias</a><a href="${acima}prazos.html">Prazos</a><a href="${acima}novidades.html">Novidades</a><a class="so-largo" href="${acima}sobre.html">Sobre</a></nav>
    </header>
    <main class="texto">
${corpo}
      <p class="suave">${atualizado}Extensões aproximadas, medidas no traçado do mapa. Este site não é um documento oficial. <a href="${acima}sobre.html">Critérios e limitações</a>.</p>
    </main>
  </body>
</html>
`);
  feitas.push(caminho);
}

const nomesUf = (p: Trecho) => Object.keys(p.ufs).map((u) => UFS[u] ?? u).join(", ");
const totais = (lista: Trecho[]) =>
  `<ul class="categorias">${kmPorCategoria(lista).map((g) => `<li>${amostra(g.c)}<b>${g.c.nome}</b><span class="km">${km(g.km)}</span></li>`).join("")}</ul>`;

/** Quanto da rodovia já está duplicado. Só aparece quando há mais de uma categoria para comparar. */
function progresso(r: string, lista: Trecho[]): string {
  const partes = kmPorCategoria(lista), total = partes.reduce((s, g) => s + g.km, 0), feito = porcentagemDuplicada(lista);
  if (partes.length < 2) return "";
  return `<p class="progresso-texto">Dos ${km(total)} da ${esc(r)} no mapa, ${feito ? `<strong>${feito}% já ${feito === 1 ? "é" : "são"} de pista dupla</strong>` : "<strong>nenhum é de pista dupla ainda</strong>"}.</p>
      <div class="barra-ano progresso" aria-hidden="true">${partes.map((g) => `<i class="${g.c.id}" style="flex-grow:${g.km.toFixed(1)}"></i>`).join("")}</div>
      `;
}
const SO_DO_MAPA = `<p class="suave">A conta é só do que está no mapa. Pista simples sem plano de duplicação não entra, então ela não vale para a rodovia inteira.</p>`;

/** Troca entre as três listas de páginas. */
const abas = (atual: string) => `<nav class="abas" aria-label="Listas">${[["rodovias.html", "Rodovias"], ["estados.html", "Estados"], ["concessionarias.html", "Concessionárias"]]
  .map(([a, n]) => `<a href="./${a}"${a === atual ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</nav>`;
const linkUf = (u: string) => `<a href="../../${paginaDoEstado(u)}">${esc(UFS[u] ?? u)}</a>`;
const linkAdministracao = (a: string | null) => (ehConcessionaria(a) ? `<a href="../../${paginaDaConcessionaria(a)}">${esc(a)}</a>` : esc(a ?? "Administração não informada"));
const porPrazo = (a: Trecho, b: Trecho) => (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999") || colacao.compare(a.titulo, b.titulo) || b.km - a.km;
const segmento = (p: Trecho) => (p.segmento_per ? `, ${esc(p.segmento_per.replace(/ \([A-Z/]{2,}\)$/, ""))}` : "");
const MOTIVO_PRAZO = new Map(["Transbrasiliana", "Rota do Pequi", "Nova Rota do Oeste"].map((n) => [n, "Os prazos estão em branco de propósito, porque o PER desta concessão vai mudar."]));

/** Uma linha da lista. O nome e o complemento mudam conforme a página. */
function linhaDoTrecho(p: Trecho, nome: string, complemento: string): string {
  const prazo = p.categoria === "projetada" ? null : textoPrazo(p);
  const detalhe = p.categoria === "gatilho" ? `Só duplica se o tráfego atingir: ${textoGatilho(p.gatilho_vdmaeq)}` : prazo ? `Prazo: ${prazo.valor}` : "";
  return `<li><div><a href="../../?trecho=${esc(encodeURIComponent(p.id))}">${nome}</a>
        <span class="suave linha">${complemento}</span>${detalhe ? `<span class="linha">${esc(detalhe)}</span>` : ""}${vence(p)}${
          p.prazo_situacao === "adiamento_em_analise" ? '<span class="suave linha">Há um pedido de adiamento em análise. O prazo continua valendo até a ANTT decidir.</span>' : ""
        }</div><span class="km">${numero(p.km, 1)} km</span></li>`;
}

const desenhar = pintor(dados, json("dados/uf.geojson"));
for (const r of rodovias) {
  const lista = trechos.filter((p) => p.rodovias.includes(r)), caminho = paginaDaRodovia(r);
  const soDuplicada = lista.every((p) => p.categoria === "duplicada");
  const frase = resumoDaRodovia(lista), ufs = [...new Set(lista.flatMap((p) => Object.keys(p.ufs)))].sort();
  const temPrazo = lista.some((p) => p.prazo || p.ano_concessao), temGatilho = lista.some((p) => p.categoria === "gatilho");
  gravar({
    caminho,
    titulo: soDuplicada ? `${r}: trechos duplicados` : `Duplicação da ${r}: trechos e prazos`,
    descricao: `A ${r} tem no mapa ${frase}. Veja os trechos${temPrazo ? " e o prazo de cada contrato" : ""}.`,
    previa: `${caminho}previa.png`,
    previaTexto: `Mapa da ${r} com ${frase}`,
    corpo: `      <h1>${soDuplicada ? `${esc(r)}: trechos duplicados` : `Duplicação da ${esc(r)}`}</h1>
      <p>A ${esc(r)} tem no mapa ${frase}. ${ufs.length > 1 ? "Estados" : "Estado"}: ${new Intl.ListFormat("pt-BR").format(ufs.map(linkUf))}.</p>
      ${progresso(r, lista)}${totais(lista)}
      ${kmPorCategoria(lista).length > 1 ? SO_DO_MAPA : ""}
      <p class="acoes"><a href="../../?rodovia=${esc(encodeURIComponent(r))}">Ver a ${esc(r)} no mapa</a></p>
      <img class="mapa-rodovia" src="previa.png" width="1200" height="630" alt="${esc(`Mapa da ${r}, com a cor de cada categoria`)}" />
      ${temPrazo ? `<p><strong>${LIMITE}</strong> A obra pode ficar pronta antes ou atrasar.</p>` : ""}
      ${temPrazo || temGatilho ? `<p class="suave">${PER}</p>` : ""}
      ${kmPorCategoria(lista).map((g) => {
        const ordem = [...g.trechos].sort((a, b) => (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999") || colacao.compare(nomesUf(a), nomesUf(b)) || b.km - a.km);
        return `<h2>${g.c.nome}</h2>\n      <ul class="trechos">${ordem.map((p) => linhaDoTrecho(p, esc(nomesUf(p)) + segmento(p), linkAdministracao(p.administracao))).join("\n")}</ul>`;
      }).join("\n      ")}
      <p class="acoes"><a href="../../rodovias.html">Todas as rodovias</a></p>`,
  });
  writeFileSync(new URL(`${caminho}previa.png`, dist), desenhar(r, (p) => p.rodovias.includes(r)));
}

// Uma página por estado. A pista dupla vem somada por rodovia; o resto, trecho a trecho.
const soma = (l: Trecho[]) => l.reduce((s, p) => s + p.km, 0);
const daCategoria = (l: Trecho[], ...ids: Trecho["categoria"][]) => l.filter((p) => ids.includes(p.categoria));
const kmDuplicado = (l: Trecho[]) => soma(daCategoria(l, "duplicada"));
const estados = Object.keys(UFS).map((uf) => ({ uf, lista: trechosNoEstado(trechos, uf) })).filter((e) => e.lista.length)
  .sort((a, b) => kmDuplicado(b.lista) - kmDuplicado(a.lista) || colacao.compare(UFS[a.uf]!, UFS[b.uf]!));
const avisosDePrazo = (lista: Trecho[]) => {
  const temPrazo = lista.some((p) => p.prazo || p.ano_concessao);
  return `${temPrazo ? `<p><strong>${LIMITE}</strong> A obra pode ficar pronta antes ou atrasar.</p>` : ""}
      ${temPrazo || lista.some((p) => p.categoria === "gatilho") ? `<p class="suave">${PER}</p>` : ""}`;
};
estados.forEach(({ uf, lista }, i) => {
  const caminho = paginaDoEstado(uf), frase = resumoDaRodovia(lista), onde = noEstado(uf);
  const porNome = new Map<string, Trecho[]>();
  for (const p of daCategoria(lista, "duplicada")) porNome.set(p.titulo, [...(porNome.get(p.titulo) ?? []), p]);
  gravar({
    caminho,
    titulo: `Rodovias duplicadas ${onde}`,
    descricao: `O mapa tem ${frase} ${onde}. Veja cada rodovia, as obras e os prazos.`,
    previa: `${caminho}previa.png`,
    previaTexto: `Mapa das rodovias ${onde}: ${frase}`,
    corpo: `      <h1>Rodovias duplicadas ${esc(onde)}</h1>
      <p>O mapa tem ${frase} ${esc(onde)}. É o ${i + 1}º lugar na <a href="../../estados.html">lista dos estados</a> por extensão de pista dupla.</p>
      ${totais(lista)}
      <p class="acoes"><a href="../../?uf=${uf}">Ver no mapa</a></p>
      <img class="mapa-rodovia" src="previa.png" width="1200" height="630" alt="${esc(`Mapa das rodovias ${onde}, com a cor de cada categoria`)}" />
      ${avisosDePrazo(lista)}
      <p class="suave">Nos trechos que passam da divisa, a extensão conta só a parte dentro do estado.</p>
      ${kmPorCategoria(lista).map((g) => `<h2>${g.c.nome}</h2>\n      <ul class="trechos">${g.c.id === "duplicada"
        ? [...porNome].sort(([a], [b]) => colacao.compare(a, b)).map(([nome, l]) => {
            const r = l[0]!.rodovias[0], alvo = r ? paginaDaRodovia(r) : `?trecho=${encodeURIComponent(l[0]!.id)}`;
            return `<li><div><a href="../../${esc(alvo)}">${esc(nome)}</a><span class="suave linha">${[...new Set(l.map((p) => linkAdministracao(p.administracao)))].join(", ")}</span></div><span class="km">${numero(soma(l), 1)} km</span></li>`;
          }).join("\n")
        : [...g.trechos].sort(porPrazo).map((p) => linhaDoTrecho(p, esc(p.titulo) + segmento(p), linkAdministracao(p.administracao))).join("\n")}</ul>`).join("\n      ")}
      <p class="acoes"><a href="../../estados.html">Todos os estados</a></p>`,
  });
  writeFileSync(new URL(`${caminho}previa.png`, dist), desenhar(UFS[uf]!, (p) => uf in p.ufs, uf));
});
const maiorEstado = kmDuplicado(estados[0]!.lista);
gravar({
  caminho: "estados.html",
  titulo: "Rodovias duplicadas por estado",
  descricao: "Os estados em ordem de extensão de pista dupla, com o que está em obra em cada um.",
  corpo: `      <h1>Rodovias duplicadas por estado</h1>
      ${abas("estados.html")}
      <p>Em ordem de extensão de pista dupla. O número à direita é o que já está duplicado; a barra soma também o que está em obra.</p>
      <p class="chave">${["duplicada", "em_obras"].map((id) => categoria(id as Trecho["categoria"])).map((c) => `<span>${amostra(c)}${c.nome}</span>`).join("")}</p>
      <ol class="ranking">${estados.map(({ uf, lista }) => {
        const barra = (id: Trecho["categoria"]) => {
          const v = soma(daCategoria(lista, id));
          return v ? `<i style="width:${((v / maiorEstado) * 80).toFixed(2)}%;background:${categoria(id).cor}"></i>` : "";
        };
        const obra = soma(daCategoria(lista, "em_obras"));
        return `<li><a href="${paginaDoEstado(uf)}">${esc(UFS[uf]!)}</a><span class="km">${km(kmDuplicado(lista))}</span><span class="barra-ano" aria-hidden="true">${barra("duplicada")}${barra("em_obras")}</span>${obra ? `<span class="suave linha">mais ${km(obra)} em duplicação</span>` : ""}</li>`;
      }).join("\n")}</ol>
      ${(() => {
        const fora = Object.keys(UFS).filter((u) => !estados.some((e) => e.uf === u));
        return fora.length ? `<p>Sem trechos no mapa: ${esc(new Intl.ListFormat("pt-BR").format(fora.map((u) => UFS[u]!)))}.</p>` : "";
      })()}`,
});

// Uma página por concessionária.
const ESTADUAIS = "Os prazos das concessões estaduais ainda estão sendo conferidos nos contratos.";
const concessionarias = [...new Set(trechos.map((p) => p.administracao).filter(ehConcessionaria))].sort(colacao.compare)
  .map((nome) => ({ nome, lista: trechos.filter((p) => p.administracao === nome) }));
const frente = (l: Trecho[]) => daCategoria(l, "em_obras", "prevista");
for (const { nome, lista } of concessionarias) {
  const caminho = paginaDaConcessionaria(nome), frase = resumoDaRodovia(lista), obrigacao = frente(lista);
  const ufs = [...new Set(lista.flatMap((p) => Object.keys(p.ufs)))].sort(), inicios = [...new Set(lista.flatMap((p) => p.inicio_concessao ?? []))];
  const anos = linhaDoTempo(lista), semData = soma(obrigacao.filter((p) => !p.prazo));
  gravar({
    caminho,
    titulo: `${nome}: ${obrigacao.length ? "duplicações e prazos" : "rodovias duplicadas"}`,
    descricao: `A concessionária ${nome} tem no mapa ${frase}. Veja os trechos${anos.length ? " e o prazo de cada um" : ""}.`,
    previa: `${caminho}previa.png`,
    previaTexto: `Mapa da concessionária ${nome} com ${frase}`,
    corpo: `      <h1>${esc(nome)}</h1>
      <p>A concessionária ${esc(nome)} tem no mapa ${frase}. ${ufs.length > 1 ? "Estados" : "Estado"}: ${new Intl.ListFormat("pt-BR").format(ufs.map(linkUf))}.${inicios.length === 1 ? ` Início da concessão: ${dia(inicios[0]!)}.` : ""}</p>
      ${totais(lista)}
      <p class="acoes"><a href="../../?administracao=${esc(encodeURIComponent(nome))}">Ver no mapa</a></p>
      <img class="mapa-rodovia" src="previa.png" width="1200" height="630" alt="${esc(`Mapa dos trechos da ${nome}, com a cor de cada categoria`)}" />
      ${avisosDePrazo(lista)}
      ${MOTIVO_PRAZO.has(nome) ? `<p>${MOTIVO_PRAZO.get(nome)}</p>` : semData ? `<p class="suave">${ESTADUAIS}</p>` : ""}
      ${anos.length ? `<h2>Quanto duplicar até cada ano</h2>
      <ul class="trechos">${anos.map((a) => `<li><div><b>até ${a.ano}</b><span class="suave linha">${km(a.acumulado)} acumulados</span></div><span class="km">${km(a.km)}</span></li>`).join("")}${semData ? `<li><div>Sem data no mapa</div><span class="km">${km(semData)}</span></li>` : ""}</ul>` : ""}
      ${kmPorCategoria(lista).map((g) => `<h2>${g.c.nome}</h2>\n      <ul class="trechos">${[...g.trechos].sort(porPrazo).map((p) => linhaDoTrecho(p, esc(p.titulo) + segmento(p), esc(nomesUf(p)))).join("\n")}</ul>`).join("\n      ")}
      <p class="acoes"><a href="../../concessionarias.html">Todas as concessionárias</a></p>`,
  });
  writeFileSync(new URL(`${caminho}previa.png`, dist), desenhar(nome, (p) => p.administracao === nome));
}
gravar({
  caminho: "concessionarias.html",
  titulo: "Duplicações por concessionária",
  descricao: `As ${concessionarias.length} concessionárias do mapa, com o que cada uma já tem duplicado e o que ainda precisa duplicar.`,
  corpo: `      <h1>Duplicações por concessionária</h1>
      ${abas("concessionarias.html")}
      <p>O número à direita é o que está em obra ou previsto em cada concessão. Trechos administrados por órgãos públicos, como DNIT e DERs, aparecem só no <a href="./">mapa</a> e nas páginas de rodovia e de estado.</p>
      <p class="suave">${ESTADUAIS}</p>
      <ul class="trechos">${concessionarias.map(({ nome, lista }) => {
        const dupla = kmDuplicado(lista), gat = soma(daCategoria(lista, "gatilho"));
        return `<li><div><a href="${paginaDaConcessionaria(nome)}">${esc(nome)}</a><span class="suave linha">${[dupla && `${km(dupla)} de pista dupla`, gat && `${km(gat)} por gatilho`].filter(Boolean).join(", ")}</span></div><span class="km">${km(soma(frente(lista)))}</span></li>`;
      }).join("\n")}</ul>`,
});

// Lista de rodovias: as federais e depois as de cada estado.
const grupos = new Map<string, string[]>();
for (const r of rodovias) {
  const sigla = r.slice(0, 2), nome = sigla === "BR" ? "Federais" : (UFS[sigla] ?? "Outras");
  grupos.set(nome, [...(grupos.get(nome) ?? []), r]);
}
gravar({
  caminho: "rodovias.html",
  titulo: "Todas as rodovias",
  descricao: `As ${rodovias.length} rodovias do mapa, com os trechos duplicados, em obra e com duplicação prevista de cada uma.`,
  corpo: `      <h1>Todas as rodovias</h1>
      ${abas("rodovias.html")}
      <p>Cada página tem a extensão por categoria, os prazos e a lista de trechos. Contornos e avenidas sem número de rodovia aparecem só no <a href="./">mapa</a>.</p>
      ${[...grupos].sort(([a], [b]) => Number(b === "Federais") - Number(a === "Federais") || colacao.compare(a, b))
        .map(([nome, rs]) => `<h2>${nome}</h2>\n      <ul class="rodovias">${rs.map((r) => `<li><a href="${paginaDaRodovia(r)}">${esc(r)}</a></li>`).join("")}</ul>`).join("\n      ")}`,
});

// Linha do tempo.
const obrigadas = trechos.filter((p) => p.categoria === "prevista" || p.categoria === "em_obras");
const anos = linhaDoTempo(trechos), maior = Math.max(...anos.map((a) => a.km));
const semData = obrigadas.filter((p) => !p.prazo);
const motivos: [string, Trecho[]][] = [
  ["Só o ano de concessão, porque o início não foi confirmado", semData.filter((p) => p.prazo_tipo === "ano_concessao")],
  ["Prazo a definir", semData.filter((p) => p.prazo_tipo === "a_definir")],
  ["Sem prazo no PER", semData.filter((p) => p.prazo_tipo === "sem_prazo_no_per")],
  ["Prazo não informado", semData.filter((p) => !p.prazo_tipo)],
];
const linhaDoAno = (p: Trecho, atributos = "", aviso = vence(p)) => `<li${atributos}>${amostra(categoria(p.categoria))}<div><a href="./?trecho=${esc(encodeURIComponent(p.id))}">${esc(p.titulo)}</a>
        <span class="suave linha">${esc([p.administracao, Object.keys(p.ufs).join(", ")].filter(Boolean).join(" · "))}</span><span class="linha">até ${mesAno(p.prazo!)}</span>${aviso}</div><span class="km">${numero(p.km, 1)} km</span></li>`;

/**
 * Destaque do que vence em 12 meses e do que já venceu. Quem manda é o dia da visita: a página sai pronta com a data de hoje
 * e leva escondidos os prazos dos meses seguintes, para o script rearrumar se o mapa ficar um tempo sem mudar.
 */
const agora = new Date(), esteMes = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}`, ultimoMes = somaMeses(esteMes, 12);
const comData = anos.flatMap((a) => a.trechos).filter((p) => p.prazo! <= somaMeses(esteMes, 36));
const quantos = (l: Trecho[]) => `${l.length} ${l.length === 1 ? "trecho" : "trechos"}, ${km(soma(l))}`;
function destaque(id: string, titulo: string, texto: string, l: Trecho[], escondidos: Trecho[] = []): string {
  const item = (p: Trecho, extra = "") => linhaDoAno(p, ` data-prazo="${p.prazo}" data-km="${p.km}"${extra}`, p.prazo_situacao === "data_proposta" ? PROPOSTA : "");
  return `<section id="${id}"${l.length ? "" : " hidden"}><h2>${titulo}</h2>
      <p>${texto} <b class="quantos">${quantos(l)}</b>.</p>
      <ul class="trechos com-amostra">${[...l.map((p) => item(p)), ...escondidos.map((p) => item(p, " hidden"))].join("\n")}</ul></section>`;
}
const DESTAQUES = `<script>{
  const h=new Date(),mes=(n)=>{const d=new Date(h.getFullYear(),h.getMonth()+n,1);return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")},m=mes(0),fim=mes(12);
  const v=document.getElementById("vencidos"),x=document.getElementById("proximos");
  for(const li of document.querySelectorAll("[data-prazo]")){const p=li.dataset.prazo;(p<m?v:x).querySelector("ul").append(li);li.hidden=p>fim}
  for(const s of [v,x]){const l=[...s.querySelectorAll("li:not([hidden])")],km=Math.round(l.reduce((t,e)=>t+Number(e.dataset.km),0));
    s.hidden=!l.length;s.querySelector(".quantos").textContent=l.length+(l.length===1?" trecho, ":" trechos, ")+(km?km.toLocaleString("pt-BR"):"menos de 1")+" km"}
  document.getElementById("fim").textContent="jan fev mar abr mai jun jul ago set out nov dez".split(" ")[Number(fim.slice(5))-1]+"/"+fim.slice(0,4);
}</script>`;
gravar({
  caminho: "prazos.html",
  titulo: "Linha do tempo das duplicações",
  descricao: "Quantos quilômetros de rodovia os contratos mandam duplicar até cada ano, com a lista de trechos.",
  corpo: `      <h1>Linha do tempo das duplicações</h1>
      <p>Quanto os contratos mandam duplicar e até quando, somando o que está em obra e o que está previsto.</p>
      <p><strong>${LIMITE}</strong> A obra pode ficar pronta antes ou atrasar.</p>
      <p class="suave">${PER}</p>
      <p class="chave">${CATEGORIAS.filter((c) => c.id === "em_obras" || c.id === "prevista").map((c) => `<span>${amostra(c)}${c.nome}</span>`).join("")}</p>
      ${destaque("proximos", "Prazos dos próximos 12 meses", `Trechos com limite no contrato até <span id="fim">${mesAno(ultimoMes)}</span>:`, comData.filter((p) => p.prazo! >= esteMes && p.prazo! <= ultimoMes), comData.filter((p) => p.prazo! > ultimoMes))}
      ${destaque("vencidos", "Prazo do PER vencido", "O limite passou e o trecho ainda não aparece como duplicado no mapa. Não significa que a obra parou:", comData.filter((p) => p.prazo! < esteMes))}
      ${DESTAQUES}

      <h2>Ano a ano</h2>
      <p>Toque em um ano para ver os trechos.</p>
      <div class="anos">${anos.map((a) => {
        const barra = (id: Trecho["categoria"]) => {
          const v = soma(a.trechos.filter((p) => p.categoria === id));
          return v ? `<i style="width:${((v / maior) * 100).toFixed(2)}%;background:${categoria(id).cor}"></i>` : "";
        };
        return `<details><summary><b>${a.ano}</b><span class="barra-ano" aria-hidden="true">${barra("em_obras")}${barra("prevista")}</span><span class="km">${km(a.km)}</span><span class="suave linha">${a.trechos.length} ${a.trechos.length === 1 ? "trecho" : "trechos"}, ${km(a.acumulado)} acumulados</span></summary>
      <ul class="trechos com-amostra">${a.trechos.map((p) => linhaDoAno(p)).join("\n")}</ul></details>`;
      }).join("\n      ")}</div>

      <h2>O que ficou de fora</h2>
      <p>Dos ${km(soma(obrigadas))} em obra ou previstos, ${km(soma(semData))} não têm data no mapa:</p>
      <ul>${motivos.filter(([, l]) => l.length).map(([m, l]) => `<li>${m}: ${km(soma(l))}</li>`).join("")}</ul>
      <p>Também não entram os trechos que só serão duplicados se o tráfego atingir o nível do contrato (${km(soma(trechos.filter((p) => p.categoria === "gatilho")))}, <a href="./perto-do-gatilho.html">veja quais estão mais perto</a>) nem os que ainda estão em estudo (${km(soma(trechos.filter((p) => p.categoria === "projetada")))}).</p>
      <p>As concessões estaduais ainda estão em conferência, então os totais de cada ano podem mudar.</p>`,
});

// Trechos por gatilho ao lado da contagem de tráfego do DNIT.
const trafego = json("public/dados/trafego.json") as Trafego;
const porGatilho = daCategoria(trechos, "gatilho");
const contados = porGatilho.filter((p) => trafego.trechos[p.id]), semPosto = porGatilho.filter((p) => !trafego.trechos[p.id]);
const contagens = contados.flatMap((p) => trafego.trechos[p.id]!.map((c) => ({ p, c }))).sort((a, b) => (b.c.porcentagem?.[1] ?? 0) - (a.c.porcentagem?.[1] ?? 0));
const barraGatilho = ([de, ate]: [number, number]) => `<span class="barra-ano barra-gatilho" aria-hidden="true"><i style="width:${Math.min(de, 100)}%"></i><i class="ate" style="width:${Math.max(0, Math.min(ate, 100) - de)}%"></i></span>`;
gravar({
  caminho: "perto-do-gatilho.html",
  titulo: "Quais trechos estão mais perto do gatilho",
  descricao: "O tráfego medido pelo DNIT ao lado do volume que obriga a duplicar, nos trechos previstos por gatilho.",
  corpo: `      <h1>Quais trechos estão mais perto do gatilho</h1>
      <p>Nos trechos por gatilho, a concessionária só precisa duplicar quando o tráfego atinge o volume do contrato. Aqui, esse volume aparece ao lado da contagem do DNIT.</p>
      <p><strong>${AVISO_TRAFEGO}</strong></p>
      <ol class="ranking">${contagens.map(({ p, c }) => `<li><a href="./?trecho=${esc(encodeURIComponent(p.id))}">${esc(c.rodovia)}, ${esc(textoPosto(c))}</a><span class="km">${c.porcentagem ? textoPorcentagem(c).replace(" do gatilho", "") : textoPorcentagem(c)}</span>${c.porcentagem ? barraGatilho(c.porcentagem) : ""}<span class="linha">${esc(textoContagem(c))}</span><span class="suave linha">${esc(p.administracao ?? "Administração não informada")}, trecho de ${km(p.km)}</span></li>`).join("\n")}</ol>
      <p class="suave">A parte cheia da barra é a estimativa mais baixa; a clara vai até a mais alta. A barra inteira é o gatilho.</p>

      <h2>Como a conta é feita</h2>
      <ul>
        <li>O gatilho conta veículos equivalentes, em que caminhão vale mais que carro. O DNIT conta veículos comuns, então é preciso converter.</li>
        <li>Os pesos são os do PER: carro vale 1; caminhão e ônibus de 2 ou 3 eixos, 1,5; de 4 a 6 eixos, 2; com 7 eixos ou mais, 2,5. São iguais nos seis contratos em que conferimos: Way-262, Way-153, Way-364, Via Cristais, 116 Sertões e Ecovias Cerrado. Nos outros, supomos que sejam os mesmos.</li>
        <li>Onde há posto de contagem, usamos o ano mais recente com pelo menos 240 dias contados. Os postos separam só leves, pesados até 5 eixos e pesados com 6 ou mais, por isso o resultado é uma faixa.</li>
        <li>Onde não há, usamos a planilha de tráfego de 2025 do DNIT, só nos pontos que ela marca como de contagem. Ela separa os caminhões por eixo, então o resultado é um valor aproximado, mas não informa quantos dias foram contados.</li>
        <li>O gatilho muda ao longo da rodovia. Usamos o do quilômetro da contagem quando ele foi conferido no PER; senão, o do trecho todo.</li>
        <li>A contagem mostra o movimento naquele ponto. Em outra parte do mesmo trecho, ele pode ser bem diferente.</li>
      </ul>
      <p class="suave">${PER}</p>

      <h2>Trechos sem contagem</h2>
      <p>Dos ${km(soma(porGatilho))} por gatilho, ${km(soma(semPosto))} não têm contagem recente do DNIT, que só conta em rodovias federais. São trechos, ou partes, de: ${esc(new Intl.ListFormat("pt-BR").format([...new Set(semPosto.map((p) => `${p.titulo} (${p.administracao ?? "administração não informada"})`))].sort(colacao.compare)))}.</p>
      <p class="suave">Fonte: Plano Nacional de Contagem de Tráfego (PNCT), do DNIT. Postos consultados em ${dia(trafego.consultado_em)}; planilha do VMDa de 2025.</p>`,
});

// Novidades: o que o conversor anotou em dados/novidades.json.
type Situacao = Pick<Trecho, "categoria" | "prazo_tipo" | "prazo" | "ano_concessao">;
interface Mudanca {
  tipo: "categoria" | "entrou" | "saiu" | "prazo" | "administracao";
  id: string;
  titulo: string;
  administracao: string | null;
  ufs: string[];
  km: number;
  de?: Situacao | string;
  para?: Situacao | string;
}
const historico = json("dados/novidades.json") as { data: string; mudancas: Mudanca[] }[];
const prazoDe = (s: Situacao) => textoPrazo(s as Trecho)?.valor ?? "";
const nomeDe = (s: Situacao) => `<span class="situacao">${amostra(categoria(s.categoria))}${categoria(s.categoria).nome}</span>`;
const GRUPOS: [Mudanca["tipo"], string, (m: Mudanca) => string][] = [
  ["categoria", "Mudaram de categoria", (m) => `${nomeDe(m.para as Situacao)}</span><span class="suave linha">antes: ${categoria((m.de as Situacao).categoria).nome}`],
  ["entrou", "Entraram no mapa", (m) => nomeDe(m.para as Situacao)],
  ["saiu", "Saíram do mapa", (m) => nomeDe(m.de as Situacao)],
  ["prazo", "Mudaram de prazo", (m) => `Prazo: ${esc(prazoDe(m.para as Situacao))} <span class="suave">(antes: ${esc(prazoDe(m.de as Situacao))})</span>`],
  ["administracao", "Mudaram de administração", (m) => `${esc(m.para as string)} <span class="suave">(antes: ${esc(m.de as string)})</span>`],
];
const linhaDaMudanca = (m: Mudanca, texto: (m: Mudanca) => string) => `<li><div>${m.tipo === "saiu" ? `<b>${esc(m.titulo)}</b>` : `<a href="./?trecho=${esc(encodeURIComponent(m.id))}">${esc(m.titulo)}</a>`}
        <span class="suave linha">${esc([m.administracao, m.ufs.join(", ")].filter(Boolean).join(" · "))}</span><span class="linha">${texto(m)}</span></div><span class="km">${numero(m.km, 1)} km</span></li>`;
gravar({
  caminho: "novidades.html",
  titulo: "Novidades do mapa",
  descricao: "O que mudou no mapa a cada atualização: obras entregues, trechos novos e prazos corrigidos.",
  corpo: `      <h1>Novidades do mapa</h1>
      <p>O que mudou a cada atualização. <strong>Uma mudança no mapa pode ser obra que andou ou só uma correção de dados</strong>, como um prazo conferido no contrato.</p>
      <p class="suave">${LIMITE} Diferenças de menos de 1 km no traçado não entram.</p>
      ${historico.map(({ data, mudancas }) => `<h2>${dia(data)}</h2>
      ${GRUPOS.map(([tipo, nome, texto]) => {
        const l = mudancas.filter((m) => m.tipo === tipo);
        return l.length ? `<h3>${nome}</h3>\n      <ul class="trechos">${l.map((m) => linhaDaMudanca(m, texto)).join("\n")}</ul>` : "";
      }).join("\n      ")}`).join("\n      ") || "<p>Nenhuma mudança registrada ainda.</p>"}`,
});

// O aviso de vencido só interessa às páginas com prazo.
for (const c of feitas) {
  const arq = new URL(c.endsWith("/") ? `${c}index.html` : c, dist), html = readFileSync(arq, "utf8");
  if (html.includes("data-vence")) writeFileSync(arq, html.replace("  </body>", `    ${VENCIDOS}\n  </body>`));
}
const mudou = resumo.mapa_exportado_em ? `<lastmod>${resumo.mapa_exportado_em}</lastmod>` : "";
writeFileSync(new URL("sitemap.xml", dist), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${["", "sobre.html", ...feitas].map((c) => `<url><loc>${CONFIG.endereco}${c}</loc>${mudou}</url>`).join("\n")}
</urlset>
`);
console.log(`${rodovias.length} páginas de rodovia, ${estados.length} de estado e ${concessionarias.length} de concessionária, listas, linha do tempo e novidades prontas.`);
