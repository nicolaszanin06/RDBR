import { categoria } from "../dados/categorias.ts";
import { dia, numero, textoGatilho, textoPrazo, UFS } from "../dados/formato.ts";
import { ehConcessionaria, noEstado, paginaDaConcessionaria, paginaDaRodovia, paginaDoEstado } from "../dados/rodovia.ts";
import { contagensDoTrecho } from "../dados/carregar.ts";
import type { Trecho } from "../dados/tipos.ts";
import { AVISO_TRAFEGO, textoContagem, textoPorcentagem, textoPosto } from "../dados/trafego.ts";
import { amostra } from "./amostra.ts";
import { linkDeErro } from "./erro.ts";
import { esc } from "./html.ts";
import { placa } from "./placa.ts";

const NAO_INFORMADO = "não informado";
const PER = '<p class="suave">PER é o Programa de Exploração da Rodovia, anexo do contrato de concessão que lista as obras e os prazos.</p>';

export interface AcoesFicha {
  enquadrar: () => void;
  voltar: () => void;
  /** Abre o compartilhamento do aparelho ou copia o link; devolve o que dizer à pessoa. */
  compartilhar: () => Promise<string>;
  veioDaLista: boolean;
  /** Ponto do trecho para abrir no satélite, [lon, lat]. */
  ponto: [number, number];
}

export function mostrarFicha(raiz: HTMLElement, p: Trecho, acoes: AcoesFicha) {
  const c = categoria(p.categoria);
  const prazo = textoPrazo(p);
  const ufs = Object.entries(p.ufs);
  const linhas: [string, string][] = [
    ["Administração", p.administracao ?? NAO_INFORMADO],
    [
      ufs.length > 1 ? "Estados" : "Estado",
      ufs.map(([u, km]) => (UFS[u] ?? u) + (ufs.length > 1 ? ` (${numero(km, 1)} km)` : "")).join(", ") || NAO_INFORMADO,
    ],
    ["Extensão", `cerca de ${numero(p.km, 1)} km`],
  ];
  /** O que fica recolhido. */
  const detalhes: [string, string][] = [];
  if (p.prazo && p.ano_concessao) detalhes.push(["Ano do prazo", `${p.ano_concessao}º ano de concessão`]);
  if (p.segmento_per) detalhes.push(["Segmento no PER", p.segmento_per]);
  else if (p.km_per !== null) detalhes.push(["Extensão no PER", `${numero(p.km_per, 1)} km`]);
  if (p.fonte) detalhes.push(["Fonte", p.fonte]);
  if (p.inicio_concessao) detalhes.push(["Início da concessão", dia(p.inicio_concessao)]);

  const quadro = (rotulo: string, valor: string, avisos: string[]) =>
    `<div class="quadro"><span>${rotulo}</span><strong>${esc(valor)}</strong>${avisos.map((a) => `<p>${esc(a)}</p>`).join("")}</div>`;
  const usaPer = p.fonte !== null || p.prazo_tipo === "ano_concessao" || p.prazo_tipo === "sem_prazo_no_per" || p.categoria === "gatilho";

  const lista = (l: [string, string][]) => (l.length ? `<dl>${l.map(([t, d]) => `<dt>${t}</dt><dd>${esc(d)}</dd>`).join("")}</dl>` : "");
  const notas = p.notas.length ? `<h3>Notas</h3>${p.notas.map((n) => `<p>${esc(n)}</p>`).join("")}` : "";
  // Prazo em discussão: a nota traz a data do contrato e precisa ficar à vista.
  const notaAVista = p.prazo_situacao !== null;
  const perAVista = usaPer && (notaAVista || /PER/.test([prazo?.valor, ...(prazo?.avisos ?? [])].join()));
  const gatilho = p.categoria === "gatilho";
  const recolhido = lista(detalhes) + (notaAVista ? "" : notas) + (gatilho ? '<div class="trafego"></div>' : "") +
    (usaPer && !perAVista ? PER : "");

  raiz.innerHTML = `
    <button type="button" class="voltar${acoes.veioDaLista ? " da-lista" : ""}" data-acao="voltar">${acoes.veioDaLista ? "Voltar à lista" : "Voltar"}</button>
    <h2 tabindex="-1">${p.rodovias.map(placa).join("")}${esc(p.titulo)}</h2>
    <p class="etiqueta">${amostra(c)}${c.nome}</p>
    ${prazo ? quadro("Prazo para duplicar", prazo.valor, prazo.avisos) : ""}
    ${gatilho ? quadro("Só duplica se o tráfego atingir", textoGatilho(p.gatilho_vdmaeq), []) : ""}
    ${lista(linhas)}
    ${notaAVista ? notas : ""}
    ${perAVista ? PER : ""}
    ${recolhido ? `<details class="detalhes"><summary>${gatilho ? "Ver tráfego medido, fonte e notas" : "Ver fonte e detalhes"}</summary>${recolhido}</details>` : ""}
    <div class="acoes">
      <button type="button" data-acao="enquadrar">Aproximar</button>
      <button type="button" data-acao="compartilhar">Compartilhar</button>
      <a href="https://www.google.com/maps?q=${acoes.ponto[1]},${acoes.ponto[0]}&amp;t=k&amp;z=15" target="_blank" rel="noopener">Ver no satélite</a>
    </div>
    <p class="copiado" role="status"></p>
    <p class="saiba-mais">${[
      ...p.rodovias.map((r) => [paginaDaRodovia(r), `Tudo sobre a ${r}`]),
      ...(ehConcessionaria(p.administracao) ? [[paginaDaConcessionaria(p.administracao), `Tudo da ${p.administracao}`]] : []),
      ...ufs.map(([u]) => [paginaDoEstado(u), `Rodovias duplicadas ${noEstado(u)}`]),
    ].map(([href, texto]) => `<a href="./${href}">${esc(texto!)}</a>`).join("")}<a href="${esc(linkDeErro(`${p.titulo} (${ufs.map(([u]) => u).join(", ")})`, `${c.nome}, ${p.administracao ?? "administração não informada"}, ${numero(p.km, 1)} km`, `?trecho=${encodeURIComponent(p.id)}`))}">Achou um erro?</a></p>`;
  raiz.querySelector("[data-acao=voltar]")!.addEventListener("click", acoes.voltar);
  raiz.querySelector("[data-acao=compartilhar]")!.addEventListener("click", async () => {
    const recado = raiz.querySelector(".copiado")!;
    recado.textContent = await acoes.compartilhar();
  });
  raiz.querySelector("[data-acao=enquadrar]")!.addEventListener("click", acoes.enquadrar);
  raiz.querySelector("h2")!.focus({ preventScroll: true });
  const trafego = raiz.querySelector(".trafego");
  // Se outra ficha abrir antes da resposta, este elemento já saiu da tela e não há o que desfazer.
  if (trafego) void contagensDoTrecho(p.id).then((l) => {
    if (!l) return;
    trafego.innerHTML = `<h3>Tráfego medido neste trecho</h3>${
      l.length
        ? `${l.map((c) => `<p><b>${esc(textoPosto(c))}: ${textoPorcentagem(c)}</b><br />${esc(textoContagem(c))}</p>`).join("")}<p class="suave">${AVISO_TRAFEGO} <a href="./perto-do-gatilho.html">Como a conta é feita</a>.</p>`
        : '<p>O DNIT não tem contagem recente neste trecho. <a href="./perto-do-gatilho.html">Veja os trechos que têm</a>.</p>'
    }`;
  });
}
