import { AttributionControl, Map as Mapa, Marker, NavigationControl } from "maplibre-gl";
import type { ExpressionSpecification, GeoJSONSource, PointLike, StyleSpecification } from "maplibre-gl";
import "./trabalhador.ts";
import type { Feature, FeatureCollection } from "geojson";
import { CONFIG } from "../config.ts";
import { CATEGORIAS, categoria } from "../dados/categorias.ts";
import { type Dispositivo, GRUPOS } from "../dados/dispositivos.ts";
import type { Trecho, Trechos } from "../dados/tipos.ts";
import { celular } from "../interface/html.ts";
import type { Estado } from "../url.ts";
import { linhas, meio } from "./geometria.ts";
import { FUNDO_VAZIO, vigiarFundo } from "./fundo.ts";

const MAX_PONTOS = 40;
const VOO_MS = 1500;

type FeicaoTrecho = Trechos["features"][number];

const largura = (extra: number, peso = 1): ExpressionSpecification => [
  "interpolate", ["linear"], ["zoom"],
  3, 1.6 * peso + extra * 0.4, 5, 2.4 * peso + extra * 0.5, 7, 3.4 * peso + extra, 10, 5 * peso + extra, 14, 8 * peso + extra,
];

export type Posicao = NonNullable<Estado["mapa"]>;

export interface Opcoes {
  alvo: HTMLElement;
  trechos: Trechos;
  fundo: StyleSpecification | null;
  /** Posição que veio no link; nula mostra o Brasil. */
  posicao: Posicao | null;
  /** Avisa quando o mapa para de se mover. */
  aoMover: (p: Posicao) => void;
  aoEscolher: (p: Trecho | Dispositivo | null, ponto: [number, number]) => void;
  dica: (p: Trecho | Dispositivo | null, x: number, y: number) => void;
  /** Dentro de outro site: a roda do mouse e um dedo só continuam rolando a página. */
  incorporado: boolean;
}

