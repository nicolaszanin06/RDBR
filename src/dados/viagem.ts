import type { Position } from "geojson";
import { distancia, type Ponto, projetar, type Rota } from "./malha.ts";
import type { Categoria, Trecho, Trechos } from "./tipos.ts";

/** De quanto em quanto a rota é comparada com o mapa, em km. */
const PASSO = 0.25;
/** O traçado do mapa e o da malha são feitos por gente diferente; passam a poucos metros um do outro. */
const FOLGA = 0.2;
/** Buraco menor que isto entre dois pedaços iguais é trevo ou falha de traçado. */
const EMENDA = 1;
const RASPAO = 0.5;
const CELULA = 0.02;
/** Na serra, uma pista pode passar longe da outra; o mapa desenha uma só. */
const AFASTAMENTO = 3;
/** Ligação de pistas separadas entre duas rodovias duplicadas. */
const ALCA = 3;
/** Do centro até a rodovia: o começo é sempre rua da cidade; até a rodovia do mapa, se ela está perto, é tudo rua;
 * avenida de pistas separadas conta até o máximo. */
const CIDADE_MIN = 2, CIDADE_PERTO = 4, CIDADE_MAX = 25;

export interface Pedaco {
  /** Nulo onde o mapa não tem nada: pista simples sem plano de duplicação que o mapa conheça. */
  trecho: Trecho | null;
  /** Avenida que o mapa não desenha: a do centro até a rodovia, ou de pistas separadas no meio do caminho. Fica fora da conta. */
  cidade: boolean;
  km: number;
  pontos: Ponto[];
}

type Segmento = [Ponto, Ponto, Trecho];
export type Grade = Map<string, Segmento[]>;
const chave = (x: number, y: number) => `${x},${y}`;

/** Os trechos do mapa separados em quadradinhos, para achar rápido o que está perto. */
export function montarGrade(trechos: Trechos["features"]): Grade {
  const grade: Grade = new Map();
  for (const f of trechos)
    for (const l of (f.geometry.type === "LineString" ? [f.geometry.coordinates] : f.geometry.coordinates) as Position[][])
      for (let i = 1; i < l.length; i++) {
        const a = l[i - 1] as Ponto, b = l[i] as Ponto, s: Segmento = [a, b, f.properties];
        for (let x = Math.floor(Math.min(a[0], b[0]) / CELULA); x <= Math.floor(Math.max(a[0], b[0]) / CELULA); x++)
          for (let y = Math.floor(Math.min(a[1], b[1]) / CELULA); y <= Math.floor(Math.max(a[1], b[1]) / CELULA); y++)
            grade.set(chave(x, y), [...(grade.get(chave(x, y)) ?? []), s]);
      }
  return grade;
}

/** Trecho que passa por aqui na mesma direção; cruzar uma rodovia não conta. */
function trechoEm(grade: Grade, p: Ponto, dx: number, dy: number): Trecho | null {
  const cx = Math.floor(p[0] / CELULA), cy = Math.floor(p[1] / CELULA), c = Math.cos(p[1] * (Math.PI / 180));
  let melhor: Trecho | null = null, menor = FOLGA;
  for (let x = cx - 1; x <= cx + 1; x++)
    for (let y = cy - 1; y <= cy + 1; y++)
      for (const [a, b, t] of grade.get(chave(x, y)) ?? []) {
        const d = projetar(p, a, b).distancia;
        if (d >= menor) continue;
        const ex = (b[0] - a[0]) * c, ey = b[1] - a[1];
        if (Math.abs(dx * c * ex + dy * ey) < 0.7 * Math.hypot(dx * c, dy) * Math.hypot(ex, ey)) continue;
        [melhor, menor] = [t, d];
      }
  return melhor;
}

/** Distância até o trecho duplicado mais perto que seja de uma destas rodovias. */
function ateDuplicada(grade: Grade, p: Ponto, rodovias: Set<string>): number {
  const cx = Math.floor(p[0] / CELULA), cy = Math.floor(p[1] / CELULA), n = Math.ceil(AFASTAMENTO / 2);
  let menor = Infinity;
  for (let x = cx - n; x <= cx + n; x++)
    for (let y = cy - n; y <= cy + n; y++)
      for (const [a, b, t] of grade.get(chave(x, y)) ?? [])
        if (t.categoria === "duplicada" && t.rodovias.some((r) => rodovias.has(r))) menor = Math.min(menor, projetar(p, a, b).distancia);
  return menor;
}

/** Um passo da rota: até PASSO km, com o trecho do mapa que passa ali. */
interface Passo { trecho: Trecho | null; km: number; de: Ponto; ate: Ponto; separada: boolean }

/** Passos vizinhos com a mesma resposta, como [início, fim) na lista. */
function grupos<T>(passos: Passo[], por: (p: Passo) => T): { valor: T; de: number; ate: number; km: number }[] {
  const g: { valor: T; de: number; ate: number; km: number }[] = [];
  passos.forEach((p, i) => {
    const u = g.at(-1), valor = por(p);
    if (u && u.valor === valor) {
      u.ate = i + 1;
      u.km += p.km;
    } else g.push({ valor, de: i, ate: i + 1, km: p.km });
  });
  return g;
}
const somar = (l: Passo[], sim: (p: Passo) => boolean = () => true) => l.reduce((s, p) => s + (sim(p) ? p.km : 0), 0);

