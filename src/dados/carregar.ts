import type { Trecho, Trechos } from "./tipos.ts";

export async function carregarTrechos(): Promise<Trechos> {
  const r = await fetch("./dados/trechos.geojson");
  if (!r.ok) throw new Error(`trechos.geojson respondeu ${r.status}`);
  const dados = (await r.json()) as Trechos;
  if (!dados.features?.length) throw new Error("trechos.geojson veio vazio");
  return dados;
}

/** Soma os km por categoria. */
export function totais(trechos: Iterable<Trecho>): Record<string, number> {
  const t: Record<string, number> = {};
  for (const p of trechos) t[p.categoria] = (t[p.categoria] ?? 0) + p.km;
  return t;
}
