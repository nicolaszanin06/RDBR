/**
 * Malha das rodovias principais, para achar o caminho entre duas cidades sem depender de serviço externo.
 * O arquivo public/dados/malha.bin sai do OpenStreetMap pelo scripts/malha.py, que descreve o formato.
 */
export type Ponto = [number, number];

interface Aresta { a: number; b: number; km: number; tempo: number; pontos: Ponto[]; /** Cada sentido tem a sua pista, segundo o OpenStreetMap. */ separada: boolean }

export interface Malha {
  arestas: Aresta[];
  /** Arestas que saem de cada cruzamento. */
  saidas: number[][];
}

/** Onde a cidade encosta na malha. */
export interface Encaixe { aresta: number; /** Parte da aresta já percorrida desde o começo, de 0 a 1. */ parte: number; ponto: Ponto; distancia: number }

const GRAU_KM = 111.2;

export function distancia(p: Ponto, q: Ponto): number {
  return Math.hypot((p[0] - q[0]) * Math.cos(((p[1] + q[1]) / 2) * (Math.PI / 180)), p[1] - q[1]) * GRAU_KM;
}

/** Ponto do segmento a-b mais perto de p. */
export function projetar(p: Ponto, a: Ponto, b: Ponto): { ponto: Ponto; t: number; distancia: number } {
  const c = Math.cos(p[1] * (Math.PI / 180));
  const dx = (b[0] - a[0]) * c, dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * c * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  const ponto: Ponto = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  return { ponto, t, distancia: distancia(p, ponto) };
}

export function lerMalha(dados: ArrayBuffer): Malha {
  const b = new Uint8Array(dados);
  let i = 0;
  const u = () => {
    let r = 0, s = 1, c: number;
    do {
      c = b[i++]!;
      r += (c & 127) * s;
      s *= 128;
    } while (c > 127);
    return r;
  };
  const z = () => {
    const n = u();
    return n % 2 ? -(n + 1) / 2 : n / 2;
  };
  let x = 0, y = 0;
  const nos = Array.from({ length: u() }, (): Ponto => [(x += z()) / 1e4, (y += z()) / 1e4]);
  const saidas: number[][] = nos.map(() => []);
  let a = 0;
  const arestas = Array.from({ length: u() }, (_, n): Aresta => {
    a += u();
    const fim = a + u(), k2 = u(), km = Math.floor(k2 / 2) / 100, separada = k2 % 2 === 1, tempo = u();
    const pontos: Ponto[] = [nos[a]!];
    [x, y] = [Math.round(nos[a]![0] * 1e4), Math.round(nos[a]![1] * 1e4)];
    for (let k = u(); k > 0; k--) pontos.push([(x += z()) / 1e4, (y += z()) / 1e4]);
    pontos.push(nos[fim]!);
    saidas[a]!.push(n);
    saidas[fim]!.push(n);
    return { a, b: fim, km, tempo, pontos, separada };
  });
  if (i !== b.length) throw new Error("malha.bin incompleta");
  return { arestas, saidas };
}

const comprimento = (p: Ponto[]) => p.reduce((s, q, i) => (i ? s + distancia(p[i - 1]!, q) : 0), 0);

export function encaixar(m: Malha, p: Ponto): Encaixe {
  let melhor = { aresta: 0, trecho: 0, t: 0, ponto: p, distancia: Infinity };
  m.arestas.forEach((e, aresta) => {
    for (let k = 1; k < e.pontos.length; k++) {
      const r = projetar(p, e.pontos[k - 1]!, e.pontos[k]!);
      if (r.distancia < melhor.distancia) melhor = { aresta, trecho: k, ...r };
    }
  });
  const pontos = m.arestas[melhor.aresta]!.pontos;
  const parte = comprimento([...pontos.slice(0, melhor.trecho), melhor.ponto]) / (comprimento(pontos) || 1);
  return { aresta: melhor.aresta, parte: Math.min(1, parte), ponto: melhor.ponto, distancia: melhor.distancia };
}

