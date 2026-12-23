import type { Position } from "geojson";
import type { Trechos } from "../dados/tipos.ts";

type FeicaoTrecho = Trechos["features"][number];

export const linhas = (f: FeicaoTrecho): Position[][] =>
  f.geometry.type === "LineString" ? [f.geometry.coordinates] : f.geometry.coordinates;

/** Ponto no meio do pedaço mais longo do trecho. */
export function meio(f: FeicaoTrecho): [number, number] {
  const l = linhas(f).reduce((a, b) => (b.length > a.length ? b : a));
  return l[l.length >> 1] as [number, number];
}
