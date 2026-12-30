import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { type Dispositivo, fimDoAno, GRUPOS, prazoDoDispositivo } from "../src/dados/dispositivos.ts";
import { planilha } from "../scripts/planilha.ts";

const lista = JSON.parse(readFileSync("public/dados/dispositivos.json", "utf8")) as Dispositivo[];

test("o ano de concessão vira o último mês dele", () => {
  assert.equal(fimDoAno("2026-04-01", 3), "2029-03");
  assert.equal(fimDoAno("2025-05-08", 3), "2028-05");
  assert.equal(fimDoAno("2026-01-01", 1), "2026-12");
});

test("sem início confirmado não vira data", () => {
  const d = { ...lista[0]!, ano: 5, pagina: 12 };
  assert.equal(prazoDoDispositivo(d, undefined), "até o 5º ano de concessão");
  assert.equal(prazoDoDispositivo(d, "2025-05-08"), "até mai/2030");
  assert.equal(prazoDoDispositivo({ ...d, ano: null }, "2025-05-08"), "veja no PER, p. 12");
});

test("todo dispositivo tem grupo conhecido e fica no Brasil", () => {
  const grupos = new Set(GRUPOS.map((g) => g.id));
  for (const d of lista) assert.ok(grupos.has(d.grupo) && d.lat < 6 && d.lat > -34 && d.lon < -34 && d.lon > -74 && d.pagina > 0, JSON.stringify(d));
});

test("só fica marcado como aproximado o que tem quilômetro para conferir", () => {
  for (const d of lista) if (d.aproximado !== undefined) assert.ok(d.aproximado === true && d.km !== null && d.rodovia, JSON.stringify(d));
});

test("a planilha abre no Excel em português", () => {
  assert.equal(planilha(["a", "b"], [["x;y", 1.5], ['diz "oi"', null]]), 'a;b\r\n"x;y";1,5\r\n"diz ""oi""";\r\n');
});
