import { mesAno, somaMeses } from "./formato.ts";
import type { Trecho } from "./tipos.ts";

export type Grupo = "passarela" | "trevo" | "retorno" | "rotatoria";

/** Obra pontual lida no PER pelo scripts/dispositivos.py. A posição é a coordenada do contrato, salvo quando `aproximado`. */
export interface Dispositivo {
  grupo: Grupo;
  tipo: string;
  /** Verdadeiro quando o contrato fala em melhorar ou remodelar um que já existe. */
  melhoria: boolean;
  administracao: string;
  rodovia: string | null;
  km: number | null;
  /** Ano de concessão em que a obra deve estar pronta. */
  ano: number | null;
  pagina: number;
  lon: number;
  lat: number;
  uf: string | null;
  /** O contrato só dá o quilômetro; a posição foi calculada por ele e pode errar por mais de 1 km. */
  aproximado?: true;
}

export const AVISO_APROXIMADO = "O contrato só informa o quilômetro. A posição foi calculada por ele e pode estar a mais de 1 km do lugar certo.";

/** O traço é um caminho SVG em 24 por 24, usado na legenda e no mapa. */
export const GRUPOS: { id: Grupo; nome: string; traco: string }[] = [
  { id: "passarela", nome: "Passarelas", traco: "M4.5 17 8 9h8l3.5 8M8 9v8M16 9v8" },
  { id: "trevo", nome: "Trevos e passagens em desnível", traco: "M12 5v4M12 15v4M5 12h14" },
  { id: "retorno", nome: "Retornos", traco: "M8 17.5V10a3.5 3.5 0 0 1 7 0v6.5M12 14l3 3 3-3" },
  { id: "rotatoria", nome: "Rotatórias", traco: "M12 7a5 5 0 1 0 .01 0" },
];

export const ehDispositivo = (p: Trecho | Dispositivo): p is Dispositivo => "grupo" in p;

/** Último mês do ano de concessão. Começou em 01/04/2026: o 3º ano acaba em mar/2029. */
export const fimDoAno = (inicio: string, ano: number) => somaMeses(inicio.slice(0, 7), ano * 12 - (inicio.endsWith("-01") ? 1 : 0));

/** Início de cada concessão, quando os trechos dela concordam numa data só. */
export function iniciosDeConcessao(trechos: Trecho[]): Map<string, string> {
  const datas = new Map<string, Set<string>>();
  for (const p of trechos)
    if (p.administracao && p.inicio_concessao) datas.set(p.administracao, (datas.get(p.administracao) ?? new Set()).add(p.inicio_concessao));
  return new Map([...datas].filter(([, d]) => d.size === 1).map(([a, d]) => [a, [...d][0]!]));
}

export function prazoDoDispositivo(d: Dispositivo, inicio: string | undefined): string {
  if (!d.ano) return `veja no PER, p. ${d.pagina}`;
  return inicio ? `até ${mesAno(fimDoAno(inicio, d.ano))}` : `até o ${d.ano}º ano de concessão`;
}
