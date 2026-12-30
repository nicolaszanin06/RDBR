import { UFS } from "../dados/formato.ts";
import { type Filtros, type OpcoesFiltro, SEM_ADMINISTRACAO } from "../dados/filtros.ts";
import { celular, esc } from "./html.ts";

type Campo = "uf" | "rodovia" | "administracao" | "prazo";

/** O que mostra cada campo vazio: [ao lado do rótulo, no computador; depois de escolhido, no celular]. */
const VAZIO: Record<Campo, [string, string]> = {
  uf: ["Todos", "Todos os estados"], rodovia: ["Todas", "Todas as rodovias"], administracao: ["Todas", "Todas as administrações"], prazo: ["Qualquer", "Qualquer prazo"],
};
const ROTULO: Record<Campo, string> = { uf: "Estado", rodovia: "Rodovia", administracao: "Administração", prazo: "Prazo do contrato" };

/** Os quatro campos, sempre à vista: uma grade embaixo da busca no computador, uma fileira de botões sobre o mapa no celular. */
export function montarFiltros(raiz: HTMLElement, o: OpcoesFiltro, aoMudar: (f: Partial<Filtros>) => void) {
  const op = (valor: string, texto = valor) => `<option value="${esc(valor)}">${esc(texto)}</option>`;
  const campo = (id: Campo, itens: string) => `<label><span>${ROTULO[id]}</span><select data-campo="${id}">${op("", VAZIO[id][0])}${itens}</select></label>`;
  const ufs = [...o.ufs].sort((a, b) => UFS[a]!.localeCompare(UFS[b]!, "pt-BR"));
  raiz.innerHTML =
    campo("uf", ufs.map((u) => op(u, UFS[u])).join("")) +
    campo("rodovia", o.rodovias.map((r) => op(r)).join("")) +
    campo("administracao", o.administracoes.map((a) => op(a)).join("") +
      (o.temSemAdministracao ? op(SEM_ADMINISTRACAO, "Não informada") : "")) +
    campo("prazo", op("vencido", "Vencido") + op("sem-data", "Sem data") +
      o.anos.map((a) => op(`ate-${a}`, `Até ${a}`)).join(""));
  const selects = [...raiz.querySelectorAll<HTMLSelectElement>("select")];
  raiz.addEventListener("change", (e) => {
    const s = e.target as HTMLSelectElement;
    aoMudar({ [s.dataset.campo!]: s.value });
  });
  /** No celular não há rótulo à vista, então o campo vazio leva o nome dele. */
  const nomear = () => {
    for (const s of selects) {
      const id = s.dataset.campo as Campo;
      s.options[0]!.textContent = !celular.matches ? VAZIO[id][0] : s.value ? VAZIO[id][1] : ROTULO[id];
    }
  };
  celular.addEventListener("change", nomear);
  return {
    atualizar(f: Filtros) {
      for (const s of selects) {
        s.value = f[s.dataset.campo as Campo];
        s.classList.toggle("em-uso", s.value !== "");
      }
      nomear();
    },
  };
}
