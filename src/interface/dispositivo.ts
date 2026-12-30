import { AVISO_APROXIMADO, type Dispositivo, GRUPOS, prazoDoDispositivo } from "../dados/dispositivos.ts";
import { numero, UFS } from "../dados/formato.ts";
import { paginaDaConcessionaria } from "../dados/rodovia.ts";
import { esc } from "./html.ts";
import { linkDeErro } from "./erro.ts";

/** Símbolo da legenda, igual ao do mapa. */
export const simbolo = (traco: string) =>
  `<svg class="simbolo" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#fff" stroke="currentColor" stroke-width="1.5"/><path d="${traco}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export function mostrarDispositivo(raiz: HTMLElement, d: Dispositivo, inicio: string | undefined, voltar: () => void) {
  const onde = [d.rodovia, d.km === null ? "" : `km ${numero(d.km, 1)}`].filter(Boolean).join(", ") || "local não informado";
  const linhas = [
    ["Onde", onde],
    ...(d.aproximado ? [["Posição", "aproximada"]] : []),
    ["Estado", (d.uf && UFS[d.uf]) || "não informado"],
    ["Concessionária", d.administracao],
    ["Obra", d.melhoria ? "melhoria de um que já existe" : "implantação"],
    ...(inicio && d.ano ? [["Ano do prazo", `${d.ano}º ano de concessão`]] : []),
    ["Fonte", `PER, p. ${d.pagina}`],
  ];
  raiz.innerHTML = `
    <button type="button" class="voltar">Voltar</button>
    <h2 tabindex="-1">${esc(d.tipo)}</h2>
    <p class="etiqueta">${simbolo(GRUPOS.find((g) => g.id === d.grupo)!.traco)}Dispositivo previsto em contrato</p>
    <div class="quadro"><span>Prazo no contrato</span><strong>${esc(prazoDoDispositivo(d, inicio))}</strong><p>É o limite do contrato, não uma previsão de entrega. O site não acompanha se a obra já foi feita.</p></div>
    <dl>${linhas.map(([t, v]) => `<dt>${t}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
    <div class="acoes">
      <a href="https://www.google.com/maps?q=${d.lat},${d.lon}&amp;t=k&amp;z=17" target="_blank" rel="noopener">Ver no satélite</a>
      <a href="${esc(linkDeErro(`${d.tipo}, ${onde}`, `${d.administracao}, PER, p. ${d.pagina}`, `?dispositivos=1&mapa=${d.lat},${d.lon},14`))}">Achou um erro?</a>
    </div>
    <p class="saiba-mais"><a href="./${paginaDaConcessionaria(d.administracao)}#dispositivos">Todos os da ${esc(d.administracao)}</a></p>
    <p class="suave">${d.aproximado ? AVISO_APROXIMADO : "A posição é a coordenada escrita no contrato."} PER é o Programa de Exploração da Rodovia, anexo do contrato de concessão que lista as obras e os prazos.</p>`;
  raiz.querySelector(".voltar")!.addEventListener("click", voltar);
  raiz.querySelector("h2")!.focus({ preventScroll: true });
}
