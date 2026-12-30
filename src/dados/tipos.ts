import type { FeatureCollection, LineString, MultiLineString } from "geojson";

export type Categoria = "duplicada" | "em_obras" | "prevista" | "gatilho" | "projetada";

/** Campos descritos no CLAUDE.md; quem gera é o scripts/converter.py. */
export interface Trecho {
  id: string;
  categoria: Categoria;
  titulo: string;
  rodovias: string[];
  administracao: string | null;
  km: number;
  ufs: Record<string, number>;
  prazo_tipo: "data" | "ano_concessao" | "a_definir" | "sem_prazo_no_per" | null;
  prazo: string | null;
  ano_concessao: number | null;
  prazo_vencido: boolean;
  prazo_situacao: "adiamento_em_analise" | "antecipacao_autorizada" | "data_proposta" | null;
  segmento_per: string | null;
  km_per: number | null;
  fonte: string | null;
  inicio_concessao: string | null;
  gatilho_vdmaeq: { min: number; max: number; por_sentido: boolean; equivalente: boolean } | null;
  notas: string[];
}

export type Trechos = FeatureCollection<LineString | MultiLineString, Trecho>;
