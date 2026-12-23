import { UFS } from "./formato.ts";
import type { Trecho } from "./tipos.ts";

export interface Cidade { nome: string; uf: string; lat: number; lon: number }

export type Resultado =
  | { tipo: "rodovia"; nome: string; km: number }
  | { tipo: "estado"; nome: string; uf: string }
  | { tipo: "administracao"; nome: string; km: number }
  | { tipo: "trecho"; nome: string; uf: string; ids: string[]; km: number }
  | { tipo: "cidade"; nome: string; uf: string; ponto: [number, number] };

/** "BR 116", "br116" e "BR-116" viram "br116"; "São" vira "sao". */
export const normalizar = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");

interface Item { r: Resultado; chave: string; extra: string; peso: number }

export function criarIndice(trechos: Trecho[]): Item[] {
  const rodovias = new Map<string, number>();
  const adms = new Map<string, number>();
  const nomes = new Map<string, { nome: string; uf: string; ids: string[]; km: number; maior: number }>();
  const soma = (m: Map<string, number>, k: string, km: number) => m.set(k, (m.get(k) ?? 0) + km);
  for (const p of trechos) {
    for (const r of p.rodovias) soma(rodovias, r, p.km);
    if (p.administracao) soma(adms, p.administracao, p.km);
    // Contornos, avenidas e vias com nome próprio; títulos que são só a sigla do estado não ajudam.
    if (p.rodovias.length || p.titulo in UFS) continue;
    const uf = Object.keys(p.ufs)[0] ?? "";
    const n = nomes.get(`${p.titulo}|${uf}`) ?? { nome: p.titulo, uf, ids: [], km: 0, maior: 0 };
    n.km += p.km;
    // O maior pedaço vai na frente: é a ficha que a busca abre.
    if (p.km > n.maior) {
      n.maior = p.km;
      n.ids.unshift(p.id);
    } else n.ids.push(p.id);
    nomes.set(`${p.titulo}|${uf}`, n);
  }
  const item = (r: Resultado, peso: number, extra = ""): Item => ({ r, chave: normalizar(r.nome), extra, peso });
  return [
    ...[...rodovias].map(([nome, km]) => item({ tipo: "rodovia", nome, km }, km)),
    ...Object.entries(UFS).map(([uf, nome]) => item({ tipo: "estado", nome, uf }, 0, normalizar(uf))),
    ...[...adms].map(([nome, km]) => item({ tipo: "administracao", nome, km }, km)),
    ...[...nomes.values()].map(({ nome, uf, ids, km }) => item({ tipo: "trecho", nome, uf, ids, km }, km, normalizar(uf))),
  ];
}

/** A ordem do arquivo traz as capitais primeiro e serve de desempate. */
export const indiceCidades = (cidades: Cidade[]): Item[] =>
  cidades.map((c, i) => ({
    r: { tipo: "cidade", nome: c.nome, uf: c.uf, ponto: [c.lon, c.lat] },
    chave: normalizar(c.nome), extra: normalizar(c.uf), peso: -i,
  }));

const LIMITE: Record<Resultado["tipo"], number> = { rodovia: 5, estado: 2, administracao: 3, trecho: 4, cidade: 5 };

/** Resultados agrupados por tipo; dentro do tipo, os que começam com o texto vêm antes. */
export function buscar(texto: string, itens: Item[]): Resultado[] {
  const tudo = normalizar(texto);
  if (!tudo) return [];
  const palavras = texto.split(/[^\p{L}\p{M}\p{N}]+/u).map(normalizar).filter(Boolean);
  const nota = ({ r, chave, extra }: Item): number => {
    if (chave === tudo || chave + extra === tudo) return 4;
    if (r.tipo === "rodovia" && chave.replace(/^[a-z]+/, "") === tudo) return 4; // só o número: "116"
    if (chave.startsWith(tudo)) return 3;
    if ((chave + extra).includes(tudo)) return 2;
    // "contorno curitiba" acha "Contorno de Curitiba". Em rodovia não vale: "br 16" acharia a BR-116.
    if (r.tipo !== "rodovia" && palavras.length > 1 && palavras.every((p) => (chave + extra).includes(p))) return 1;
    return 0;
  };
  const achados = itens.map((i) => ({ i, n: nota(i) })).filter((x) => x.n > 0);
  return (Object.keys(LIMITE) as Resultado["tipo"][])
    .map((t) => achados.filter((x) => x.i.r.tipo === t).sort((a, b) => b.n - a.n || b.i.peso - a.i.peso).slice(0, LIMITE[t]))
    .filter((g) => g.length)
    // O tipo com o melhor acerto vem primeiro; no empate vale a ordem acima.
    .sort((a, b) => b[0]!.n - a[0]!.n)
    .flatMap((g) => g.map((x) => x.i.r));
}
