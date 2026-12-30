import { LngLatBounds, Map as Mapa, NavigationControl, AttributionControl } from "maplibre-gl";
import type { GeoJSONSource } from "maplibre-gl";
import "./trabalhador.ts";
import type { FeatureCollection } from "geojson";
import { CONFIG } from "../config.ts";
import { CATEGORIAS } from "../dados/categorias.ts";
import type { Pedaco } from "../dados/viagem.ts";
import { buscarFundo, FUNDO_VAZIO, vigiarFundo } from "./fundo.ts";

/** Mapa pequeno da página da viagem. Devolve a função que desenha o caminho. */
export async function criarMapaDaRota(alvo: HTMLElement): Promise<(p: Pedaco[]) => void> {
  const fundo = await buscarFundo();
  const mapa = new Mapa({
    container: alvo, style: fundo ?? FUNDO_VAZIO, bounds: CONFIG.brasil, dragRotate: false, pitchWithRotate: false, touchPitch: false,
    maxZoom: 15, attributionControl: false, cooperativeGestures: true,
    locale: {
      "NavigationControl.ZoomIn": "Aproximar", "NavigationControl.ZoomOut": "Afastar",
      "AttributionControl.ToggleAttribution": "Mostrar ou ocultar créditos", "Map.Title": "Mapa do caminho",
      "CooperativeGesturesHandler.WindowsHelpText": "Use Ctrl e a roda do mouse para aproximar o mapa",
      "CooperativeGesturesHandler.MacHelpText": "Use ⌘ e a roda do mouse para aproximar o mapa",
      "CooperativeGesturesHandler.MobileHelpText": "Use dois dedos para mover o mapa",
    },
  });
  mapa.touchZoomRotate.disableRotation();
  mapa.addControl(new NavigationControl({ showCompass: false }), "top-right");
  mapa.addControl(new AttributionControl({ compact: true }));
  await new Promise<void>((ok) => mapa.once("style.load", () => ok()));
  vigiarFundo(mapa, fundo !== null);
  const nomes = mapa.getStyle().layers.find((c) => c.type === "symbol")?.id;
  mapa.addSource("rota", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  mapa.addLayer({ id: "rota-contorno", type: "line", source: "rota", layout: { "line-join": "round", "line-cap": "round" }, paint: { "line-color": "#16191b", "line-width": 8 } }, nomes);
  mapa.addLayer({ id: "rota-fora", type: "line", source: "rota", filter: ["==", ["get", "categoria"], ""], paint: { "line-color": "#fff", "line-width": 5 } }, nomes);
  for (const c of CATEGORIAS)
    mapa.addLayer({ id: `rota-${c.id}`, type: "line", source: "rota", filter: ["==", ["get", "categoria"], c.id], paint: { "line-color": c.cor, "line-width": 5 } }, nomes);

  return (pedacos) => {
    const dados: FeatureCollection = {
      type: "FeatureCollection",
      features: pedacos.map((p) => ({ type: "Feature", properties: { categoria: p.trecho?.categoria ?? "" }, geometry: { type: "LineString", coordinates: p.pontos } })),
    };
    mapa.getSource<GeoJSONSource>("rota")!.setData(dados);
    const caixa = new LngLatBounds();
    for (const p of pedacos) for (const q of p.pontos) caixa.extend(q);
    mapa.resize();
    mapa.fitBounds(caixa, { padding: 40, maxZoom: 13, duration: 0 });
  };
}
