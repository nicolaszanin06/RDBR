import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buscar, criarIndice, indiceCidades } from "../src/dados/busca.ts";
import type { Trecho } from "../src/dados/tipos.ts";

const cidades = JSON.parse(readFileSync(new URL("../public/dados/cidades.json", import.meta.url), "utf8"));
const t = (titulo: string, rodovias: string[], administracao: string | null, km: number) =>
  ({ id: `${titulo}-${km}`, titulo, rodovias, administracao, km, ufs: { PR: km } }) as unknown as Trecho;
// Exemplos próprios: os trechos do mapa mudam e o teste não pode depender deles.
const indice = [
  ...criarIndice([
    t("BR-116", ["BR-116"], "116 Sertões", 300),
    t("BR-116", ["BR-116"], "Ecovias Araguaia", 100),
    t("SP-116", ["SP-116"], null, 5),
    t("Contorno de Curitiba", [], "Litoral Sul", 10),
    t("Contorno de Curitiba", [], "Litoral Sul", 44),
  ]),
  ...indiceCidades(cidades),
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
  const contorno = primeiro("contorno curitiba")!;
  assert.equal(contorno.nome, "Contorno de Curitiba");
  // O maior pedaço vem na frente: é a ficha que a busca abre.
  assert.deepEqual(contorno.tipo === "trecho" && contorno.ids, ["Contorno de Curitiba-44", "Contorno de Curitiba-10"]);
  const goiania = primeiro("goiania")!;
  assert.deepEqual([goiania.tipo, goiania.nome], ["cidade", "Goiânia"]);
  assert.equal(primeiro("goias")!.tipo, "estado");
  assert.ok(buscar("gurupi to", indice).some((r) => r.tipo === "cidade" && r.uf === "TO"));
});

test("busca vazia ou sem resultado", () => {
  assert.deepEqual(buscar("  - ", indice), []);
  assert.deepEqual(buscar("xyzxyz", indice), []);
});
