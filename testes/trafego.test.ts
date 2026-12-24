import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import type { Trechos } from "../src/dados/tipos.ts";
import { type Contagem, textoContagem, textoPorcentagem, textoPosto, type Trafego } from "../src/dados/trafego.ts";

const c: Contagem = { municipio: "Frutal", uf: "MG", rodovia: "BR-153", km: 185.04, km_fim: null, ano: 2025, dias: 250, medido: 5575, estimativa: [8200, 9900], gatilho: [10100, 10100], gatilho_no_posto: true, por_sentido: false, equivalente: true, porcentagem: [81, 98] };

test("a contagem mostra o medido, a estimativa e o gatilho sem misturar as medidas", () => {
  assert.equal(textoContagem(c), "5.575 veículos por dia em 2025. Estimativa: 8.200 a 9.900 equivalentes. Gatilho neste ponto: 10.100.");
  assert.equal(textoPorcentagem(c), "81 a 98% do gatilho");
  assert.equal(textoContagem({ ...c, por_sentido: true, gatilho: [5672, 5685] }), "5.575 veículos por dia no sentido mais carregado em 2025. Estimativa: 8.200 a 9.900 equivalentes. Gatilho neste ponto: 5.672 a 5.685 por sentido.");
  assert.equal(textoContagem({ ...c, estimativa: null, gatilho_no_posto: false }), "5.575 veículos por dia em 2025. Gatilho do trecho: 10.100.");
  assert.equal(textoPorcentagem({ ...c, porcentagem: null }), "sem estimativa");
});

test("o valor da planilha aparece como aproximado e com o trecho contado", () => {
  const l: Contagem = { ...c, municipio: null, km: 108.1, km_fim: 129.9, dias: null, medido: 6088, estimativa: [10300, 10300], gatilho: [12300, 12300], porcentagem: [84, 84] };
  assert.equal(textoPosto(l), "MG, km 108 a 130");
  assert.equal(textoPorcentagem(l), "cerca de 84% do gatilho");
  assert.equal(textoContagem(l), "6.088 veículos por dia em 2025, pela planilha do DNIT. Estimativa: cerca de 10.300 equivalentes. Gatilho neste ponto: 12.300.");
});

test("toda contagem publicada é de um trecho por gatilho que existe", () => {
  const ler = (f: string) => JSON.parse(readFileSync(new URL(`../public/dados/${f}`, import.meta.url), "utf8"));
  const ids = new Set((ler("trechos.geojson") as Trechos).features.filter((f) => f.properties.categoria === "gatilho").map((f) => f.properties.id));
  for (const id of Object.keys((ler("trafego.json") as Trafego).trechos)) assert.ok(ids.has(id), id);
});
