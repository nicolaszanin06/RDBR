import type { InfoCategoria } from "../dados/categorias.ts";

/** Trecho de linha que ocupa a largura do lugar, para a legenda em que o comprimento é a extensão. */
export function faixa(c: InfoCategoria): string {
  const traco = c.tracejado ? ` stroke-dasharray="${c.tracejado.map((n) => n * 6).join(" ")}"` : "";
  const linha = (cor: string, w: number, extra = "") => `<line x1="0" x2="100%" y1="6" y2="6" stroke="${cor}" stroke-width="${w}"${extra}/>`;
  return `<svg class="faixa-km" width="100%" height="12" aria-hidden="true">${c.contorno === "#ffffff" ? "" : linha(c.contorno, 10, traco)}${linha(c.cor, c.id === "projetada" ? 5 : 8, traco)}${c.miolo ? linha("#fff", 1.6, ' stroke-dasharray="7 6"') : ""}</svg>`;
}

/** Pedacinho de linha desenhado como no mapa, para legenda e ficha. */
export function amostra(c: InfoCategoria): string {
  const l = 5 * c.peso;
  const traco = c.tracejado ? ` stroke-dasharray="${c.tracejado.map((n) => n * l).join(" ")}"` : "";
  const linha = (cor: string, w: number, extra = "") =>
    `<line x1="1" x2="35" y1="6" y2="6" stroke="${cor}" stroke-width="${w}"${extra}/>`;
  return `<svg class="amostra" width="36" height="12" viewBox="0 0 36 12" aria-hidden="true">${
    c.contorno === "#ffffff" ? "" : linha(c.contorno, l + 1.6, traco)
  }${linha(c.cor, l, traco)}${c.miolo ? linha("#fff", 1.6, ' stroke-dasharray="5 4"') : ""}</svg>`;
}
