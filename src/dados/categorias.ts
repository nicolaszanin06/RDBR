import type { Categoria } from "./tipos.ts";

export interface InfoCategoria {
  id: Categoria;
  nome: string;
  cor: string;
  /** Contorno da linha: o amarelo some em fundo claro sem um contorno escuro. */
  contorno: string;
  /** Tracejado em múltiplos da largura, para não depender só da cor. */
  tracejado?: [number, number];
  /** Risco branco no meio da linha. */
  miolo?: boolean;
}

/** Na ordem da legenda. */
export const CATEGORIAS: InfoCategoria[] = [
  { id: "duplicada", nome: "Duplicada", cor: "#E65100", contorno: "#ffffff" },
  { id: "em_obras", nome: "Em duplicação", cor: "#1A237E", contorno: "#ffffff", miolo: true },
  { id: "prevista", nome: "Duplicação prevista", cor: "#0F9D58", contorno: "#ffffff", tracejado: [4, 1] },
  { id: "gatilho", nome: "Prevista por gatilho", cor: "#FFEA00", contorno: "#4a4300" },
  { id: "projetada", nome: "Projetada ou em discussão", cor: "#757575", contorno: "#ffffff", tracejado: [1.5, 1] },
];

export const categoria = (id: Categoria) => CATEGORIAS.find((c) => c.id === id)!;
