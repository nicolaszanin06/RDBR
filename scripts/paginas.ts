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
import { AVISO_APROXIMADO, type Dispositivo, GRUPOS as DISPOSITIVOS, iniciosDeConcessao, prazoDoDispositivo } from "../src/dados/dispositivos.ts";
import type { Trecho, Trechos } from "../src/dados/tipos.ts";
import { AVISO_TRAFEGO, textoContagem, textoPorcentagem, textoPosto, type Trafego } from "../src/dados/trafego.ts";
import { amostra } from "../src/interface/amostra.ts";
import { menu } from "../src/menu.ts";
import { simbolo } from "../src/interface/dispositivo.ts";
import { placa } from "../src/interface/placa.ts";
import { esc } from "../src/interface/html.ts";
import { planilha } from "./planilha.ts";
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
      ${menu(caminho, acima)}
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
const quantasPartes = (lista: Trecho[]) => kmPorCategoria(lista).length;

/** Barra com a parte de cada categoria. Sem escala, ocupa a largura toda; com ela, o comprimento compara uma linha com a outra. */
const barra = (lista: Trecho[], maior = 0) => {
  const partes = kmPorCategoria(lista), total = partes.reduce((s, g) => s + g.km, 0);
  return `<span class="barra-ano progresso" aria-hidden="true"${maior ? ` style="width:${Math.max(1, (100 * total) / maior).toFixed(1)}%"` : ""}>${partes.map((g) => `<i class="${g.c.id}" style="flex-grow:${g.km.toFixed(1)}"></i>`).join("")}</span>`;
};

/** Quanto já está duplicado. Só aparece quando há mais de uma categoria para comparar. */
function progresso(deQue: string, lista: Trecho[]): string {
  const feito = porcentagemDuplicada(lista), total = lista.reduce((s, t) => s + t.km, 0);
  if (quantasPartes(lista) < 2) return "";
  return `<p class="placar">${feito ? `<strong>${feito}%</strong> <span>já ${feito === 1 ? "é" : "são"} de pista dupla, dos ${km(total)} ${deQue}</span>` : `<span>Nenhum dos ${km(total)} ${deQue} é de pista dupla ainda</span>`}</p>
      ${barra(lista)}
      ${SO_DO_MAPA}`;
}

/** Os trechos de cada categoria, com o total à vista. As listas longas começam fechadas. */
const porCategoria = (lista: Trecho[], itens: (g: ReturnType<typeof kmPorCategoria>[number]) => string[]) =>
  `<div class="anos por-categoria">${kmPorCategoria(lista).map((g) => {
    const l = itens(g);
    return `<details${l.length <= 8 ? " open" : ""}><summary>${amostra(g.c)}<h2>${g.c.nome}</h2><span class="km">${km(g.km)}</span></summary>
      <ul class="trechos">${l.join("\n")}</ul></details>`;
  }).join("\n      ")}</div>`;
