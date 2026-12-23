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

/** Id atual de um trecho que mudou de link. Só é buscado quando o id do link não existe mais. */
export async function linkAtual(id: string): Promise<string | undefined> {
  const r = await fetch("./dados/links.json").catch(() => null);
  if (!r?.ok) return undefined;
  const links = (await r.json().catch(() => ({}))) as Record<string, string>;
  return Object.hasOwn(links, id) ? links[id] : undefined;
}
