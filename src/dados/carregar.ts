import type { Cidade } from "./busca.ts";
import type { Dispositivo } from "./dispositivos.ts";
import type { Trechos } from "./tipos.ts";
import type { Contagem, Trafego } from "./trafego.ts";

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

let dispositivos: Promise<Dispositivo[] | null> | undefined;

/** Só é buscado quando a pessoa liga os dispositivos na legenda. Nulo se falhar. */
export async function carregarDispositivos(): Promise<Dispositivo[] | null> {
  dispositivos ??= fetch("./dados/dispositivos.json").then((r) => (r.ok ? (r.json() as Promise<Dispositivo[]>) : null)).catch(() => null);
  const d = await dispositivos;
  if (!d) dispositivos = undefined;
  return d;
}

let trafego: Promise<Trafego | null> | undefined;

/** Contagens de um trecho por gatilho, ou nulo se o arquivo não abriu. Só é buscado quando a primeira ficha dessas abre. */
export async function contagensDoTrecho(id: string): Promise<Contagem[] | null> {
  trafego ??= fetch("./dados/trafego.json").then((r) => (r.ok ? (r.json() as Promise<Trafego>) : null)).catch(() => null);
  const t = await trafego;
  if (!t) trafego = undefined;
  return t && (t.trechos[id] ?? []);
}

/** Id atual de um trecho que mudou de link. Só é buscado quando o id do link não existe mais. */
export async function linkAtual(id: string): Promise<string | undefined> {
  const r = await fetch("./dados/links.json").catch(() => null);
  if (!r?.ok) return undefined;
  const links = (await r.json().catch(() => ({}))) as Record<string, string>;
  return Object.hasOwn(links, id) ? links[id] : undefined;
}