/** Quantos passos, a partir da cidade, ainda são rua dela: avenida de pistas separadas ou os primeiros quilômetros. */
function saidaDaCidade(passos: Passo[]): number {
  let km = 0, separada = 0, fim = 0;
  for (const [i, p] of passos.entries()) {
    if (p.trecho) {
      if (km <= CIDADE_PERTO) fim = i;
      break;
    }
    km += p.km;
    if (p.separada) separada += p.km;
    if (km > CIDADE_MAX) break;
    if (km <= CIDADE_MIN || separada >= km * 0.7) fim = i + 1;
  }
  return fim;
}

/** Corta a rota em pedaços conforme o que o mapa diz de cada um. */
export function dividir(r: Rota, grade: Grade): Pedaco[] {
  const passos: Passo[] = [];
  for (let i = 1; i < r.pontos.length; i++) {
    const a = r.pontos[i - 1]!, b = r.pontos[i]!, d = distancia(a, b), n = Math.max(1, Math.round(d / PASSO));
    const em = (t: number): Ponto => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let k = 0; k < n; k++)
      passos.push({ trecho: trechoEm(grade, em((k + 0.5) / n), b[0] - a[0], b[1] - a[1]), km: d / n, de: em(k / n), ate: em((k + 1) / n), separada: r.separada[i - 1]! });
  }
  // A linha guardada é simplificada, um pouco mais curta que a estrada.
  const total = somar(passos);
  if (total) for (const p of passos) p.km *= r.km / total;

  const trocar = (g: { de: number; ate: number }, t: Trecho | null) => passos.slice(g.de, g.ate).forEach((p) => (p.trecho = t));
  // Poucos metros encostando em outra linha, como ao passar por um trevo, não são viagem nela.
  grupos(passos, (p) => p.trecho).forEach((g, i, todos) => {
    if (g.valor && g.km < RASPAO && g.valor.km > 4 * RASPAO && i && todos[i + 1]) trocar(g, passos[g.de - 1]!.trecho);
  });
  // Trevo ou falha de traçado entre dois pedaços da mesma categoria.
  let l = grupos(passos, (p) => p.trecho?.categoria);
  l.forEach((g, i) => {
    if (i && l[i + 1] && g.km < EMENDA && l[i - 1]!.valor && l[i - 1]!.valor === l[i + 1]!.valor) trocar(g, passos[g.de - 1]!.trecho!);
  });
  // Pista dupla que o mapa desenha numa linha só, com a outra pista longe dela; ou alça entre duas rodovias duplicadas.
  l = grupos(passos, (p) => p.trecho?.categoria);
  l.forEach((g, i) => {
    const meus = passos.slice(g.de, g.ate);
    if (g.valor || somar(meus, (p) => p.separada) < g.km * 0.7) return;
    const antes = passos[g.de - 1]?.trecho, depois = passos[g.ate]?.trecho;
    if (antes?.categoria === "duplicada" && depois?.categoria === "duplicada" && g.km <= ALCA) return trocar(g, antes);
    const vizinhos = [antes, depois].filter((t) => t?.categoria === "duplicada");
    const rodovias = new Set(vizinhos.flatMap((t) => t!.rodovias));
    if (i && l[i + 1] && rodovias.size && meus.every((p) => ateDuplicada(grade, p.de, rodovias) < AFASTAMENTO)) trocar(g, vizinhos[0]!);
  });

  const noMapa = passos.some((p) => p.trecho);
  const inicio = noMapa ? saidaDaCidade(passos) : 0, fim = passos.length - (noMapa ? saidaDaCidade([...passos].reverse()) : 0);
  // Avenida de pistas separadas no meio do caminho: o mapa não desenha, mas não é pista simples.
  const avenidas = new Set(grupos(passos, (p) => p.trecho?.categoria)
    .filter((g, i, l) => !g.valor && i && l[i + 1] && g.km <= CIDADE_MAX && somar(passos.slice(g.de, g.ate), (p) => p.separada) >= g.km * 0.7)
    .flatMap((g) => passos.slice(g.de, g.ate)));
  const pedacos: Pedaco[] = [];
  passos.forEach((p, i) => {
    const u = pedacos.at(-1), cidade = i < inicio || i >= fim || avenidas.has(p);
    if (u && u.trecho === p.trecho && u.cidade === cidade) {
      u.km += p.km;
      u.pontos.push(p.ate);
    } else pedacos.push({ trecho: p.trecho, cidade, km: p.km, pontos: [p.de, p.ate] });
  });
  return pedacos;
}

/** Km de cada categoria, sem as avenidas; a chave vazia é o que não está no mapa. */
export function kmDaViagem(pedacos: Pedaco[]): Map<Categoria | "", number> {
  const m = new Map<Categoria | "", number>();
  for (const p of pedacos) if (!p.cidade) m.set(p.trecho?.categoria ?? "", (m.get(p.trecho?.categoria ?? "") ?? 0) + p.km);
  return m;
}

/** 0 e 100 só quando é exato. */
export function porcentagem(parte: number, total: number): number {
  if (!parte || !total) return 0;
  if (total - parte < 0.05) return 100;
  return Math.min(99, Math.max(1, Math.round((parte / total) * 100)));
}

/** Para a lista: junta os vizinhos da mesma categoria e com o mesmo nome. */
export function etapas(pedacos: Pedaco[]): Omit<Pedaco, "pontos">[] {
  const l: Omit<Pedaco, "pontos">[] = [];
  for (const p of pedacos) {
    const u = l.at(-1);
    if (u && u.cidade === p.cidade && u.trecho?.categoria === p.trecho?.categoria && u.trecho?.titulo === p.trecho?.titulo) u.km += p.km;
    else l.push({ trecho: p.trecho, cidade: p.cidade, km: p.km });
  }
  return l;
}
