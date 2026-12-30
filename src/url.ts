import { CATEGORIAS } from "./dados/categorias.ts";
import { type Filtros, semFiltros } from "./dados/filtros.ts";
import { UFS } from "./dados/formato.ts";

/** Tudo o que um link compartilhado guarda. */
export interface Estado {
  filtros: Filtros;
  trecho: string | null;
  /** Centro e zoom do mapa. */
  mapa: { lat: number; lon: number; zoom: number } | null;
  /** Passarelas, trevos e retornos previstos nos contratos. */
  dispositivos: boolean;
}

/** Lê o endereço e ignora o que não fizer sentido. */
export function lerUrl(busca: string): Estado {
  const q = new URLSearchParams(busca);
  const filtros = semFiltros();
  const uf = q.get("uf")?.toUpperCase() ?? "";
  if (uf in UFS) filtros.uf = uf;
  filtros.rodovia = q.get("rodovia") ?? "";
  filtros.administracao = q.get("administracao") ?? "";
  const prazo = q.get("prazo") ?? "";
  if (/^(vencido|sem-data|ate-\d{4})$/.test(prazo)) filtros.prazo = prazo;
  const ver = q.get("ver");
  if (ver !== null) {
    const pedidas = ver.split(",");
    filtros.categorias = new Set(CATEGORIAS.map((c) => c.id).filter((c) => pedidas.includes(c)));
  }
  const n = (q.get("mapa") ?? "").split(",").map((v) => (v.trim() ? Number(v) : NaN));
  const [lat, lon, zoom] = n as [number, number, number];
  const valido = n.length === 3 && n.every(Number.isFinite) && Math.abs(lat) <= 85 && Math.abs(lon) <= 180 && zoom >= 0 && zoom <= 22;
  return { filtros, trecho: q.get("trecho") || null, mapa: valido ? { lat, lon, zoom } : null, dispositivos: q.get("dispositivos") === "1" };
}

/** Só entra no endereço o que difere do padrão. Devolve "" ou "?...". */
export function escreverUrl({ filtros: f, trecho, mapa, dispositivos }: Estado): string {
  const q = new URLSearchParams();
  if (trecho) q.set("trecho", trecho);
  for (const c of ["uf", "rodovia", "administracao", "prazo"] as const) if (f[c]) q.set(c, f[c]);
  if (f.categorias.size < CATEGORIAS.length)
    q.set("ver", CATEGORIAS.map((c) => c.id).filter((c) => f.categorias.has(c)).join(","));
  if (dispositivos) q.set("dispositivos", "1");
  if (mapa) q.set("mapa", [mapa.lat.toFixed(4), mapa.lon.toFixed(4), mapa.zoom.toFixed(2)].join(","));
  const s = q.toString().replaceAll("%2C", ",");
  return s && `?${s}`;
}
