import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buscar, criarIndice, indiceCidades } from "../src/dados/busca.ts";
import type { Trechos } from "../src/dados/tipos.ts";

const ler = (f: string) => JSON.parse(readFileSync(new URL(`../public/dados/${f}`, import.meta.url), "utf8"));
const indice = [
  ...criarIndice((ler("trechos.geojson") as Trechos).features.map((f) => f.properties)),
  ...indiceCidades(ler("cidades.json")),
];
const primeiro = (t: string) => buscar(t, indice)[0];

test("jeitos de escrever a rodovia dão no mesmo", () => {
  const esperado = buscar("BR-116", indice);
  assert.equal(esperado[0]!.nome, "BR-116");
  for (const t of ["br116", "BR 116", "Br-116", " br - 116 "]) assert.deepEqual(buscar(t, indice), esperado, t);
  assert.equal(primeiro("116")!.nome, "BR-116");
});

test("acha administração, contorno, cidade e estado sem acento", () => {
  assert.deepEqual([primeiro("ecovias araguaia")!.tipo, primeiro("ecovias araguaia")!.nome], ["administracao", "Ecovias Araguaia"]);
  assert.equal(primeiro("contorno curitiba")!.nome, "Contorno de Curitiba");
  const goiania = primeiro("goiania")!;
  assert.deepEqual([goiania.tipo, goiania.nome], ["cidade", "Goiânia"]);
  assert.equal(primeiro("goias")!.tipo, "estado");
  assert.ok(buscar("gurupi to", indice).some((r) => r.tipo === "cidade" && r.uf === "TO"));
});

test("busca vazia ou sem resultado", () => {
  assert.deepEqual(buscar("  - ", indice), []);
  assert.deepEqual(buscar("xyzxyz", indice), []);
});
