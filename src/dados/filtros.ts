import { CATEGORIAS } from "./categorias.ts";
import { vencido } from "./formato.ts";
import type { Categoria, Trecho } from "./tipos.ts";

/** Vazio = sem filtro. */
export interface Filtros {
  categorias: Set<Categoria>;
  uf: string;
  rodovia: string;
  /** Nome da administração ou SEM_ADMINISTRACAO. */
  administracao: string;
  /** "ate-AAAA", "vencido" ou "sem-data". */
  prazo: string;
}

export const SEM_ADMINISTRACAO = "nao-informada";

export const semFiltros = (): Filtros => ({
  categorias: new Set(CATEGORIAS.map((c) => c.id)), uf: "", rodovia: "", administracao: "", prazo: "",
});

/** Quantos filtros estão em uso, sem contar as categorias da legenda. */
export const emUso = (f: Filtros) => [f.uf, f.rodovia, f.administracao, f.prazo].filter(Boolean).length;

export const filtrando = (f: Filtros) => emUso(f) > 0 || f.categorias.size < CATEGORIAS.length;

function passaPrazo(p: Trecho, prazo: string, hoje: Date): boolean {
  if (!prazo) return true;
  if (p.categoria === "duplicada") return false;
  if (prazo === "vencido") return vencido(p, hoje);
  if (prazo === "sem-data") return p.prazo === null;
  return p.prazo !== null && p.prazo.slice(0, 4) <= prazo.slice(4);
}

/** Todos os filtros menos a categoria: a legenda mostra o km até do que está desligado. */
export function passaSemCategoria(p: Trecho, f: Filtros, hoje = new Date()): boolean {
  return (
    (!f.uf || f.uf in p.ufs) &&
    (!f.rodovia || p.rodovias.includes(f.rodovia)) &&
    (!f.administracao || (p.administracao ?? SEM_ADMINISTRACAO) === f.administracao) &&
    passaPrazo(p, f.prazo, hoje)
  );
}

export const passa = (p: Trecho, f: Filtros, hoje = new Date()) =>
  f.categorias.has(p.categoria) && passaSemCategoria(p, f, hoje);

/** Com um estado escolhido, conta só os km dentro dele. */
export const kmNoFiltro = (p: Trecho, f: Filtros) => (f.uf ? (p.ufs[f.uf] ?? 0) : p.km);

export function totais(trechos: Iterable<Trecho>, f: Filtros): Record<Categoria, number> {
  const t: Record<Categoria, number> = { duplicada: 0, em_obras: 0, prevista: 0, gatilho: 0, projetada: 0 };
  for (const p of trechos) t[p.categoria] += kmNoFiltro(p, f);
  return t;
}

export interface OpcoesFiltro {
  ufs: string[];
  rodovias: string[];
  administracoes: string[];
  temSemAdministracao: boolean;
  anos: string[];
}

export function opcoes(trechos: Trecho[]): OpcoesFiltro {
  const unicos = (l: string[]) => [...new Set(l)];
  // Federais primeiro, depois as estaduais em ordem.
  const ordem = (r: string) => (r.startsWith("BR-") ? "0" : "1") + r;
  return {
    ufs: unicos(trechos.flatMap((p) => Object.keys(p.ufs))),
    rodovias: unicos(trechos.flatMap((p) => p.rodovias)).sort((a, b) => ordem(a).localeCompare(ordem(b), "pt-BR", { numeric: true })),
    administracoes: unicos(trechos.flatMap((p) => p.administracao ?? [])).sort((a, b) => a.localeCompare(b, "pt-BR")),
    temSemAdministracao: trechos.some((p) => p.administracao === null),
    anos: unicos(trechos.flatMap((p) => p.prazo?.slice(0, 4) ?? [])).sort(),
  };
}
