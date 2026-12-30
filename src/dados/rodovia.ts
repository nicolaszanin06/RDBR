import { CATEGORIAS } from "./categorias.ts";
import { km, UFS } from "./formato.ts";
import type { Categoria, Trecho } from "./tipos.ts";

const apelido = (nome: string) => nome.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** "BR-116" -> "rodovia/br-116/". Estas três páginas são geradas pelo scripts/paginas.ts. */
export const paginaDaRodovia = (rodovia: string) => `rodovia/${apelido(rodovia)}/`;
/** "SP" -> "estado/sao-paulo/" */
export const paginaDoEstado = (uf: string) => `estado/${apelido(UFS[uf] ?? uf)}/`;
/** "Eixo SP" -> "concessionaria/eixo-sp/" */
export const paginaDaConcessionaria = (nome: string) => `concessionaria/${apelido(nome)}/`;

/** Órgãos públicos que aparecem como administração. O resto é concessionária. */
const ORGAOS = /^(DNIT|ANTT|ARTESP|DAER|AGESUL|GOINFRA|SETRAP|SETOP|DERTINS|DERBA|DERACRE|DER(-[A-Z]{2})?|(SEINFRA|SEINF|SIE|SOP)(-[A-Z]{2})?|Prefeitura\b.*)$/;
export const ehConcessionaria = (nome: string | null): nome is string => !!nome && !ORGAOS.test(nome);

const COM_NA = ["BA", "PB"], SEM_ARTIGO = ["AL", "GO", "MT", "MS", "MG", "PE", "RO", "RR", "SC", "SP", "SE"];
/** "na Bahia", "em Goiás", "no Paraná" */
export const noEstado = (uf: string) => `${COM_NA.includes(uf) ? "na" : SEM_ARTIGO.includes(uf) ? "em" : "no"} ${UFS[uf] ?? uf}`;

/** Os trechos do estado, contando só os km dentro dele. */
export const trechosNoEstado = (trechos: Trecho[], uf: string): Trecho[] =>
  trechos.filter((p) => uf in p.ufs).map((p) => ({ ...p, km: p.ufs[uf]! }));

/** Km de cada categoria presente, na ordem da legenda. */
export const kmPorCategoria = (trechos: Trecho[]) =>
  CATEGORIAS.map((c) => ({ c, trechos: trechos.filter((p) => p.categoria === c.id) }))
    .filter((g) => g.trechos.length)
    .map((g) => ({ ...g, km: g.trechos.reduce((s, p) => s + p.km, 0) }));

const NO_RESUMO: Record<Categoria, string> = {
  duplicada: "de pista dupla", em_obras: "em duplicação", prevista: "com duplicação prevista",
  gatilho: "que dependem do tráfego", projetada: "em estudo",
};

/** "1.200 km de pista dupla, 90 km em duplicação e 300 km com duplicação prevista" */
export const resumoDaRodovia = (trechos: Trecho[]) =>
  new Intl.ListFormat("pt-BR").format(kmPorCategoria(trechos).map((g) => `${km(g.km)} ${NO_RESUMO[g.c.id]}`));

/** Quanto do que está no mapa já é pista dupla. Só diz 0 ou 100 quando é exato. */
export function porcentagemDuplicada(trechos: Trecho[]): number {
  const total = trechos.reduce((s, p) => s + p.km, 0), dupla = trechos.reduce((s, p) => s + (p.categoria === "duplicada" ? p.km : 0), 0);
  if (!dupla || dupla === total) return dupla ? 100 : 0;
  return Math.min(99, Math.max(1, Math.round((dupla / total) * 100)));
}

export interface Ano {
  ano: string;
  trechos: Trecho[];
  km: number;
  /** Km com prazo até o fim deste ano, somando os anteriores. */
  acumulado: number;
}

/** Trechos em obra ou previstos que têm data, agrupados pelo ano do prazo. */
export function linhaDoTempo(trechos: Trecho[]): Ano[] {
  const anos = new Map<string, Trecho[]>();
  for (const p of trechos)
    if (p.prazo && (p.categoria === "prevista" || p.categoria === "em_obras"))
      anos.set(p.prazo.slice(0, 4), [...(anos.get(p.prazo.slice(0, 4)) ?? []), p]);
  let acumulado = 0;
  return [...anos].sort(([a], [b]) => a.localeCompare(b)).map(([ano, lista]) => {
    const total = lista.reduce((s, p) => s + p.km, 0);
    acumulado += total;
    lista.sort((a, b) => a.prazo!.localeCompare(b.prazo!) || a.titulo.localeCompare(b.titulo, "pt-BR", { numeric: true }) || b.km - a.km);
    return { ano, trechos: lista, km: total, acumulado };
  });
}
