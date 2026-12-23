import type { Cidade } from "./busca.ts";
import type { Trechos } from "./tipos.ts";

export async function carregarTrechos(): Promise<Trechos> {
  const r = await fetch("./dados/trechos.geojson");
  if (!r.ok) throw new Error(`trechos.geojson respondeu ${r.status}`);
  const dados = (await r.json()) as Trechos;
  if (!dados.features?.length) throw new Error("trechos.geojson veio vazio");
  return dados;
}

export async function carregarCidades(): Promise<Cidade[]> {
  const r = await fetch("./dados/cidades.json");
  if (!r.ok) throw new Error(`cidades.json respondeu ${r.status}`);
  return (await r.json()) as Cidade[];
}
