import "@fontsource-variable/overpass/wght.css";
import "./estilo.css";
import { carregarTrechos, totais } from "./dados/carregar.ts";
import { categoria } from "./dados/categorias.ts";
import { numero } from "./dados/formato.ts";
import type { Categoria, Trecho, Trechos } from "./dados/tipos.ts";
import { mostrarFicha } from "./interface/ficha.ts";
import { el, esc } from "./interface/html.ts";
import { montarLegenda } from "./interface/legenda.ts";
import { montarPainel } from "./interface/painel.ts";
import { buscarFundo } from "./mapa/fundo.ts";
import type { criarMapa } from "./mapa/mapa.ts";

let controle: Awaited<ReturnType<typeof criarMapa>> | undefined;
let visiveis: Set<Categoria> | undefined;

const painel = montarPainel(() => {
  controle?.destacar(null);
  controle?.mapa.getCanvas().focus({ preventScroll: true });
});
const legenda = montarLegenda(el("legenda"), (v) => {
  visiveis = v;
  controle?.mostrarCategorias(v);
});

function escolher(trechos: Trechos, p: Trecho | null, ponto?: [number, number]) {
  if (!p) return painel.fecharFicha();
  controle?.destacar(p.id);
  painel.mostrar("ficha");
  const g = trechos.features.find((f) => f.properties.id === p.id)!.geometry;
  const linha = g.type === "LineString" ? g.coordinates : g.coordinates[0]!;
  mostrarFicha(el("v-ficha"), p, {
    enquadrar: () => controle?.enquadrar(p.id, painel.cobre()),
    fechar: painel.fechar,
    ponto: linha[linha.length >> 1] as [number, number],
  });
  if (ponto) controle?.revelar(ponto, painel.cobre());
}

function dica(p: Trecho | null, x: number, y: number) {
  const d = el("dica");
  d.hidden = !p;
  if (!p) return;
  d.innerHTML = `<b>${esc(p.titulo)}</b>${p.administracao ? ` · ${esc(p.administracao)}` : ""}<br>${categoria(p.categoria).nome}, ${numero(p.km, 1)} km`;
  const largura = el("mapa").clientWidth;
  d.style.transform = `translate(${Math.min(x + 14, largura - d.offsetWidth - 8)}px, ${Math.max(8, y - d.offsetHeight - 12)}px)`;
}

function erro(texto: string, tentar?: () => void) {
  const a = el("aviso");
  a.hidden = false;
  a.innerHTML = `<p>${esc(texto)}</p>`;
  if (!tentar) return;
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = "Tentar de novo";
  b.addEventListener("click", tentar);
  a.append(b);
}

async function iniciar() {
  const aviso = el("aviso");
  aviso.hidden = false;
  aviso.innerHTML = "<p>Carregando as rodovias…</p>";
  try {
    // Tudo em paralelo; o fundo tem prazo próprio e nunca derruba o resto.
    const [trechos, fundo, modulo] = await Promise.all([carregarTrechos(), buscarFundo(), import("./mapa/mapa.ts")]);
    legenda.mostrarKm(totais(trechos.features.map((f) => f.properties)));
    try {
      controle = await modulo.criarMapa({ alvo: el("mapa"), trechos, fundo, aoEscolher: (p, ponto) => escolher(trechos, p, ponto), dica });
    } catch (e) {
      console.error(e);
      return erro("Este navegador não conseguiu desenhar o mapa. Tente atualizar o navegador ou abrir em outro.");
    }
    if (visiveis) controle.mostrarCategorias(visiveis);
    aviso.hidden = true;
  } catch (e) {
    console.error(e);
    erro("Não foi possível carregar as rodovias. Confira sua conexão.", iniciar);
  }
}

void iniciar();
