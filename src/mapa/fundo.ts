import type { Map as Mapa, StyleSpecification } from "maplibre-gl";
import { CONFIG } from "../config.ts";
import urlEstados from "../../dados/uf.geojson?url";

/** Usado quando o OpenFreeMap não responde. */
export const FUNDO_VAZIO: StyleSpecification = {
  version: 8,
  sources: {},
  layers: [{ id: "mar", type: "background", paint: { "background-color": "#dfe6e8" } }],
};

const NOME_PT = ["coalesce", ["get", "name:pt"], ["get", "name:latin"], ["get", "name"]];

/** Baixa o estilo do fundo; devolve nulo se falhar ou demorar. */
export async function buscarFundo(): Promise<StyleSpecification | null> {
  try {
    const r = await fetch(CONFIG.estiloFundo, { signal: AbortSignal.timeout(CONFIG.esperaFundoMs) });
    if (!r.ok) return null;
    const estilo = (await r.json()) as StyleSpecification;
    return Array.isArray(estilo.layers) ? ajustar(estilo) : null;
  } catch {
    return null;
  }
}

/** Nomes em português e divisas estaduais visíveis já no Brasil inteiro. */
function ajustar(estilo: StyleSpecification): StyleSpecification {
  for (const c of estilo.layers) {
    if (c.type === "symbol" && c.layout && JSON.stringify(c.layout["text-field"] ?? "").includes("name_en"))
      c.layout["text-field"] = NOME_PT as never;
  }
  const i = estilo.layers.findIndex((c) => "source-layer" in c && c["source-layer"] === "boundary");
  const base = estilo.layers[i];
  if (base && "source" in base)
    estilo.layers.splice(i, 0, {
      id: "divisas-estados",
      type: "line",
      source: base.source as string,
      "source-layer": "boundary",
      filter: ["all", ["==", ["get", "admin_level"], 4], ["!=", ["get", "maritime"], 1]],
      paint: { "line-color": "#a9afb2", "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.6, 8, 1.4] },
    });
  return estilo;
}

/** Falhas seguidas antes de desistir do fundo; uma só pode ser um soluço da rede. */
const FALHAS = 3;

/** Desenha os estados enquanto o fundo não chega ou falha, e os retira se ele voltar. */
export function vigiarFundo(mapa: Mapa, temFundo: boolean) {
  const estados = ["estados", "estados-divisa"];
  let falhas = 0;
  let mostrando = false;
  let noAr = false;
  const mostrar = (sim: boolean) => {
    if (sim === mostrando) return;
    mostrando = sim;
    if (!sim) {
      for (const id of estados) mapa.removeLayer(id);
      mapa.removeSource("estados");
      return;
    }
    // Logo acima da cor de base, por baixo de todo o resto.
    const antes = mapa.getStyle().layers[1]?.id;
    mapa.addSource("estados", { type: "geojson", data: urlEstados, attribution: "Divisas: click_that_hood" });
    mapa.addLayer({ id: "estados", type: "fill", source: "estados", paint: { "fill-color": "#f6f5f0" } }, antes);
    mapa.addLayer(
      { id: "estados-divisa", type: "line", source: "estados", paint: { "line-color": "#a9afb2", "line-width": 1 } },
      antes,
    );
  };
  if (!temFundo) return mostrar(true);

  const proprias = new Set(["trechos", "selecionado", "pontos", "estados", "dispositivos", "rota"]);
  const relogio = setTimeout(() => mostrar(true), CONFIG.esperaFundoMs);
  mapa.on("error", (e) => {
    const { sourceId, tile } = e as { sourceId?: string; tile?: unknown };
    if (sourceId && proprias.has(sourceId)) return;
    // Sem o índice do fundo não vem quadro nenhum: não adianta esperar mais falhas.
    if ((sourceId && !tile) || ++falhas >= FALHAS) {
      noAr = false;
      mostrar(true);
    }
  });
  mapa.on("sourcedata", (e) => {
    if (!e.tile || proprias.has(e.sourceId)) return;
    if (noAr && !falhas) return;
    // Quadro que não existe (404) chega como vazio, sem erro: só vale se tiver conteúdo.
    if (!["water", "boundary", "place"].some((c) => mapa.querySourceFeatures(e.sourceId, { sourceLayer: c }).length)) return;
    noAr = true;
    clearTimeout(relogio);
    falhas = 0;
    mostrar(false);
  });
}
