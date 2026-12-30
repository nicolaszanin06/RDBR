import { CATEGORIAS } from "../dados/categorias.ts";
import { GRUPOS } from "../dados/dispositivos.ts";
import { km } from "../dados/formato.ts";
import type { Categoria } from "../dados/tipos.ts";
import { amostra, faixa } from "./amostra.ts";
import { simbolo } from "./dispositivo.ts";
import { el } from "./html.ts";

/** A mesma legenda em dois lugares: no painel, com as extensões, e embaixo do mapa no celular. */
export function montarLegenda(aoAlternar: (c: Categoria) => void, aoAlternarDispositivos: () => void) {
  const chave = el<HTMLButtonElement>("dispositivos");
  chave.addEventListener("click", aoAlternarDispositivos);
  el("chave-dispositivos").innerHTML = GRUPOS.map((g) => `<li>${simbolo(g.traco)}${g.nome}</li>`).join("");
  const raizes = [el("legenda"), el("legenda-curta")];
  raizes[0]!.innerHTML = CATEGORIAS.map(
    (c) => `<li><button type="button" data-categoria="${c.id}" aria-pressed="true"><i class="marcador"></i><span>${c.nome}</span><b data-km>–</b>${faixa(c)}</button></li>`,
  ).join("");
  raizes[1]!.innerHTML = CATEGORIAS.map(
    (c) => `<li><button type="button" data-categoria="${c.id}" aria-pressed="true" aria-label="${c.nome}">${amostra(c)}<span>${c.curto}</span></button></li>`,
  ).join("");
  for (const r of raizes)
    r.addEventListener("click", (e) => {
      const b = (e.target as Element).closest<HTMLButtonElement>("button[data-categoria]");
      if (b) aoAlternar(b.dataset.categoria as Categoria);
    });
  return {
    dispositivos(ligados: boolean) {
      chave.setAttribute("aria-pressed", String(ligados));
      el("camada-chave").hidden = !ligados;
    },
    atualizar(visiveis: Set<Categoria>, t: Record<Categoria, number>) {
      const maior = Math.max(...Object.values(t), 1);
      for (const b of raizes.flatMap((r) => [...r.querySelectorAll<HTMLButtonElement>("button")])) {
        const id = b.dataset.categoria as Categoria;
        b.setAttribute("aria-pressed", String(visiveis.has(id)));
        const extensao = b.querySelector("[data-km]");
        if (!extensao) continue;
        extensao.textContent = km(t[id]);
        b.querySelector<SVGElement>(".faixa-km")!.style.width = `${(100 * t[id]) / maior}%`;
      }
    },
  };
}
