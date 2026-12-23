import { UFS } from "../dados/formato.ts";
import { type Filtros, type OpcoesFiltro, SEM_ADMINISTRACAO } from "../dados/filtros.ts";
import { esc } from "./html.ts";

type Campo = "uf" | "rodovia" | "administracao" | "prazo";

export function montarFiltros(raiz: HTMLElement, o: OpcoesFiltro, aoMudar: (f: Partial<Filtros>) => void) {
  const op = (valor: string, texto = valor) => `<option value="${esc(valor)}">${esc(texto)}</option>`;
  const campo = (id: Campo, rotulo: string, itens: string) => `<label>${rotulo}<select data-campo="${id}">${itens}</select></label>`;
  const ufs = [...o.ufs].sort((a, b) => UFS[a]!.localeCompare(UFS[b]!, "pt-BR"));
  raiz.innerHTML =
    campo("uf", "Estado", op("", "Todos") + ufs.map((u) => op(u, UFS[u])).join("")) +
    campo("rodovia", "Rodovia", op("", "Todas") + o.rodovias.map((r) => op(r)).join("")) +
    campo("administracao", "Administração", op("", "Todas") + o.administracoes.map((a) => op(a)).join("") +
      (o.temSemAdministracao ? op(SEM_ADMINISTRACAO, "Não informada") : "")) +
    campo("prazo", "Prazo do contrato", op("", "Qualquer") + op("vencido", "Vencido") + op("sem-data", "Sem data") +
      o.anos.map((a) => op(`ate-${a}`, `Até ${a}`)).join(""));
  const selects = [...raiz.querySelectorAll<HTMLSelectElement>("select")];
  raiz.addEventListener("change", (e) => {
    const s = e.target as HTMLSelectElement;
    aoMudar({ [s.dataset.campo!]: s.value });
  });
  return {
    atualizar(f: Filtros) {
      for (const s of selects) {
        s.value = f[s.dataset.campo as Campo];
        s.classList.toggle("em-uso", s.value !== "");
      }
    },
  };
}
