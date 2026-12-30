import type { Trecho } from "./tipos.ts";

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

export const UFS: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal",
  ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais",
  PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina",
  SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};

export const numero = (v: number, casas = 0) =>
  v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });

/** Total sem casas decimais, sem esconder o que é menor que 1 km. */
export const km = (v: number) => (v > 0 && v < 0.5 ? "menos de 1 km" : `${numero(v)} km`);

/** "2029-03" -> "mar/2029" */
export const mesAno = (p: string) => `${MESES[Number(p.slice(5, 7)) - 1]}/${p.slice(0, 4)}`;

/** "2026-04-01" -> "01/04/2026" */
export const dia = (d: string) => d.split("-").reverse().join("/");

/** "2026-12" mais 12 -> "2027-12" */
export function somaMeses(mes: string, n: number): string {
  const total = Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5, 7)) - 1 + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** O prazo vale até o fim do mês. Calculado na hora para não envelhecer entre uma publicação e outra. */
export function vencido(p: Pick<Trecho, "prazo">, hoje = new Date()): boolean {
  const mes = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
  return p.prazo !== null && p.prazo < mes;
}

/** Data que está no cronograma da agência, mas ainda não substituiu a do contrato. */
export const DATA_PROPOSTA = "Data proposta no cronograma da agência reguladora, sem aditivo publicado. A data do contrato é anterior.";

export interface TextoPrazo {
  valor: string;
  avisos: string[];
}

/** O que a ficha diz sobre o prazo. Nulo quando prazo não faz sentido para a categoria. */
export function textoPrazo(p: Trecho, hoje = new Date()): TextoPrazo | null {
  if (p.categoria === "duplicada" || p.categoria === "gatilho") return null;
  const avisos: string[] = [];
  let valor = "não informado";
  if (p.prazo) {
    valor = `até ${mesAno(p.prazo)}`;
    if (p.prazo_situacao === "data_proposta") avisos.push(DATA_PROPOSTA, "Não é uma previsão de entrega.");
    else {
      if (vencido(p, hoje)) avisos.push("Prazo do PER vencido.");
      avisos.push("É o limite do contrato, não uma previsão de entrega.");
    }
  } else if (p.prazo_tipo === "ano_concessao" && p.ano_concessao) {
    valor = `até o ${p.ano_concessao}º ano de concessão`;
    avisos.push("Ainda não há data porque ela depende do início da concessão. É o limite do contrato, não uma previsão de entrega.");
  } else if (p.prazo_tipo === "a_definir") {
    valor = "a definir";
  } else if (p.prazo_tipo === "sem_prazo_no_per") {
    valor = "sem prazo no PER";
  }
  if (p.prazo_situacao === "adiamento_em_analise")
    avisos.push("Há um pedido de adiamento em análise. O prazo mostrado continua valendo até a agência reguladora decidir.");
  if (p.prazo_situacao === "antecipacao_autorizada") avisos.push("A ANTT autorizou antecipar a obra. Veja as notas.");
  return { valor, avisos };
}

export function textoGatilho(g: Trecho["gatilho_vdmaeq"]): string {
  if (!g) return "não informado";
  const faixa = g.min === g.max ? numero(g.min) : `${numero(g.min)} a ${numero(g.max)}`;
  return `${faixa} veículos ${g.equivalente ? "equivalentes " : ""}por dia${g.por_sentido ? ", por sentido" : ""}`;
}
