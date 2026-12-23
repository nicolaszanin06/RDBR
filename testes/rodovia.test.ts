import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { linhaDoTempo, paginaDaRodovia, resumoDaRodovia } from "../src/dados/rodovia.ts";
import type { Trecho, Trechos } from "../src/dados/tipos.ts";

const trechos = (JSON.parse(readFileSync(new URL("../public/dados/trechos.geojson", import.meta.url), "utf8")) as Trechos).features.map((f) => f.properties);
const t = (p: Partial<Trecho>) => ({ titulo: "BR-1", km: 10, prazo: null, categoria: "prevista", rodovias: [], ...p }) as Trecho;

test("cada rodovia tem um endereço só seu", () => {
  assert.equal(paginaDaRodovia("BR-116"), "rodovia/br-116/");
  const todas = [...new Set(trechos.flatMap((p) => p.rodovias))];
  assert.equal(new Set(todas.map(paginaDaRodovia)).size, todas.length);
});

test("resumo segue a ordem da legenda e não mostra o que não existe", () => {
  assert.equal(resumoDaRodovia([t({ km: 30 }), t({ categoria: "duplicada", km: 1200 })]), "1.200 km de pista dupla e 30 km com duplicação prevista");
});

test("linha do tempo soma por ano e deixa de fora o que não tem data", () => {
  const anos = linhaDoTempo([t({ prazo: "2030-01" }), t({ prazo: "2029-12", km: 5 }), t({ prazo: "2030-05", categoria: "em_obras" }), t({}), t({ prazo: "2030-01", categoria: "duplicada" })]);
  assert.deepEqual(anos.map((a) => [a.ano, a.trechos.length, a.km, a.acumulado]), [["2029", 1, 5, 5], ["2030", 2, 20, 25]]);
});
