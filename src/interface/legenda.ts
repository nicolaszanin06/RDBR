import { CATEGORIAS } from "../dados/categorias.ts";
import { numero } from "../dados/formato.ts";
import type { Categoria } from "../dados/tipos.ts";
import { amostra } from "./amostra.ts";

export function montarLegenda(raiz: HTMLElement, aoMudar: (visiveis: Set<Categoria>) => void) {
  const visiveis = new Set<Categoria>(CATEGORIAS.map((c) => c.id));
  raiz.innerHTML = CATEGORIAS.map(
    (c) => `<li><button type="button" data-categoria="${c.id}" aria-pressed="true">
      ${amostra(c)}<span>${c.nome}</span><b data-km>–</b></button></li>`,
  ).join("");
  raiz.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("button[data-categoria]");
    if (!b) return;
    const id = b.dataset.categoria as Categoria;
    if (!visiveis.delete(id)) visiveis.add(id);
    b.setAttribute("aria-pressed", String(visiveis.has(id)));
    aoMudar(visiveis);
  });
  return {
    mostrarKm(t: Record<string, number>) {
      for (const b of raiz.querySelectorAll<HTMLButtonElement>("button[data-categoria]"))
        b.querySelector("[data-km]")!.textContent = `${numero(t[b.dataset.categoria!] ?? 0)} km`;
    },
  };
}
