import "@fontsource-variable/overpass/wght.css";
import "./estilo.css";
import { CATEGORIAS } from "./dados/categorias.ts";
import { dia, km, numero } from "./dados/formato.ts";
import type { Categoria } from "./dados/tipos.ts";
import { amostra } from "./interface/amostra.ts";
import { el } from "./interface/html.ts";

for (const c of CATEGORIAS) document.querySelector(`[data-amostra=${c.id}]`)!.innerHTML = amostra(c);

interface Resumo {
  mapa_exportado_em: string | null;
  trechos: number;
  km_por_categoria: Partial<Record<Categoria, number>>;
}

// Sem o resumo a página continua completa, só sem a data e os totais.
const r = (await fetch("./dados/resumo.json").then((r) => (r.ok ? r.json() : null), () => null)) as Resumo | null;
if (r) {
  const data = r.mapa_exportado_em ? `Dados atualizados em ${dia(r.mapa_exportado_em)}. ` : "";
  const p = el("atualizacao");
  p.textContent = `${data}O mapa tem ${numero(r.trechos)} trechos.`;
  p.hidden = false;
  for (const c of CATEGORIAS) document.querySelector(`[data-km=${c.id}]`)!.textContent = km(r.km_por_categoria[c.id] ?? 0);
}