const SO_DO_MAPA = `<p class="suave">A conta é só do que está no mapa. Pista simples sem plano de duplicação não fica no mapa e não entra nela.</p>`;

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
          p.prazo_situacao === "adiamento_em_analise" ? '<span class="suave linha">Há um pedido de adiamento em análise. O prazo continua valendo até a agência reguladora decidir.</span>' : ""
        }</div><span class="km">${numero(p.km, 1)} km</span></li>`;
}

// Passarelas, trevos e retornos lidos nos PERs pelo scripts/dispositivos.py.
const dispositivos = json("public/dados/dispositivos.json") as Dispositivo[];
const inicios = iniciosDeConcessao(trechos);
const doContrato = (nome: string) => dispositivos.filter((d) => d.administracao === nome);
const quantosDe = (l: Dispositivo[]) => DISPOSITIVOS.map((g) => ({ g, l: l.filter((d) => d.grupo === g.id) })).filter((x) => x.l.length);
const LIMITE_DISPOSITIVO = "O prazo é o limite do contrato, não uma previsão de entrega, e o site não acompanha se a obra já foi feita.";
const ondeFica = (d: Dispositivo) => [d.rodovia, d.km === null ? "" : `km ${numero(d.km, 1)}`].filter(Boolean).join(", ") || "Local não informado";
function secaoDispositivos(nome: string): string {
  const l = doContrato(nome);
  if (!l.length) return "";
  return `<h2 id="dispositivos">Dispositivos previstos no contrato</h2>
      <p>Achamos ${numero(l.length)} dispositivos no PER desta concessão. ${LIMITE_DISPOSITIVO}${l.every((d) => d.aproximado) ? ` ${AVISO_APROXIMADO}` : ""}</p>
      <div class="anos dispositivos-lista">${quantosDe(l).map(({ g, l }) => `<details><summary>${simbolo(g.traco)}<b>${g.nome}</b><span class="km">${numero(l.length)}</span></summary>
      <ul class="trechos">${[...l].sort((a, b) => (a.ano ?? 99) - (b.ano ?? 99) || colacao.compare(ondeFica(a), ondeFica(b))).map((d) => `<li><div><a href="../../?dispositivos=1&amp;mapa=${d.lat},${d.lon},14">${esc(ondeFica(d))}</a><span class="suave linha">${esc(d.tipo)}${d.melhoria ? ", melhoria" : ""} · PER, p. ${d.pagina}</span></div><span>${esc(prazoDoDispositivo(d, inicios.get(nome)))}</span></li>`).join("\n")}</ul></details>`).join("\n")}</div>`;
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
    corpo: `      <h1 class="com-placa">${placa(r)}${soDuplicada ? `${esc(r)}: trechos duplicados` : `Duplicação da ${esc(r)}`}</h1>
      <p>A ${esc(r)} tem no mapa ${frase}. ${ufs.length > 1 ? "Estados" : "Estado"}: ${new Intl.ListFormat("pt-BR").format(ufs.map(linkUf))}.</p>
      ${progresso(`da ${esc(r)} no mapa`, lista)}
      <p class="acoes"><a href="../../?rodovia=${esc(encodeURIComponent(r))}">Ver a ${esc(r)} no mapa</a></p>
      <img class="mapa-rodovia" src="previa.png" width="1200" height="630" alt="${esc(`Mapa da ${r}, com a cor de cada categoria`)}" />
      ${temPrazo ? `<p><strong>${LIMITE}</strong> A obra pode ficar pronta antes ou atrasar.</p>` : ""}
      ${temPrazo || temGatilho ? `<p class="suave">${PER}</p>` : ""}
      ${porCategoria(lista, (g) => [...g.trechos]
        .sort((a, b) => (a.prazo ?? "9999").localeCompare(b.prazo ?? "9999") || colacao.compare(nomesUf(a), nomesUf(b)) || b.km - a.km)
        .map((p) => linhaDoTrecho(p, esc(nomesUf(p)) + segmento(p), linkAdministracao(p.administracao))))}
      <p class="acoes"><a href="../../rodovias.html">Todas as rodovias</a></p>`,
  });
  writeFileSync(new URL(`${caminho}previa.png`, dist), desenhar(r, (p) => p.rodovias.includes(r), kmPorCategoria(lista)));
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
      ${progresso(`no mapa ${esc(onde)}`, lista)}
      <p class="acoes"><a href="../../?uf=${uf}">Ver no mapa</a></p>
      <img class="mapa-rodovia" src="previa.png" width="1200" height="630" alt="${esc(`Mapa das rodovias ${onde}, com a cor de cada categoria`)}" />
      ${avisosDePrazo(lista)}
      <p class="suave">Nos trechos que passam da divisa, a extensão conta só a parte dentro do estado.</p>
      ${porCategoria(lista, (g) => g.c.id === "duplicada"
        ? [...porNome].sort(([a], [b]) => colacao.compare(a, b)).map(([nome, l]) => {
            const r = l[0]!.rodovias[0], alvo = r ? paginaDaRodovia(r) : `?trecho=${encodeURIComponent(l[0]!.id)}`;
            return `<li><div><a href="../../${esc(alvo)}">${esc(nome)}</a><span class="suave linha">${[...new Set(l.map((p) => linkAdministracao(p.administracao)))].join(", ")}</span></div><span class="km">${numero(soma(l), 1)} km</span></li>`;
          })
        : [...g.trechos].sort(porPrazo).map((p) => linhaDoTrecho(p, esc(p.titulo) + segmento(p), linkAdministracao(p.administracao))))}
      <p class="acoes"><a href="../../estados.html">Todos os estados</a></p>`,
  });
  writeFileSync(new URL(`${caminho}previa.png`, dist), desenhar(UFS[uf]!, (p) => uf in p.ufs, kmPorCategoria(lista), uf));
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
      ${progresso("da concessão no mapa", lista)}
      <p class="acoes"><a href="../../?administracao=${esc(encodeURIComponent(nome))}">Ver no mapa</a></p>
      <img class="mapa-rodovia" src="previa.png" width="1200" height="630" alt="${esc(`Mapa dos trechos da ${nome}, com a cor de cada categoria`)}" />
      ${avisosDePrazo(lista)}
      ${MOTIVO_PRAZO.has(nome) ? `<p>${MOTIVO_PRAZO.get(nome)}</p>` : semData ? `<p class="suave">${ESTADUAIS}</p>` : ""}
      ${anos.length ? `<h2>Quanto duplicar até cada ano</h2>
      <ul class="trechos">${anos.map((a) => `<li><div><b>até ${a.ano}</b><span class="suave linha">${km(a.acumulado)} acumulados</span></div><span class="km">${km(a.km)}</span></li>`).join("")}${semData ? `<li><div>Sem data no mapa</div><span class="km">${km(semData)}</span></li>` : ""}</ul>` : ""}
      ${porCategoria(lista, (g) => [...g.trechos].sort(porPrazo).map((p) => linhaDoTrecho(p, esc(p.titulo) + segmento(p), esc(nomesUf(p)))))}
      ${secaoDispositivos(nome)}
      <p class="acoes"><a href="../../concessionarias.html">Todas as concessionárias</a></p>`,
  });
  writeFileSync(new URL(`${caminho}previa.png`, dist), desenhar(nome, (p) => p.administracao === nome, kmPorCategoria(lista)));
}
const maiorConcessao = Math.max(...concessionarias.map((c) => soma(c.lista)));
const CHAVE = `<p class="chave">${CATEGORIAS.map((c) => `<span>${amostra(c)}${c.nome}</span>`).join("")}</p>`;
gravar({
  caminho: "concessionarias.html",
  titulo: "Duplicações por concessionária",
  descricao: `As ${concessionarias.length} concessionárias do mapa, com o que cada uma já tem duplicado e o que ainda precisa duplicar.`,
  corpo: `      <h1>Duplicações por concessionária</h1>
      ${abas("concessionarias.html")}
      <p>O número à direita é o que está em obra ou previsto em cada concessão, e o comprimento da barra é tudo o que ela tem no mapa. Trechos administrados por órgãos públicos, como DNIT e DERs, aparecem só no <a href="./">mapa</a> e nas páginas de rodovia e de estado.</p>
      <p class="suave">${ESTADUAIS}</p>
      ${CHAVE}
      <ul class="ranking">${concessionarias.map(({ nome, lista }) => {
        const dupla = kmDuplicado(lista), gat = soma(daCategoria(lista, "gatilho"));
        return `<li><a href="${paginaDaConcessionaria(nome)}">${esc(nome)}</a><span class="km">${frente(lista).length ? km(soma(frente(lista))) : ""}</span>${barra(lista, maiorConcessao)}<span class="suave linha">${[dupla && `${km(dupla)} de pista dupla`, gat && `${km(gat)} por gatilho`].filter(Boolean).join(", ")}</span></li>`;
      }).join("\n")}</ul>`,
});

// Lista de rodovias: as federais e depois as de cada estado.
const grupos = new Map<string, string[]>();
for (const r of rodovias) {
  const sigla = r.slice(0, 2), nome = sigla === "BR" ? "Federais" : (UFS[sigla] ?? "Outras");
  grupos.set(nome, [...(grupos.get(nome) ?? []), r]);
}
/** "br 116", "br116" e "116" acham a BR-116. Sem texto, cada grupo volta a como estava. */
const PROCURAR = `<script>{
  const c=document.getElementById("procurar"),g=[...document.querySelectorAll(".grupo")],abertos=g.map((d)=>d.open),so=(t)=>t.toLowerCase().replace(/[^a-z0-9]/g,"");let antes="";
  c.addEventListener("input",()=>{const t=so(c.value);if(!antes)g.forEach((d,i)=>abertos[i]=d.open);let n=0;
    g.forEach((d,i)=>{let k=0;for(const li of d.querySelectorAll("li")){li.hidden=!so(li.dataset.nome).includes(t);if(!li.hidden)k++}d.hidden=!k;d.open=t?k>0:abertos[i];n+=k});
    document.getElementById("nada").hidden=n>0;antes=t});
}</script>`;
gravar({
  caminho: "rodovias.html",
  titulo: "Todas as rodovias",
  descricao: `As ${rodovias.length} rodovias do mapa, com os trechos duplicados, em obra e com duplicação prevista de cada uma.`,
  corpo: `      <h1>Todas as rodovias</h1>
      ${abas("rodovias.html")}
      <p>Cada página tem a extensão por categoria, os prazos e a lista de trechos. Contornos e avenidas sem número de rodovia aparecem só no <a href="./">mapa</a>.</p>
      <p class="suave">A porcentagem é quanto do que está no mapa já é de pista dupla. Pista simples sem plano de duplicação não entra na conta.</p>
      ${CHAVE}
      <p class="procurar"><label for="procurar">Procurar rodovia</label><input id="procurar" type="search" placeholder="BR-116, SP-304…" autocomplete="off" /></p>
      <p id="nada" role="status" hidden>Nenhuma rodovia com esse nome no mapa.</p>
      ${[...grupos].sort(([a], [b]) => Number(b === "Federais") - Number(a === "Federais") || colacao.compare(a, b))
        .map(([nome, rs]) => `<details class="grupo"${nome === "Federais" ? " open" : ""}><summary><h2>${nome}</h2><span class="suave">${rs.length} ${rs.length === 1 ? "rodovia" : "rodovias"}</span></summary>
      <ul class="rodovias">${rs.map((r) => {
        const l = trechos.filter((p) => p.rodovias.includes(r));
        return `<li data-nome="${esc(r)}"><a href="${paginaDaRodovia(r)}">${placa(r)}<span><b>${esc(r)}</b><span class="km">${porcentagemDuplicada(l)}%</span>${barra(l)}<span class="suave linha">${km(soma(l))} no mapa</span></span></a></li>`;
      }).join("\n")}</ul></details>`).join("\n      ")}
      ${PROCURAR}`,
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

// Dispositivos por contrato.
const nomesNoMapa = new Set(concessionarias.map((c) => c.nome));
const semPagina = [...new Set(dispositivos.map((d) => d.administracao))].filter((n) => !nomesNoMapa.has(n));
if (semPagina.length) console.warn(`AVISO: há dispositivos de ${semPagina.join(", ")}, que não está mais no mapa com esse nome. Ajuste CONTRATOS em scripts/dispositivos.py.`);
const comDispositivos = [...new Set(dispositivos.map((d) => d.administracao))].map((nome) => ({ nome, l: doContrato(nome) })).sort((a, b) => b.l.length - a.l.length);
gravar({
  caminho: "dispositivos.html",
  titulo: "Passarelas, trevos e retornos previstos em contrato",
  descricao: `${numero(dispositivos.length)} passarelas, trevos, retornos e rotatórias que os contratos de concessão mandam construir ou melhorar, com a posição e o prazo.`,
  corpo: `      <h1>Passarelas, trevos e retornos previstos em contrato</h1>
      <p>Lemos as tabelas do PER de ${comDispositivos.length} concessões e achamos ${numero(dispositivos.length)} dispositivos. ${LIMITE_DISPOSITIVO}</p>
      <p>A posição é a coordenada escrita no contrato. Em ${numero(dispositivos.filter((d) => d.aproximado).length)} deles o contrato só dá o quilômetro: aí ela foi calculada pelo sistema do DNIT, corrigida pelas placas de quilômetro do OpenStreetMap quando havia, e pode errar por mais de 1 km. A ficha avisa.</p>
      <p class="suave">${PER}</p>
      <ul class="categorias">${quantosDe(dispositivos).map(({ g, l }) => `<li>${simbolo(g.traco)}<b>${g.nome}</b><span class="km">${numero(l.length)}</span></li>`).join("")}</ul>
      <p class="acoes"><a href="./?dispositivos=1">Ver no mapa</a><a href="./dados/dispositivos.csv" download>Baixar a planilha</a></p>

      <h2>Por concessionária</h2>
      <ul class="trechos">${comDispositivos.map(({ nome, l }) => `<li><div>${nomesNoMapa.has(nome) ? `<a href="./${paginaDaConcessionaria(nome)}#dispositivos">${esc(nome)}</a>` : esc(nome)}<span class="suave linha">${quantosDe(l).map(({ g, l }) => `${g.nome.replace(" e passagens em desnível", "")}: ${numero(l.length)}`).join(" · ")}</span></div><span class="km">${numero(l.length)}</span></li>`).join("\n")}</ul>

      <h2>O que ficou de fora</h2>
      <ul>
        <li>Ecovias Cerrado: o contrato localiza quase tudo pelo nome do lugar, e os retornos só serão definidos na obra.</li>
        <li>Ecovias Minas Goiás: as obras do contrato tinham prazo até 2020 e a duplicação já foi concluída.</li>
        <li>Os contornos, a MS-040, a MS-338 e a MS-395 da Caminhos da Celulose, que não dá para localizar pelo quilômetro.</li>
        <li>O que o contrato manda só estudar ou projetar, sem obrigação de construir.</li>
        <li>As concessões estaduais, menos CSG, Rota de Santa Maria e Caminhos da Celulose, e os contratos que ainda não lemos.</li>
        <li>Pontes, viadutos sem ligação entre as pistas, acessos, pontos de ônibus e vias marginais.</li>
      </ul>
      <p>Uma concessão com poucos dispositivos aqui não é, por isso, a que menos vai construir. A leitura é em parte automática, em parte copiada à mão, e foi conferida por amostragem. Em 18 dispositivos o ano não pôde ser lido, e a ficha manda olhar a página do PER.</p>`.replace("Em 18", `Em ${dispositivos.filter((d) => !d.ano).length}`),
});

// Planilhas para baixar.
const MARCA_BOM = "\ufeff";
mkdirSync(new URL("dados/", dist), { recursive: true });
writeFileSync(new URL("dados/trechos.csv", dist), MARCA_BOM + planilha(
  ["Trecho", "Rodovias", "Categoria", "Administração", "Estados", "Extensão (km)", "Prazo do contrato", "Observação do prazo", "Ano de concessão", "Início da concessão", "Segmento no PER", "Gatilho", "Fonte", "Notas", "Link", "Dados de"],
  [...trechos].sort((a, b) => colacao.compare(a.titulo, b.titulo) || b.km - a.km).map((p) => {
    const prazo = textoPrazo(p);
    return [p.titulo, p.rodovias.join(", "), categoria(p.categoria).nome, p.administracao ?? "não informado", Object.keys(p.ufs).join(", "), p.km, prazo?.valor ?? "", prazo?.avisos.filter((a) => !a.startsWith("Prazo do PER vencido")).join(" ") ?? "",
      p.ano_concessao, p.inicio_concessao && dia(p.inicio_concessao), p.segmento_per, p.categoria === "gatilho" ? textoGatilho(p.gatilho_vdmaeq) : "", p.fonte, p.notas.join(" "),
      `${CONFIG.endereco}?trecho=${encodeURIComponent(p.id)}`, resumo.mapa_exportado_em && dia(resumo.mapa_exportado_em)];
  })));
writeFileSync(new URL("dados/dispositivos.csv", dist), MARCA_BOM + planilha(
  ["Dispositivo", "Obra", "Rodovia", "Km", "Estado", "Concessionária", "Limite do contrato", "Ano de concessão", "Página do PER", "Latitude", "Longitude", "Posição"],
  dispositivos.map((d) => [d.tipo, d.melhoria ? "melhoria" : "implantação", d.rodovia ?? "não informado", d.km, d.uf ?? "não informado", d.administracao, prazoDoDispositivo(d, inicios.get(d.administracao)), d.ano, d.pagina, d.lat, d.lon, d.aproximado ? "aproximada, calculada pelo km" : "do contrato"])));

// Código para pôr o mapa em outro site.
gravar({
  caminho: "incorporar.html",
  titulo: "Pôr o mapa no seu site",
  descricao: "Código pronto para mostrar o mapa das rodovias duplicadas em outro site, inteiro ou filtrado.",
  corpo: `      <h1>Pôr o mapa no seu site</h1>
      <p>Copie o código e cole na página, no modo HTML. O mapa se atualiza sozinho.</p>
      <div class="incorporar">
        <label>O que mostrar<select id="o-que"><option value="">O Brasil inteiro</option>
          <optgroup label="Estados">${estados.map((e) => e.uf).sort((a, b) => colacao.compare(UFS[a]!, UFS[b]!)).map((u) => `<option value="uf=${u}">${esc(UFS[u]!)}</option>`).join("")}</optgroup>
          <optgroup label="Concessionárias">${concessionarias.map((c) => `<option value="administracao=${esc(encodeURIComponent(c.nome))}">${esc(c.nome)}</option>`).join("")}</optgroup>
          <optgroup label="Rodovias">${rodovias.map((r) => `<option value="rodovia=${esc(encodeURIComponent(r))}">${esc(r)}</option>`).join("")}</optgroup></select></label>
        <label>Altura, em pixels<input id="altura" type="number" min="300" max="1200" step="50" value="500" /></label>
      </div>
      <label for="codigo">Código</label>
      <textarea id="codigo" class="codigo" rows="4" readonly spellcheck="false"></textarea>
      <p class="acoes"><button type="button" id="copiar-codigo">Copiar o código</button></p>
      <p id="copiado" role="status"></p>
      <h2>Como fica</h2>
      <iframe id="amostra-mapa" class="amostra-mapa" title="Mapa de Rodovias Duplicadas do Brasil" height="500" loading="lazy"></iframe>
      <script>{
        const v=(i)=>document.getElementById(i),quadro=v("amostra-mapa");
        const fazer=()=>{const q="?incorporar=1"+(v("o-que").value?"&"+v("o-que").value:""),h=Math.min(1200,Math.max(300,Number(v("altura").value)||500));
          v("codigo").value='<iframe src="${CONFIG.endereco}'+q.replaceAll("&","&amp;")+'" width="100%" height="'+h+'" style="border:0" loading="lazy" title="Mapa de Rodovias Duplicadas do Brasil"></iframe>';
          quadro.height=h;if(quadro.getAttribute("src")!=="./"+q)quadro.src="./"+q;v("copiado").textContent=""};
        v("o-que").addEventListener("change",fazer);v("altura").addEventListener("change",fazer);fazer();
        v("copiar-codigo").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(v("codigo").value);v("copiado").textContent="Código copiado."}catch{v("codigo").select();v("copiado").textContent="Selecionei o código: copie com Ctrl+C."}});
      }</script>`,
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
      ${historico.map(({ data, mudancas }, i) => `<details class="grupo"${i ? "" : " open"}><summary><h2>${dia(data)}</h2><span class="suave">${mudancas.length} ${mudancas.length === 1 ? "mudança" : "mudanças"}</span></summary>
      ${GRUPOS.map(([tipo, nome, texto]) => {
        const l = mudancas.filter((m) => m.tipo === tipo);
        return l.length ? `<h3>${nome}</h3>\n      <ul class="trechos">${l.map((m) => linhaDaMudanca(m, texto)).join("\n")}</ul>` : "";
      }).join("\n      ")}</details>`).join("\n      ") || "<p>Nenhuma mudança registrada ainda.</p>"}`,
});

// O aviso de vencido só interessa às páginas com prazo.
for (const c of feitas) {
  const arq = new URL(c.endsWith("/") ? `${c}index.html` : c, dist), html = readFileSync(arq, "utf8");
  if (html.includes("data-vence")) writeFileSync(arq, html.replace("  </body>", `    ${VENCIDOS}\n  </body>`));
}
const mudou = resumo.mapa_exportado_em ? `<lastmod>${resumo.mapa_exportado_em}</lastmod>` : "";
writeFileSync(new URL("sitemap.xml", dist), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${["", "sobre.html", "viagem.html", ...feitas].map((c) => `<url><loc>${CONFIG.endereco}${c}</loc>${mudou}</url>`).join("\n")}
</urlset>
`);
console.log(`${rodovias.length} páginas de rodovia, ${estados.length} de estado e ${concessionarias.length} de concessionária, listas, linha do tempo e novidades prontas.`);
