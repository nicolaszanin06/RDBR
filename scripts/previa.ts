/** Desenha a imagem de prévia de uma rodovia, estado ou concessionária (1200 × 630) sem depender de biblioteca nenhuma. */
import { crc32, deflateSync } from "node:zlib";
import { CATEGORIAS, type InfoCategoria } from "../src/dados/categorias.ts";
import { km } from "../src/dados/formato.ts";
import type { Categoria, Trecho, Trechos } from "../src/dados/tipos.ts";

/** A faixa de baixo guarda os números; o mapa fica com o resto. */
const L = 1200, A = 630, FAIXA = 124, MAPA = A - FAIXA;
type Ponto = [number, number];
type Cor = [number, number, number];
const cor = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Cor;
const AGUA = cor("#e2e5e6"), TERRA = cor("#f3f2ec"), DIVISA = cor("#b9bdb9"), OUTRAS = cor("#d3cdbd"), TINTA = cor("#16191b"), BRANCO = cor("#ffffff");

const mercator = ([lon, lat]: Ponto): Ponto => [lon, (-180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))];

/** Na faixa cabem até cinco colunas, então os nomes compridos da legenda encurtam. */
const NOME_CURTO: Record<Categoria, string> = {
  duplicada: "Duplicada", em_obras: "Em duplicação", prevista: "Prevista", gatilho: "Por gatilho", projetada: "Projetada",
};

/** Letras em traços, numa grade de 4 × 6. */
const LETRAS: Record<string, string> = {
  "0": "10 30 41 45 36 16 05 01 10", "1": "11 20 26", "2": "01 10 30 41 42 06 46", "3": "00 40 22 32 43 45 36 16 05", "4": "36 30 04 44",
  "5": "40 00 02 32 43 45 36 16 05", "6": "40 20 02 05 16 36 45 43 32 03", "7": "00 40 16", "8": "10 30 41 42 33 13 02 01 10|13 04 05 16 36 45 44 33", "9": "06 26 44 41 30 10 01 03 14 43",
  A: "06 20 46|14 34", B: "00 30 41 42 33 03|33 44 45 36 06 00", C: "41 30 10 01 05 16 36 45", D: "00 20 42 44 26 06 00", E: "40 00 06 46|03 33", F: "40 00 06|03 33",
  G: "41 30 10 01 05 16 36 45 43 23", H: "00 06|40 46|03 43", I: "20 26", J: "40 45 36 16 05", K: "00 06|40 03 46", L: "00 06 46", M: "06 00 23 40 46",
  N: "06 00 46 40", O: "10 30 41 45 36 16 05 01 10", P: "06 00 30 41 42 33 03", Q: "10 30 41 45 36 16 05 01 10|34 46", R: "06 00 30 41 42 33 03|23 46",
  S: "41 30 10 01 02 13 33 44 45 36 16 05", T: "00 40|20 26", U: "00 05 16 36 45 40", V: "00 26 40", W: "00 16 22 36 40", X: "00 46|40 06", Y: "00 23 40|23 26", Z: "00 40 06 46",
  "-": "13 33", "/": "40 06", "&": "46 11 10 30 31 03 05 16 26 43", ".": "26 26", "<": "41 03 45",
};
/** Acentos, na mesma grade: ficam acima da letra (linhas negativas) ou, na cedilha, abaixo. */
const ACENTOS: Record<string, [number, number][]> = {
  "\u0301": [[1.6, -1], [2.8, -2]], "\u0300": [[2.4, -1], [1.2, -2]], "\u0302": [[1, -1], [2, -2], [3, -1]],
  "\u0303": [[0.6, -1.1], [1.4, -1.7], [2.6, -1.1], [3.4, -1.7]], "\u0327": [[2.2, 6], [1.8, 7.4]],
};

const separar = (texto: string) => [...texto.toUpperCase().normalize("NFD").matchAll(/\P{M}\p{M}*/gu)].map((m) => m[0]);

