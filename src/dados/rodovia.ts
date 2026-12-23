import { CATEGORIAS } from "./categorias.ts";
import { km } from "./formato.ts";
import type { Categoria, Trecho } from "./tipos.ts";

/** "BR-116" -> "rodovia/br-116/", a página que o scripts/paginas.ts gera. */
export const paginaDaRodovia = (rodovia: string) =>
  `rodovia/${rodovia.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}/`;

/** Km de cada categoria presente, na ordem da legenda. */
export const kmPorCategoria = (trechos: Trecho[]) =>
  CATEGORIAS.map((c) => ({ c, trechos: trechos.filter((p) => p.categoria === c.id) }))
    .filter((g) => g.trechos.length)
    .map((g) => ({ ...g, km: g.trechos.reduce((s, p) => s + p.km, 0) }));

const NO_RESUMO: Record<Categoria, string> = {
  duplicada: "de pista dupla", em_obras: "em duplicação", prevista: "com duplicação prevista",
  gatilho: "que dependem do tráfego", projetada: "em estudo",
};

/** "1.200 km de pista dupla, 90 km em duplicação e 300 km com duplicação prevista" */
export const resumoDaRodovia = (trechos: Trecho[]) =>
  new Intl.ListFormat("pt-BR").format(kmPorCategoria(trechos).map((g) => `${km(g.km)} ${NO_RESUMO[g.c.id]}`));

export interface Ano {
  ano: string;
  trechos: Trecho[];
  km: number;
  /** Km com prazo até o fim deste ano, somando os anteriores. */
  acumulado: number;
}

/** Trechos em obra ou previstos que têm data, agrupados pelo ano do prazo. */
export function linhaDoTempo(trechos: Trecho[]): Ano[] {
  const anos = new Map<string, Trecho[]>();
  for (const p of trechos)
    if (p.prazo && (p.categoria === "prevista" || p.categoria === "em_obras"))
      anos.set(p.prazo.slice(0, 4), [...(anos.get(p.prazo.slice(0, 4)) ?? []), p]);
  let acumulado = 0;
  return [...anos].sort(([a], [b]) => a.localeCompare(b)).map(([ano, lista]) => {
    const total = lista.reduce((s, p) => s + p.km, 0);
    acumulado += total;
    lista.sort((a, b) => a.prazo!.localeCompare(b.prazo!) || a.titulo.localeCompare(b.titulo, "pt-BR", { numeric: true }) || b.km - a.km);
    return { ano, trechos: lista, km: total, acumulado };
  });
}
