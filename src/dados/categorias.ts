import type { Categoria } from "./tipos.ts";

export interface InfoCategoria {
  id: Categoria;
  nome: string;
  /** Para a legenda do celular, onde cabem cinco lado a lado. */
  curto: string;
  cor: string;
  /** Contorno da linha: o amarelo some em fundo claro sem um contorno mais escuro. */
  contorno: string;
  /** Quanto o contorno soma à largura, em pixels. */
  borda: number;
  /** Espessura relativa: as três primeiras categorias são as principais. */
  peso: number;
  /** Tracejado em múltiplos da largura, para não depender só da cor. */
  tracejado?: [number, number];
  /** Risco branco no meio da linha. */
  miolo?: boolean;
}

/** Na ordem da legenda, da mais para a menos relevante. */
export const CATEGORIAS: InfoCategoria[] = [
  { id: "duplicada", nome: "Duplicada", curto: "Duplicada", cor: "#E65100", contorno: "#6b2600", borda: 1.3, peso: 1 },
  { id: "em_obras", nome: "Em duplicação", curto: "Em obra", cor: "#1A237E", contorno: "#ffffff", borda: 2, peso: 1.4, miolo: true },
  { id: "prevista", nome: "Duplicação prevista", curto: "Prevista", cor: "#0F9D58", contorno: "#ffffff", borda: 2, peso: 1.4 },
  { id: "gatilho", nome: "Prevista por gatilho", curto: "Por gatilho", cor: "#FFEA00", contorno: "#8f8000", borda: 1, peso: 0.8, tracejado: [3, 1.3] },
  { id: "projetada", nome: "Projetada ou em discussão", curto: "Projetada", cor: "#757575", contorno: "#ffffff", borda: 1.5, peso: 0.65, tracejado: [1.5, 1.2] },
];

export const categoria = (id: Categoria) => CATEGORIAS.find((c) => c.id === id)!;