class Tela {
  px = Buffer.alloc(L * A * 3);
  limpar(c: Cor) {
    for (let i = 0; i < this.px.length; i += 3) this.px.set(c, i);
  }
  /** Preenche polígonos pela regra par-ímpar, uma linha de pixels por vez. */
  preencher(aneis: Ponto[][], c: Cor) {
    const cortes: number[][] = Array.from({ length: A }, () => []);
    for (const anel of aneis)
      for (let i = 1; i < anel.length; i++) {
        const [x1, y1] = anel[i - 1]!, [x2, y2] = anel[i]!;
        const ini = Math.max(0, Math.ceil(Math.min(y1, y2) - 0.5)), fim = Math.min(A, Math.ceil(Math.max(y1, y2) - 0.5));
        for (let y = ini; y < fim; y++) cortes[y]!.push(x1 + ((y + 0.5 - y1) * (x2 - x1)) / (y2 - y1));
      }
    cortes.forEach((xs, y) => {
      xs.sort((a, b) => a - b);
      for (let i = 0; i + 1 < xs.length; i += 2)
        for (let x = Math.max(0, Math.round(xs[i]!)); x < Math.min(L, Math.round(xs[i + 1]!)); x++) this.px.set(c, (y * L + x) * 3);
    });
  }
  segmento([x1, y1]: Ponto, [x2, y2]: Ponto, largura: number, c: Cor) {
    const r = largura / 2 + 0.5, dx = x2 - x1, dy = y2 - y1, q = dx * dx + dy * dy || 1;
    for (let y = Math.max(0, Math.floor(Math.min(y1, y2) - r)); y <= Math.min(A - 1, Math.max(y1, y2) + r); y++)
      for (let x = Math.max(0, Math.floor(Math.min(x1, x2) - r)); x <= Math.min(L - 1, Math.max(x1, x2) + r); x++) {
        const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / q));
        const a = Math.min(1, r - Math.hypot(x - x1 - t * dx, y - y1 - t * dy));
        if (a <= 0) continue;
        const i = (y * L + x) * 3;
        for (let k = 0; k < 3; k++) this.px[i + k] = this.px[i + k]! * (1 - a) + c[k]! * a;
      }
  }
  linha(pontos: Ponto[], largura: number, c: Cor, tracejado?: [number, number]) {
    let anda = 0;
    for (let i = 1; i < pontos.length; i++) {
      const a = pontos[i - 1]!, b = pontos[i]!, d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (Math.max(a[0], b[0]) < -20 || Math.min(a[0], b[0]) > L + 20 || Math.max(a[1], b[1]) < -20 || Math.min(a[1], b[1]) > A + 20) continue;
      if (!tracejado) {
        this.segmento(a, b, largura, c);
        continue;
      }
      const [cheio, vazio] = tracejado, em = (s: number): Ponto => [a[0] + ((b[0] - a[0]) * s) / d, a[1] + ((b[1] - a[1]) * s) / d];
      for (let s = 0; s < d; ) {
        const fase = anda % (cheio + vazio), passo = Math.min(d - s, (fase < cheio ? cheio : cheio + vazio) - fase + 0.001);
        if (fase < cheio) this.segmento(em(s), em(s + passo), largura, c);
        s += passo;
        anda += passo;
      }
    }
  }
  /** Escreve em maiúsculas a partir do alto da letra. A grade tem 5,6 passos por letra. */
  escrever(texto: string, x0: number, y0: number, passo: number, c: Cor) {
    separar(texto).forEach((ch, i) => {
      const riscar = (g: [number, number][]) => this.linha(g.map(([x, y]) => [x0 + (i * 5.6 + x) * passo, y0 + y * passo] as Ponto), passo * 0.82, c);
      for (const traco of (LETRAS[ch[0]!] ?? "").split("|")) if (traco) riscar(traco.split(" ").map((g) => [Number(g[0]), Number(g[1])]));
      for (const m of ch.slice(1)) if (ACENTOS[m]) riscar(ACENTOS[m]);
    });
  }
  png(): Buffer {
    const linhas = Buffer.alloc((L * 3 + 1) * A);
    for (let y = 0; y < A; y++) this.px.copy(linhas, y * (L * 3 + 1) + 1, y * L * 3, (y + 1) * L * 3);
    const bloco = (tipo: string, dados: Buffer) => {
      const corpo = Buffer.concat([Buffer.from(tipo), dados]), b = Buffer.alloc(corpo.length + 8);
      b.writeUInt32BE(dados.length, 0);
      corpo.copy(b, 4);
      b.writeUInt32BE(crc32(corpo), corpo.length + 4);
      return b;
    };
    const cab = Buffer.alloc(13);
    cab.writeUInt32BE(L, 0);
    cab.writeUInt32BE(A, 4);
    cab.set([8, 2], 8);
    return Buffer.concat([Buffer.from("\x89PNG\r\n\x1a\n", "latin1"), bloco("IHDR", cab), bloco("IDAT", deflateSync(linhas)), bloco("IEND", Buffer.alloc(0))]);
  }
}

