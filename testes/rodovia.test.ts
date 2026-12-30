import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ehConcessionaria, linhaDoTempo, noEstado, paginaDaConcessionaria, paginaDaRodovia, paginaDoEstado, porcentagemDuplicada, resumoDaRodovia, trechosNoEstado } from "../src/dados/rodovia.ts";
import { somaMeses, UFS } from "../src/dados/formato.ts";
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

test("estados e concessionárias têm endereço próprio, e órgão público não é concessionária", () => {
  assert.equal(paginaDoEstado("SP"), "estado/sao-paulo/");
  assert.equal(new Set(Object.keys(UFS).map(paginaDoEstado)).size, 27);
  const nomes = [...new Set(trechos.map((p) => p.administracao))].filter(ehConcessionaria);
  assert.equal(new Set(nomes.map(paginaDaConcessionaria)).size, nomes.length);
  for (const n of ["DNIT", "DER-SP", "SEINFRA", "SEINF-RR", "Prefeitura do Rio", "Prefeitura de BH/DNIT", null]) assert.equal(ehConcessionaria(n), false, String(n));
  for (const n of ["Eixo SP", "SP Vias", "Rota do Pará", "CART"]) assert.equal(ehConcessionaria(n), true, n);
  assert.deepEqual(["BA", "GO", "PR"].map(noEstado), ["na Bahia", "em Goiás", "no Paraná"]);
});

test("no estado conta só o km dentro dele", () => {
  assert.deepEqual(trechosNoEstado([t({ km: 30, ufs: { GO: 20, DF: 10 } }), t({ ufs: { SP: 10 } })], "DF").map((p) => p.km), [10]);
});

test("progresso só diz 0% ou 100% quando é exato", () => {
  const p = (dupla: number, resto: number) => porcentagemDuplicada([t({ categoria: "duplicada", km: dupla }), t({ km: resto })]);
  assert.deepEqual([p(0, 10), p(1, 999), p(62, 38), p(999, 1), p(10, 0)], [0, 1, 62, 99, 100]);
});

test("soma de meses vira o ano", () => {
  assert.deepEqual([somaMeses("2026-12", 12), somaMeses("2026-12", 1), somaMeses("2026-01", 11)], ["2027-12", "2027-01", "2026-12"]);
});
