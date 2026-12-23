import { CATEGORIAS } from "./categorias.ts";
import type { Trecho } from "./tipos.ts";

const posicao = new Map(CATEGORIAS.map((c, i) => [c.id, i]));

/** BRs primeiro, depois as estaduais e por fim os nomes próprios; dentro da rodovia, na ordem da legenda. */
export function ordenar(trechos: Trecho[]): Trecho[] {
  const grupo = (p: Trecho) => (p.titulo.startsWith("BR-") ? 0 : p.rodovias.length ? 1 : 2);
  return [...trechos].sort(
    (a, b) =>
      grupo(a) - grupo(b) ||
      a.titulo.localeCompare(b.titulo, "pt-BR", { numeric: true }) ||
      posicao.get(a.categoria)! - posicao.get(b.categoria)! ||
      b.km - a.km,
  );
}
