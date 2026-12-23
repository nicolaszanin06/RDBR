import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { totais } from "../src/dados/carregar.ts";
import { dia, mesAno, textoGatilho, textoPrazo, vencido } from "../src/dados/formato.ts";
import type { Trecho, Trechos } from "../src/dados/tipos.ts";
import { esc } from "../src/interface/html.ts";

const ler = (f: string) => JSON.parse(readFileSync(new URL(`../public/dados/${f}`, import.meta.url), "utf8"));
const trechos = (ler("trechos.geojson") as Trechos).features.map((f) => f.properties);
const base: Trecho = { ...trechos[0]!, categoria: "prevista", prazo: null, prazo_tipo: null, ano_concessao: null, prazo_situacao: null };
const hoje = new Date(2026, 11, 23);

test("datas em português", () => {
  assert.equal(mesAno("2029-03"), "mar/2029");
  assert.equal(dia("2026-04-01"), "01/04/2026");
});

test("prazo vale até o fim do mês", () => {
  assert.equal(vencido({ prazo: "2026-12" }, hoje), false);
  assert.equal(vencido({ prazo: "2026-11" }, hoje), true);
  assert.equal(vencido({ prazo: null }, hoje), false);
});

test("toda data vem com o aviso de limite do contrato", () => {
  for (const p of trechos.filter((p) => p.prazo || p.prazo_tipo === "ano_concessao")) {
    const t = textoPrazo(p, hoje)!;
    assert.match(t.valor, /^até /);
    assert.ok(t.avisos.some((a) => a.includes("limite do contrato")), p.id);
  }
});

test("ano de concessão não vira data", () => {
  const t = textoPrazo({ ...base, prazo_tipo: "ano_concessao", ano_concessao: 5, inicio_concessao: null }, hoje)!;
  assert.equal(t.valor, "até o 5º ano de concessão");
});

test("sem dado, o site diz não informado", () => {
  assert.equal(textoPrazo(base, hoje)!.valor, "não informado");
  assert.equal(textoGatilho(null), "não informado");
});

test("gatilho com um ou dois valores", () => {
  assert.equal(textoGatilho({ min: 14100, max: 17200, por_sentido: true }), "14.100 a 17.200 veículos equivalentes por dia, por sentido");
  assert.equal(textoGatilho({ min: 9000, max: 9000, por_sentido: false }), "9.000 veículos equivalentes por dia");
});

test("totais batem com o resumo.json", () => {
  const t = totais(trechos);
  for (const [c, km] of Object.entries(ler("resumo.json").km_por_categoria as Record<string, number>))
    assert.ok(Math.abs(t[c]! - km) < 0.06, c);
});

test("texto dos dados é escapado", () => assert.equal(esc(`<b a="1">'&`), "&#60;b a=&#34;1&#34;&#62;&#39;&#38;"));
