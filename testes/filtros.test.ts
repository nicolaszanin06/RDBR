import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { emUso, filtrando, type Filtros, opcoes, passa, semFiltros, SEM_ADMINISTRACAO, totais } from "../src/dados/filtros.ts";
import type { Trechos } from "../src/dados/tipos.ts";

const ler = (f: string) => JSON.parse(readFileSync(new URL(`../public/dados/${f}`, import.meta.url), "utf8"));
const trechos = (ler("trechos.geojson") as Trechos).features.map((f) => f.properties);
const resumo = ler("resumo.json");
const hoje = new Date(2026, 11, 23);
const com = (f: Partial<Filtros>) => {
  const filtros = { ...semFiltros(), ...f };
  return { filtros, lista: trechos.filter((p) => passa(p, filtros, hoje)) };
};

test("sem filtro, os km batem com o resumo.json", () => {
  const { filtros, lista } = com({});
  assert.equal(lista.length, resumo.trechos);
  const t = totais(lista, filtros);
  for (const [c, km] of Object.entries(resumo.km_por_categoria as Record<string, number>))
    assert.ok(Math.abs(t[c as keyof typeof t] - km) < 0.06, c);
});

test("por estado, conta só os km dentro dele, como no resumo.json", () => {
  for (const [uf, porCategoria] of Object.entries(resumo.km_por_uf as Record<string, Record<string, number>>)) {
    const { filtros, lista } = com({ uf });
    const t = totais(lista, filtros);
    for (const c of Object.keys(t) as (keyof typeof t)[])
      assert.ok(Math.abs(t[c] - (porCategoria[c] ?? 0)) < 0.06, `${uf} ${c}`);
  }
});

test("prazo até o ano, vencido e sem data não incluem duplicada", () => {
  const ate = com({ prazo: "ate-2030" }).lista;
  assert.ok(ate.every((p) => p.prazo! <= "2030-12" && p.categoria !== "duplicada"));
  const vencidos = com({ prazo: "vencido" }).lista;
  assert.ok(vencidos.every((p) => p.prazo! < "2026-12") && vencidos.every((p) => ate.includes(p)));
  const sem = com({ prazo: "sem-data" }).lista;
  assert.ok(sem.every((p) => p.prazo === null && p.categoria !== "duplicada"));
  const ultimo = opcoes(trechos).anos.at(-1) ?? "2030";
  assert.equal(com({ prazo: `ate-${ultimo}` }).lista.length + sem.length, trechos.filter((p) => p.categoria !== "duplicada").length);
});

test("filtros se combinam", () => {
  const p = trechos.find((p) => p.rodovias.length && p.administracao)!;
  const uf = Object.keys(p.ufs)[0]!;
  const { lista } = com({ uf, rodovia: p.rodovias[0]!, administracao: p.administracao! });
  assert.ok(lista.includes(p));
  assert.ok(lista.every((q) => uf in q.ufs && q.rodovias.includes(p.rodovias[0]!) && q.administracao === p.administracao));
  assert.ok(com({ administracao: SEM_ADMINISTRACAO }).lista.every((q) => q.administracao === null));
});

test("contagem de filtros em uso", () => {
  assert.equal(filtrando(semFiltros()), false);
  assert.equal(emUso(com({ uf: "SP", prazo: "vencido" }).filtros), 2);
  assert.equal(filtrando(com({ categorias: new Set(["duplicada"]) }).filtros), true);
});