export async function criarMapa(o: Opcoes) {
  const porId = new Map(o.trechos.features.map((f) => [f.properties.id, f]));
  const mapa = new Mapa({
    container: o.alvo,
    style: o.fundo ?? FUNDO_VAZIO,
    ...(o.posicao
      ? { center: [o.posicao.lon, o.posicao.lat] as [number, number], zoom: o.posicao.zoom }
      : { bounds: CONFIG.brasil, fitBoundsOptions: { padding: 16 } }),
    minZoom: 2,
    maxZoom: 17,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    attributionControl: false,
    cooperativeGestures: o.incorporado,
    locale: {
      "NavigationControl.ZoomIn": "Aproximar",
      "NavigationControl.ZoomOut": "Afastar",
      "AttributionControl.ToggleAttribution": "Mostrar ou ocultar créditos",
      "Map.Title": "Mapa das rodovias",
      "CooperativeGesturesHandler.WindowsHelpText": "Use Ctrl e a roda do mouse para aproximar o mapa",
      "CooperativeGesturesHandler.MacHelpText": "Use ⌘ e a roda do mouse para aproximar o mapa",
      "CooperativeGesturesHandler.MobileHelpText": "Use dois dedos para mover o mapa",
    },
  });
  mapa.touchZoomRotate.disableRotation();
  mapa.keyboard.disableRotation();
  mapa.addControl(new NavigationControl({ showCompass: false }), "top-right");
  mapa.addControl(
    new AttributionControl({
      customAttribution: `Traçado: <a href="${CONFIG.myMaps}" target="_blank" rel="noopener">Mapa de Rodovias Duplicadas</a>`,
    }),
  );

  await new Promise<void>((ok) => mapa.once("style.load", () => ok()));
  vigiarFundo(mapa, o.fundo !== null);

  // As rodovias ficam abaixo dos nomes de cidade.
  const nomes = mapa.getStyle().layers.find((c) => c.type === "symbol")?.id;
  mapa.addSource("trechos", { type: "geojson", data: o.trechos, tolerance: 0.3 });
  mapa.addSource("selecionado", { type: "geojson", data: { type: "FeatureCollection", features: [] } });

  // De trás para a frente: a duplicada fica por cima.
  const ordem = [...CATEGORIAS].reverse();
  const filtroDe = new Map<string, ExpressionSpecification>();
  const numeroDe = new Map(o.trechos.features.map((f) => [f.properties.id, f.id as number]));
  for (const c of ordem) {
    const filtro: ExpressionSpecification = ["==", ["get", "categoria"], c.id];
    const ids = [`${c.id}-contorno`, c.id];
    // O tracejado é medido em larguras da linha: com o contorno proporcional, os dois traços coincidem.
    const k = 1 + c.borda * 0.35;
    mapa.addLayer({
      id: ids[0]!, type: "line", source: "trechos", filter: filtro,
      layout: { "line-join": "round", "line-cap": "butt" },
      paint: { "line-color": c.contorno, ...(c.tracejado
        ? { "line-width": largura(0, c.peso * k), "line-dasharray": c.tracejado.map((n) => n / k) }
        : { "line-width": largura(c.borda, c.peso) }) },
    }, nomes);
    mapa.addLayer({
      id: c.id, type: "line", source: "trechos", filter: filtro,
      layout: { "line-join": "round", "line-cap": "butt" },
      paint: { "line-color": c.cor, "line-width": largura(0, c.peso), ...(c.tracejado && { "line-dasharray": c.tracejado }) },
    }, nomes);
    if (c.miolo) {
      ids.push(`${c.id}-miolo`);
      mapa.addLayer({
        id: `${c.id}-miolo`, type: "line", source: "trechos", filter: filtro, minzoom: 5.5,
        layout: { "line-join": "round" },
        paint: {
          "line-color": "#ffffff", "line-dasharray": [5, 4],
          "line-width": ["interpolate", ["linear"], ["zoom"], 5.5, 0.7, 10, 1.4, 14, 2.2],
        },
      }, nomes);
    }
    for (const id of ids) filtroDe.set(id, filtro);
  }
  const corSelecionada: ExpressionSpecification = [
    "match", ["get", "categoria"], ...CATEGORIAS.flatMap((c) => [c.id, c.cor]), "#000000",
  ] as unknown as ExpressionSpecification;
  for (const [id, extra, cor] of [["sel-fora", 10, "#16191b"], ["sel-meio", 6, "#ffffff"], ["sel-cor", 1, corSelecionada]] as const)
    mapa.addLayer({
      id, type: "line", source: "selecionado",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": cor, "line-width": largura(extra) },
    }, nomes);

  // Com poucos resultados no filtro, um ponto em cada trecho: linhas curtas somem no mapa do país.
  mapa.addSource("pontos", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  mapa.addLayer({
    id: "pontos", type: "circle", source: "pontos", maxzoom: 8,
    paint: { "circle-radius": 6, "circle-color": corSelecionada, "circle-stroke-color": "#16191b", "circle-stroke-width": 1.5 },
  }, nomes);

  /** O trecho mais perto do ponto, dentro de uma folga maior que a linha. */
  function perto(x: number, y: number, folga: number): FeicaoTrecho | null {
    const caixa: [PointLike, PointLike] = [[x - folga, y - folga], [x + folga, y + folga]];
    const camadas = [...CATEGORIAS.map((c) => c.id), "pontos"];
    let melhor: FeicaoTrecho | null = null;
    let menor = Infinity;
    const vistos = new Set<string>();
    for (const r of mapa.queryRenderedFeatures(caixa, { layers: camadas })) {
      const f = porId.get(r.properties.id as string);
      if (!f || vistos.has(f.properties.id)) continue;
      vistos.add(f.properties.id);
      const d = distancia(f, x, y);
      if (d < menor) [menor, melhor] = [d, f];
    }
    return melhor;
  }

  function distancia(f: FeicaoTrecho, x: number, y: number): number {
    let menor = Infinity;
    for (const linha of linhas(f)) {
      let a = mapa.project(linha[0] as [number, number]);
      for (let i = 1; i < linha.length; i++) {
        const b = mapa.project(linha[i] as [number, number]);
        const dx = b.x - a.x, dy = b.y - a.y;
        const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
        menor = Math.min(menor, Math.hypot(a.x + t * dx - x, a.y + t * dy - y));
        a = b;
      }
    }
    return menor;
  }

  let dispositivos: Dispositivo[] = [];
  function dispositivoEm(x: number, y: number, folga: number): Dispositivo | undefined {
    if (!mapa.getLayer("dispositivos")) return undefined;
    const achados = mapa.queryRenderedFeatures([[x - folga, y - folga], [x + folga, y + folga]], { layers: ["dispositivos"] });
    const d = (i: number) => {
      const p = mapa.project([dispositivos[i]!.lon, dispositivos[i]!.lat]);
      return Math.hypot(p.x - x, p.y - y);
    };
    return dispositivos[achados.map((f) => f.id as number).sort((a, b) => d(a) - d(b))[0] ?? -1];
  }

  mapa.on("click", (e) => {
    const toque = (e.originalEvent as PointerEvent).pointerType === "touch" || matchMedia("(pointer: coarse)").matches;
    const f = perto(e.point.x, e.point.y, toque ? 20 : 10);
    o.aoEscolher(dispositivoEm(e.point.x, e.point.y, toque ? 8 : 1) ?? f?.properties ?? null, [e.lngLat.lng, e.lngLat.lat]);
  });
  if (matchMedia("(hover: hover)").matches) {
    let quadro = 0;
    mapa.on("mousemove", (e) => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        const f = e.originalEvent.buttons ? null : (dispositivoEm(e.point.x, e.point.y, 1) ?? perto(e.point.x, e.point.y, 6)?.properties);
        mapa.getCanvas().style.cursor = f ? "pointer" : "";
        o.dica(f ?? null, e.point.x, e.point.y);
      });
    });
    mapa.on("mouseout", () => {
      cancelAnimationFrame(quadro);
      o.dica(null, 0, 0);
    });
  }

  // Só devolve o mapa quando as rodovias já podem ser desenhadas.
  await new Promise<void>((ok) => {
    const pronto = () => mapa.isSourceLoaded("trechos") && (mapa.off("sourcedata", pronto), ok());
    mapa.on("sourcedata", pronto);
    setTimeout(ok, 8000);
  });

  let cidade: Marker | undefined;
  // Só movimentos de gente ou pedidos pelo site; o ajuste ao tamanho da tela não conta.
  let larguraTela = o.alvo.clientWidth, alturaTela = o.alvo.clientHeight;
  mapa.on("moveend", () => {
    const mudouTela = o.alvo.clientWidth !== larguraTela || o.alvo.clientHeight !== alturaTela;
    [larguraTela, alturaTela] = [o.alvo.clientWidth, o.alvo.clientHeight];
    if (!mudouTela) o.aoMover(posicao());
  });
  const posicao = (): Posicao => ({ lat: mapa.getCenter().lat, lon: mapa.getCenter().lng, zoom: mapa.getZoom() });

  return {
    mapa,
    /** Mostra só estes trechos; nulo mostra todos. */
    filtrar(ids: string[] | null) {
      const numeros = ids?.map((id) => numeroDe.get(id)!);
      for (const [camada, base] of filtroDe) {
        const f = !numeros ? base : numeros.length ? ["all", base, ["match", ["id"], numeros, true, false]] : ["all", base, false];
        mapa.setFilter(camada, f as ExpressionSpecification);
      }
      const poucos = ids && ids.length <= MAX_PONTOS ? ids : [];
      mapa.getSource<GeoJSONSource>("pontos")!.setData({
        type: "FeatureCollection",
        features: poucos.map((id): Feature => {
          const f = porId.get(id)!;
          return {
            type: "Feature",
            properties: { id, categoria: f.properties.categoria },
            geometry: { type: "Point", coordinates: meio(f) },
          };
        }),
      });
    },
    /** Desenha os dispositivos; nulo esconde. */
    mostrarDispositivos(lista: Dispositivo[] | null) {
      dispositivos = lista ?? [];
      const dados: FeatureCollection = {
        type: "FeatureCollection",
        features: dispositivos.map((d, id) => ({ type: "Feature", id, properties: { grupo: d.grupo }, geometry: { type: "Point", coordinates: [d.lon, d.lat] } })),
      };
      const fonte = mapa.getSource<GeoJSONSource>("dispositivos");
      if (fonte) return void fonte.setData(dados);
      if (!lista) return;
      for (const g of GRUPOS) mapa.addImage(`dispositivo-${g.id}`, simbolo(g.traco), { pixelRatio: 2 });
      mapa.addSource("dispositivos", { type: "geojson", data: dados });
      mapa.addLayer({
        id: "dispositivos", type: "symbol", source: "dispositivos", minzoom: ZOOM_DISPOSITIVOS,
        layout: {
          "icon-image": ["concat", "dispositivo-", ["get", "grupo"]], "icon-allow-overlap": true, "icon-ignore-placement": true,
          "icon-size": ["interpolate", ["linear"], ["zoom"], ZOOM_DISPOSITIVOS, 0.55, 11, 1],
        },
      });
    },
    marcarCidade(nome: string | null, ponto?: [number, number]) {
      cidade?.remove();
      cidade = undefined;
      if (!nome || !ponto) return;
      const alvo = document.createElement("div");
      alvo.className = "cidade";
      alvo.textContent = nome;
      cidade = new Marker({ element: alvo, anchor: "bottom" }).setLngLat(ponto).addTo(mapa);
      mapa.flyTo({ center: ponto, zoom: 9.5, duration: VOO_MS });
    },
    irPara(p: Posicao) {
      mapa.jumpTo({ center: [p.lon, p.lat], zoom: p.zoom });
    },
    voltarAoBrasil() {
      mapa.fitBounds(CONFIG.brasil, { padding: 16, duration: VOO_MS });
    },
    destacar(id: string | null) {
      const f = id ? porId.get(id) : undefined;
      const features: Feature[] = f ? [{ type: "Feature", properties: { categoria: f.properties.categoria }, geometry: f.geometry }] : [];
      mapa.getSource<GeoJSONSource>("selecionado")!.setData({ type: "FeatureCollection", features });
      if (f) mapa.setPaintProperty("sel-meio", "line-color", categoria(f.properties.categoria).id === "gatilho" ? "#4a4300" : "#ffffff");
    },
    /** Enquadra os trechos; `baixo` é a altura coberta pelo painel no celular. */
    enquadrar(ids: string[], baixo: number) {
      if (!ids.length) return;
      let [o1, s, l, n] = [180, 90, -180, -90];
      for (const linha of ids.flatMap((id) => linhas(porId.get(id)!)))
        for (const [x, y] of linha as [number, number][]) [o1, s, l, n] = [Math.min(o1, x), Math.min(s, y), Math.max(l, x), Math.max(n, y)];
      mapa.fitBounds([o1, s, l, n], { padding: { top: alto(), left: 40, right: 40, bottom: 40 + baixo }, maxZoom: 14, duration: VOO_MS });
    },
    /** Traz o ponto tocado para a parte do mapa que continua visível. */
    revelar(ponto: [number, number], baixo: number) {
      const livre = mapa.getContainer().clientHeight - baixo;
      const y = mapa.project(ponto).y;
      if (baixo && (y > livre - 40 || y < alto())) mapa.easeTo({ center: ponto, offset: [0, -baixo / 2] });
    },
  };
}

/** Abaixo disto os símbolos virariam uma mancha. */
export const ZOOM_DISPOSITIVOS = 7;

/** O mesmo desenho da legenda, em imagem para o mapa. */
function simbolo(traco: string): ImageData {
  const tela = document.createElement("canvas");
  tela.width = tela.height = 48;
  const c = tela.getContext("2d")!;
  c.scale(2, 2);
  c.beginPath();
  c.arc(12, 12, 11, 0, 7);
  c.fillStyle = "#fff";
  c.fill();
  c.strokeStyle = "#16191b";
  c.lineWidth = 1.5;
  c.stroke();
  c.lineWidth = 2;
  c.lineCap = c.lineJoin = "round";
  c.stroke(new Path2D(traco));
  return c.getImageData(0, 0, 48, 48);
}

/** No celular a busca e os filtros cobrem o alto do mapa. */
const alto = () => (celular.matches ? 128 : 40);