const linhasDe = (f: Trechos["features"][number]) =>
  (f.geometry.type === "LineString" ? [f.geometry.coordinates] : f.geometry.coordinates).map((l) => l.map((p) => mercator(p as Ponto)));

/** Prepara os estados e as rodovias uma vez e devolve quem desenha cada prévia. */
export function pintor(trechos: Trechos, ufs: { features: { properties: { uf: string }; geometry: { type: string; coordinates: unknown } }[] }) {
  const estados = ufs.features.map(({ geometry: g }) =>
    (g.type === "Polygon" ? [g.coordinates as Ponto[][]] : (g.coordinates as Ponto[][][])).map((pol) => pol.map((anel) => anel.map(mercator))));
  const todas = trechos.features.map((f) => ({ p: f.properties, linhas: linhasDe(f) }));

  /** Destaca os trechos escolhidos e escreve os km de cada categoria. Com um estado, o enquadramento é o dele, e não o dos trechos. */
  return (nome: string, escolhido: (p: Trecho) => boolean, totais: { c: InfoCategoria; km: number }[], uf?: string): Buffer => {
    const minhas = todas.filter((t) => escolhido(t.p)), pts = minhas.flatMap((t) => t.linhas.flat());
    const quadro = uf ? ufs.features.flatMap((f, i) => (f.properties.uf === uf ? estados[i]!.flat(2) : [])) : pts;
    const xs = quadro.map((p) => p[0]), ys = quadro.map((p) => p[1]);
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)], [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    // Margem em volta e um mínimo de 2,5 graus, para a rodovia curta aparecer com o estado em volta.
    const escala = Math.min((L - 160) / Math.max(x1 - x0, 2.5), (MAPA - 90) / Math.max(y1 - y0, 1.4));
    const tela = ([x, y]: Ponto): Ponto => [L / 2 + (x - (x0 + x1) / 2) * escala, MAPA / 2 + (y - (y0 + y1) / 2) * escala];
    /** Projeta e tira os pontos que caem no mesmo pixel. */
    const curto = (l: Ponto[]) => {
      const r: Ponto[] = [];
      l.forEach((p, i) => {
        const q = tela(p), u = r.at(-1);
        if (!u || i === l.length - 1 || Math.hypot(q[0] - u[0], q[1] - u[1]) >= 1.2) r.push(q);
      });
      return r;
    };
    const t = new Tela();
    t.limpar(AGUA);
    const pols = estados.flat().map((pol) => pol.map(curto));
    for (const pol of pols) t.preencher(pol, TERRA);
    for (const pol of pols) for (const anel of pol) t.linha(anel, 1.6, DIVISA);
    for (const o of todas) if (!escolhido(o.p)) for (const l of o.linhas) t.linha(curto(l), 2.5, OUTRAS);
    const pintar = (c: InfoCategoria, grupo: Ponto[][]) => {
      const larg = 8 * Math.max(c.peso, 0.8);
      const traco = c.tracejado && (c.tracejado.map((v) => v * larg) as [number, number]);
      for (const l of grupo) t.linha(l, larg + 2 * Math.max(c.borda, 1.5), cor(c.contorno), traco);
      for (const l of grupo) t.linha(l, larg, cor(c.cor), traco);
      if (c.miolo) for (const l of grupo) t.linha(l, 2, BRANCO);
    };
    for (const c of [...CATEGORIAS].reverse()) pintar(c, minhas.filter((m) => m.p.categoria === c.id).flatMap((m) => m.linhas.map(curto)));
    // Placa com o nome, no canto mais vazio. Se cobrir alguma linha em todos eles, a placa encolhe.
    const letras = separar(nome), riscos = minhas.flatMap((m) => m.linhas.map(curto)), temAcento = letras.some((l) => /[\u0300-\u0303]/.test(l));
    const placa = (passo: number) => {
      const folga = temAcento ? passo * 1.6 : 0, largura = letras.length * passo * 5.6 + 44, altura = passo * 6 + 48 + folga;
      /** Quantos pixels de linha a placa esconderia ali. */
      const cobre = (cx: number, cy: number) => {
        let n = 0;
        for (const l of riscos)
          for (let i = 1; i < l.length; i++) {
            const a = l[i - 1]!, b = l[i]!, d = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1])));
            for (let k = 0; k <= d; k++) {
              const x = a[0] + ((b[0] - a[0]) * k) / d, y = a[1] + ((b[1] - a[1]) * k) / d;
              if (x > cx - 14 && x < cx + largura + 14 && y > cy - 14 && y < cy + altura + 14) n++;
            }
          }
        return n;
      };
      const cantos = [[36, 36], [L - 36 - largura, 36], [36, MAPA - 36 - altura], [L - 36 - largura, MAPA - 36 - altura]] as Ponto[];
      return cantos.map(([px, py]) => ({ px, py, passo, folga, largura, altura, coberto: cobre(px, py) })).reduce((a, b) => (b.coberto < a.coberto ? b : a));
    };
    const maior = Math.min(11, 480 / (letras.length * 5.6));
    const { px, py, passo, folga, largura, altura } = [1, 0.85, 0.7, 0.55].map((v) => placa(maior * v)).reduce((a, b) => (b.coberto < a.coberto ? b : a));
    t.preencher([[[px, py], [px + largura, py], [px + largura, py + altura], [px, py + altura], [px, py]]], TINTA);
    t.escrever(nome, px + 30, py + 24 + folga, passo, BRANCO);
    // Faixa com os km de cada categoria, na ordem da legenda.
    t.preencher([[[0, MAPA], [L, MAPA], [L, A], [0, A], [0, MAPA]]], BRANCO);
    t.linha([[0, MAPA], [L, MAPA]], 3, TINTA);
    const coluna = Math.min(290, (L - 72) / totais.length);
    const valores = totais.map((g) => km(g.km).replace("menos de", "<"));
    const cabe = (textos: string[], max: number) => Math.min(max, (coluna - 26) / (Math.max(...textos.map((x) => separar(x).length)) * 5.6));
    const passoKm = cabe(valores, 5.4), passoNome = cabe(totais.map((g) => NOME_CURTO[g.c.id]), 2.8);
    totais.forEach(({ c }, i) => {
      const x = 36 + i * coluna;
      pintar(c, [[[x + 6, MAPA + 24], [x + 66, MAPA + 24]]]);
      t.escrever(valores[i]!, x, MAPA + 44, passoKm, TINTA);
      t.escrever(NOME_CURTO[c.id], x, MAPA + 93, passoNome, TINTA);
    });
    return t.png();
  };
}
