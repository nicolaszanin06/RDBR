import { esc } from "./html.ts";

const ESCUDO = "M2 2H38V39.2C37.6 42 35.6 43.4 34.4 44.2 33 45 31.6 45 30 44.8 26.4 44.1 22.6 44.6 20 47.3 17.4 44.6 13.6 44.1 10 44.8 8.4 45 7 45 5.6 44.2 4.4 43.4 2.4 42 2 39.2Z";

/** Placa da rodovia: o escudo das federais ou um retângulo simples nas estaduais, que têm um desenho por estado. */
export function placa(rodovia: string): string {
  const [sigla = "", numero = ""] = rodovia.split(/-(.*)/);
  const federal = sigla === "BR";
  const texto = (t: string, y: number, max: number) =>
    `<text x="20" y="${y}" font-size="${t.length > 3 ? (max * 3.4) / t.length : max}" text-anchor="middle">${esc(t)}</text>`;
  return `<svg class="placa" viewBox="0 0 40 49.5" aria-hidden="true"><g fill="#fff" stroke="#000" stroke-width="1.7">${
    federal ? `<path d="${ESCUDO}" stroke-linejoin="round"/>` : '<rect x="2" y="2" width="36" height="42" rx="3"/>'
  }</g>${texto(sigla, 19, 15.5)}${texto(numero, 36.5, 16.5)}</svg>`;
}
