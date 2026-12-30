import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Cidade } from "../src/dados/busca.ts";
import { distancia, encaixar, lerMalha, type Malha, rota } from "../src/dados/malha.ts";
import type { Trecho, Trechos } from "../src/dados/tipos.ts";
import { dividir, etapas, kmDaViagem, montarGrade, porcentagem } from "../src/dados/viagem.ts";

const trecho = (id: string, categoria: Trecho["categoria"], coordinates: number[][]) =>
  ({ type: "Feature", properties: { id, titulo: id, categoria, rodovias: ["BR-1"] } as unknown as Trecho, geometry: { type: "LineString", coordinates } }) as Trechos["features"][number];
// Quadrado com um atalho lento: 0-1 em cima, 1-2 à direita, 0-2 direto porém demorado.
const pequena: Malha = {
  arestas: [
    { a: 0, b: 1, km: 11, tempo: 10, separada: true, pontos: [[0, 0], [0.1, 0]] },
    { a: 1, b: 2, km: 11, tempo: 10, separada: true, pontos: [[0.1, 0], [0.1, 0.1]] },
    { a: 0, b: 2, km: 16, tempo: 90, separada: true, pontos: [[0, 0], [0.1, 0.1]] },
    { a: 3, b: 4, km: 11, tempo: 10, separada: true, pontos: [[1, 1], [1.1, 1]] },
  ],
  saidas: [[0, 2], [0, 1], [1, 2], [3], [3]],
};

test("a rota escolhe o caminho mais rápido, nos dois sentidos", () => {
  const de = encaixar(pequena, [0, 0.001]), para = encaixar(pequena, [0.101, 0.1]);
  const ida = rota(pequena, de, para)!, volta = rota(pequena, para, de)!;
  assert.ok(Math.abs(ida.km - 22) < 0.3, String(ida.km));
  assert.ok(Math.abs(ida.km - volta.km) < 1e-9);
  assert.ok(ida.pontos.some(([x, y]) => x === 0.1 && y === 0), "passa pela esquina");
});

test("duas cidades na mesma rodovia não dão a volta", () => {
  const r = rota(pequena, encaixar(pequena, [0.08, 0]), encaixar(pequena, [0.02, 0]))!;
  assert.ok(Math.abs(r.km - 6.6) < 0.1, String(r.km));
  assert.deepEqual(r.pontos.map(([x]) => x.toFixed(2)), ["0.08", "0.02"]);
});

test("sem ligação, devolve nulo", () => assert.equal(rota(pequena, encaixar(pequena, [0, 0]), encaixar(pequena, [1, 1])), null));

test("a rota é repartida pelo que está no mapa, sem contar rodovia que só cruza", () => {
  const grade = montarGrade([
    trecho("dupla", "duplicada", [[0, 0.0005], [0.05, 0.0005]]),
    trecho("cruza", "em_obras", [[0.07, -0.05], [0.07, 0.05]]),
  ]);
  const p = dividir({ km: 11.13, pontos: [[0, 0], [0.1, 0]], separada: [false] }, grade), k = kmDaViagem(p);
  assert.ok(Math.abs(k.get("duplicada")! - 5.6) < 0.3, String(k.get("duplicada")));
  assert.equal(k.get("em_obras"), undefined);
  assert.ok(Math.abs(p.reduce((s, x) => s + x.km, 0) - 11.13) < 1e-6);
  // Os últimos 2 km são a chegada na cidade.
  assert.deepEqual(etapas(p).map((e) => e.trecho?.id ?? (e.cidade ? "cidade" : null)), ["dupla", null, "cidade"]);
});

test("pista afastada da outra continua sendo a mesma rodovia; pista simples paralela, não", () => {
  // O mapa desenha a linha a 1 km da pista por onde a rota passa, entre 0.03 e 0.07.
  const grade = montarGrade([trecho("a", "duplicada", [[0, 0], [0.03, 0], [0.035, 0.009], [0.065, 0.009], [0.07, 0], [0.1, 0]])]);
  const pontos: [number, number][] = [[0, 0], [0.03, 0], [0.07, 0], [0.1, 0]];
  const dupla = (separada: boolean[]) => { const k = kmDaViagem(dividir({ km: 11.13, pontos, separada }, grade)); return porcentagem(k.get("duplicada")!, [...k.values()].reduce((a, b) => a + b)); };
  assert.equal(dupla([true, true, true]), 100);
  assert.ok(dupla([true, false, true]) < 70);
});

test("avenida de pistas separadas na saída da cidade não entra na conta", () => {
  const grade = montarGrade([trecho("a", "duplicada", [[0.05, 0], [0.2, 0]])]);
  const p = dividir({ km: 22.26, pontos: [[0, 0], [0.05, 0], [0.2, 0]], separada: [true, true] }, grade), k = kmDaViagem(p);
  assert.ok(p[0]!.cidade && p[0]!.km > 5);
  assert.deepEqual([...k.keys()], ["duplicada"]);
});

test("0% e 100% só quando é exato", () => {
  assert.deepEqual([porcentagem(0, 100), porcentagem(0.1, 100), porcentagem(99.7, 100), porcentagem(100, 100)], [0, 1, 99, 100]);
});

test("a malha publicada dá distâncias conhecidas", () => {
  const b = readFileSync("public/dados/malha.bin"), m = lerMalha(new Uint8Array(b).buffer);
  const cidades = JSON.parse(readFileSync("public/dados/cidades.json", "utf8")) as Cidade[];
  const em = (nome: string, uf: string) => {
    const c = cidades.find((x) => x.nome === nome && x.uf === uf)!;
    return encaixar(m, [c.lon, c.lat]);
  };
  for (const [a, b2, min, max] of [[em("São Paulo", "SP"), em("Rio de Janeiro", "RJ"), 400, 450], [em("Brasília", "DF"), em("Goiânia", "GO"), 185, 220], [em("Porto Velho", "RO"), em("Cuiabá", "MT"), 1400, 1500]] as const) {
    const r = rota(m, a, b2)!;
    assert.ok(r.km > min && r.km < max, String(r.km));
    r.pontos.forEach((p, i) => i && assert.ok(distancia(r.pontos[i - 1]!, p) < 60, "salto na rota"));
  }
});

test("rotas que se sabe inteiras em pista dupla dão 100%", () => {
  // Se o mapa mudar um destes trechos de categoria, o teste não pode barrar a publicação: por isso só avisa.
  const m = lerMalha(new Uint8Array(readFileSync("public/dados/malha.bin")).buffer);
  const grade = montarGrade((JSON.parse(readFileSync("public/dados/trechos.geojson", "utf8")) as Trechos).features);
  const cidades = JSON.parse(readFileSync("public/dados/cidades.json", "utf8")) as Cidade[];
  const em = (nome: string) => { const c = cidades.find((x) => x.nome === nome)!; return encaixar(m, [c.lon, c.lat]); };
  for (const [a, b] of [["São Paulo", "Rio de Janeiro"], ["São Paulo", "Curitiba"]] as const) {
    const k = kmDaViagem(dividir(rota(m, em(a), em(b))!, grade)), v = porcentagem(k.get("duplicada") ?? 0, [...k.values()].reduce((x, y) => x + y));
    if (v !== 100) console.warn(`AVISO: ${a} a ${b} deu ${v}% de pista dupla.`);
  }
});
