import { CATEGORIAS } from "../dados/categorias.ts";
import { km } from "../dados/formato.ts";
import type { Categoria } from "../dados/tipos.ts";
import { amostra } from "./amostra.ts";

export function montarLegenda(raiz: HTMLElement, aoAlternar: (c: Categoria) => void) {
  raiz.innerHTML = CATEGORIAS.map(
    (c) => `<li><button type="button" data-categoria="${c.id}" aria-pressed="true">
      ${amostra(c)}<span>${c.nome}</span><b data-km>–</b></button></li>`,
  ).join("");
  raiz.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("button[data-categoria]");
    if (!b) return;
    aoAlternar(b.dataset.categoria as Categoria);
  });
  return {
    atualizar(visiveis: Set<Categoria>, t: Record<Categoria, number>) {
      for (const b of raiz.querySelectorAll<HTMLButtonElement>("button[data-categoria]")) {
        const id = b.dataset.categoria as Categoria;
        b.setAttribute("aria-pressed", String(visiveis.has(id)));
        b.querySelector("[data-km]")!.textContent = km(t[id]);
      }
    },
  };
}
