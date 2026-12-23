import type { InfoCategoria } from "../dados/categorias.ts";

/** Pedacinho de linha desenhado como no mapa, para legenda e ficha. */
export function amostra(c: InfoCategoria): string {
  const l = 5 * c.peso;
  const traco = c.tracejado ? ` stroke-dasharray="${c.tracejado.map((n) => n * l * 0.7).join(" ")}"` : "";
  const linha = (cor: string, w: number, extra = "") =>
    `<line x1="1" x2="35" y1="6" y2="6" stroke="${cor}" stroke-width="${w}"${extra}/>`;
  return `<svg class="amostra" width="36" height="12" viewBox="0 0 36 12" aria-hidden="true">${
    c.contorno === "#ffffff" ? "" : `<rect x="0" y="${5.2 - l / 2}" width="36" height="${l + 1.6}" fill="${c.contorno}"/>`
  }${linha(c.cor, l, traco)}${c.miolo ? linha("#fff", 1.6, ' stroke-dasharray="5 4"') : ""}</svg>`;
}
