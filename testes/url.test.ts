import assert from "node:assert/strict";
import { test } from "node:test";
import { semFiltros } from "../src/dados/filtros.ts";
import { escreverUrl, type Estado, lerUrl } from "../src/url.ts";

const vazio: Estado = { filtros: semFiltros(), trecho: null, mapa: null, dispositivos: false };

test("sem nada escolhido, o endereço fica limpo", () => {
  assert.equal(escreverUrl(vazio), "");
  assert.deepEqual(lerUrl(""), vazio);
});

test("ida e volta não perde nada", () => {
  const e: Estado = {
    filtros: { categorias: new Set(["em_obras", "prevista"]), uf: "GO", rodovia: "BR-153", administracao: "Motiva Costeira & Litoral Sul", prazo: "ate-2030" },
    trecho: "br-153-abc123",
    mapa: { lat: -15.5, lon: -49.25, zoom: 7.5 },
    dispositivos: true,
  };
  assert.deepEqual(lerUrl(escreverUrl(e)), e);
  const nenhuma = { ...vazio, filtros: { ...semFiltros(), categorias: new Set<never>() } };
  assert.equal(lerUrl(escreverUrl(nenhuma)).filtros.categorias.size, 0);
});

test("endereço estragado não quebra", () => {
  assert.deepEqual(lerUrl("?uf=XX&prazo=ontem&mapa=a,b,c"), vazio);
  assert.equal(lerUrl("?mapa=-15,,3").mapa, null);
  assert.equal(lerUrl("?mapa=900,0,3").mapa, null);
  assert.equal(lerUrl("?uf=go").filtros.uf, "GO");
});