/** Pedaço da aresta entre duas partes, na direção pedida. */
function recorte(pontos: Ponto[], de: number, ate: number): Ponto[] {
  if (de > ate) return recorte([...pontos].reverse(), 1 - de, 1 - ate);
  const total = comprimento(pontos), r: Ponto[] = [];
  let andado = 0;
  for (let k = 1; k < pontos.length; k++) {
    const a = pontos[k - 1]!, b = pontos[k]!, d = distancia(a, b) / (total || 1);
    const em = (f: number): Ponto => { const t = d ? (f - andado) / d : 0; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
    if (de < andado + d && !r.length) r.push(em(de));
    if (r.length && andado + d < ate) r.push(b);
    if (andado + d >= ate) return [...r, em(ate)];
    andado += d;
  }
  return [...r, pontos.at(-1)!];
}

export interface Rota {
  km: number;
  pontos: Ponto[];
  /** Uma por segmento: o segmento i vai do ponto i ao i + 1. */
  separada: boolean[];
}

/** Caminho mais rápido pelas rodovias da malha, ou nulo se não houver ligação. */
export function rota(m: Malha, de: Encaixe, para: Encaixe): Rota | null {
  const A = m.arestas[de.aresta]!, B = m.arestas[para.aresta]!;
  const tempo = new Float64Array(m.saidas.length).fill(Infinity), veio = new Int32Array(m.saidas.length).fill(-1);
  const fila: [number, number][] = []; // monte binário: [tempo, cruzamento]
  const por = (t: number, n: number) => {
    let i = fila.push([t, n]) - 1;
    for (let p; i && fila[(p = (i - 1) >> 1)]![0] > t; i = p) [fila[i], fila[p]] = [fila[p]!, fila[i]!];
  };
  const tirar = () => {
    const topo = fila[0]!, ultimo = fila.pop()!;
    if (!fila.length) return topo;
    let i = 0;
    for (;;) {
      let f = 2 * i + 1;
      if (f >= fila.length) break;
      if (f + 1 < fila.length && fila[f + 1]![0] < fila[f]![0]) f++;
      if (fila[f]![0] >= ultimo[0]) break;
      fila[i] = fila[f]!;
      i = f;
    }
    fila[i] = ultimo;
    return topo;
  };
  const chegar = (n: number, t: number, por_onde: number) => {
    if (t < tempo[n]!) {
      tempo[n] = t;
      veio[n] = por_onde;
      por(t, n);
    }
  };
  chegar(A.a, A.tempo * de.parte, -1);
  chegar(A.b, A.tempo * (1 - de.parte), -1);
  while (fila.length) {
    const [t, n] = tirar();
    if (t > tempo[n]!) continue;
    for (const s of m.saidas[n]!) {
      const e = m.arestas[s]!;
      chegar(e.a === n ? e.b : e.a, t + e.tempo, s);
    }
  }
  const pelaA = tempo[B.a]! + B.tempo * para.parte, pelaB = tempo[B.b]! + B.tempo * (1 - para.parte);
  const direto = de.aresta === para.aresta ? A.tempo * Math.abs(de.parte - para.parte) : Infinity;
  if (Math.min(pelaA, pelaB, direto) === Infinity) return null;
  if (direto <= Math.min(pelaA, pelaB)) return montar(A.km * Math.abs(de.parte - para.parte), [[recorte(A.pontos, de.parte, para.parte), A.separada]]);

  let n = pelaA <= pelaB ? B.a : B.b;
  const fim = n === B.a ? recorte(B.pontos, 0, para.parte) : recorte(B.pontos, 1, para.parte);
  let km = B.km * (n === B.a ? para.parte : 1 - para.parte);
  const pedacos: [Ponto[], boolean][] = [[fim, B.separada]];
  while (veio[n]! >= 0) {
    const e = m.arestas[veio[n]!]!;
    pedacos.push([e.b === n ? e.pontos : [...e.pontos].reverse(), e.separada]);
    km += e.km;
    n = e.b === n ? e.a : e.b;
  }
  // Numa aresta que volta ao mesmo cruzamento, vale a saída mais curta.
  const pelaPonta = n === A.a && (A.a !== A.b || de.parte <= 0.5);
  pedacos.push([recorte(A.pontos, de.parte, pelaPonta ? 0 : 1), A.separada]);
  km += A.km * (pelaPonta ? de.parte : 1 - de.parte);
  return montar(km, pedacos.reverse());
}

const montar = (km: number, pedacos: [Ponto[], boolean][]): Rota => ({
  km,
  pontos: pedacos.flatMap(([p], i) => (i ? p.slice(1) : p)),
  separada: pedacos.flatMap(([p, s]) => p.slice(1).map(() => s)),
});
