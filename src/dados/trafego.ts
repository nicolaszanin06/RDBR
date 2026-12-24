import { numero } from "./formato.ts";

/** Contagem do DNIT ao lado do gatilho; quem gera é o scripts/trafego.py. */
export interface Contagem {
  municipio: string | null;
  uf: string;
  rodovia: string;
  km: number;
  /** Só na planilha do DNIT, que conta por trecho; nulo quando é um posto. */
  km_fim: number | null;
  ano: number;
  dias: number | null;
  medido: number;
  /** Faixa em veículos equivalentes. Nula se faltou o tipo de veículo ou se o contrato conta veículos comuns. */
  estimativa: [number, number] | null;
  gatilho: [number, number];
  /** Falso quando o gatilho do quilômetro do posto não foi conferido no PER e vale a faixa do trecho todo. */
  gatilho_no_posto: boolean;
  por_sentido: boolean;
  equivalente: boolean;
  porcentagem: [number, number] | null;
}

export interface Trafego {
  consultado_em: string;
  trechos: Record<string, Contagem[]>;
}

const faixa = ([a, b]: [number, number]) => (a === b ? numero(a) : `${numero(a)} a ${numero(b)}`);
const estimada = (f: [number, number]) => (f[0] === f[1] ? "cerca de " : "") + faixa(f);

export const textoPorcentagem = (c: Contagem) => (c.porcentagem ? `${estimada(c.porcentagem)}% do gatilho` : "sem estimativa");
export const textoPosto = (c: Contagem) => c.km_fim === null ? `${c.municipio}/${c.uf}, km ${numero(Math.round(c.km))}` : `${c.uf}, km ${numero(Math.round(c.km))} a ${numero(Math.round(c.km_fim))}`;

/** "5.575 veículos por dia em 2025. Estimativa: 8.200 a 9.900 equivalentes. Gatilho: 10.100." */
export function textoContagem(c: Contagem): string {
  const medido = `${numero(c.medido)} veículos por dia${c.por_sentido ? " no sentido mais carregado" : ""} em ${c.ano}${c.km_fim === null ? "" : ", pela planilha do DNIT"}.`;
  const estimativa = c.estimativa ? ` Estimativa: ${estimada(c.estimativa)} equivalentes.` : "";
  return `${medido}${estimativa} Gatilho${c.gatilho_no_posto ? " neste ponto" : " do trecho"}: ${faixa(c.gatilho)}${c.por_sentido ? " por sentido" : ""}.`;
}

export const AVISO_TRAFEGO = "É uma estimativa deste site, com a contagem do DNIT, e não a medição oficial. Quem define o ponto de medição e confirma se o gatilho foi atingido é a ANTT.";
