import "@fontsource-variable/overpass/wght.css";
import "./estilo.css";
import { buscar, criarIndice, indiceCidades, type Resultado } from "./dados/busca.ts";
import { carregarCidades, carregarTrechos } from "./dados/carregar.ts";
import { categoria } from "./dados/categorias.ts";
import { emUso, type Filtros, filtrando, kmNoFiltro, opcoes, passaSemCategoria, semFiltros, totais } from "./dados/filtros.ts";
import { km, numero } from "./dados/formato.ts";
import type { Trecho, Trechos } from "./dados/tipos.ts";
import { montarBusca } from "./interface/busca.ts";
import { mostrarFicha } from "./interface/ficha.ts";
import { montarFiltros } from "./interface/filtros.ts";
import { el, esc } from "./interface/html.ts";
import { montarLegenda } from "./interface/legenda.ts";
import { montarPainel } from "./interface/painel.ts";
import { buscarFundo } from "./mapa/fundo.ts";
import type { criarMapa } from "./mapa/mapa.ts";

let controle: Awaited<ReturnType<typeof criarMapa>> | undefined;
let trechos: Trechos["features"] = [];
let filtros: Filtros = semFiltros();
let indice: ReturnType<typeof criarIndice> | undefined;
let cidades: ReturnType<typeof indiceCidades> = [];
let campos: ReturnType<typeof montarFiltros> | undefined;

const painel = montarPainel((focoDentro) => {
  controle?.destacar(null);
  if (focoDentro) controle?.mapa.getCanvas().focus({ preventScroll: true });
});

const legenda = montarLegenda(el("legenda"), (c) => {
  const categorias = new Set(filtros.categorias);
  if (!categorias.delete(c)) categorias.add(c);
  aplicar({ categorias }, false);
});

const caixa = montarBusca({
  buscar: (t) => (indice ? buscar(t, [...indice, ...cidades]) : null),
  aoFocar: prepararCidades,
  aoEscolher: irPara,
});

el("limpar").addEventListener("click", () => {
  aplicar(semFiltros(), false);
  controle?.voltarAoBrasil();
  el("filtros").querySelector("select")?.focus({ preventScroll: true });
});

/** Muda os filtros e atualiza mapa, legenda e totais. */
function aplicar(mudanca: Partial<Filtros>, enquadrar: boolean) {
  filtros = { ...filtros, ...mudanca };
  const semCategoria = trechos.map((f) => f.properties).filter((p) => passaSemCategoria(p, filtros));
  const lista = semCategoria.filter((p) => filtros.categorias.has(p.categoria));
  const ids = lista.map((p) => p.id);

  campos?.atualizar(filtros);
  legenda.atualizar(filtros.categorias, totais(semCategoria, filtros));
  const n = emUso(filtros);
  el("abrir-filtros").textContent = n ? `Filtros (${n})` : "Filtros";
  el("limpar").hidden = !filtrando(filtros);
  el("resultado").innerHTML = lista.length
    ? `<b>${numero(lista.length)}</b> ${lista.length === 1 ? "trecho" : "trechos"}, <b>${km(lista.reduce((s, p) => s + kmNoFiltro(p, filtros), 0))}</b>`
    : filtros.categorias.size
      ? "Nenhum trecho com esses filtros."
      : "Todas as categorias estão desligadas na legenda.";

  controle?.marcarCidade(null);
  controle?.filtrar(filtrando(filtros) ? ids : null);
  if (enquadrar) controle?.enquadrar(ids, painel.cobre());
}

function irPara(r: Resultado) {
  painel.fechar();
  if (r.tipo === "cidade") {
    // Um filtro de lugar esconderia as rodovias da cidade; os demais continuam.
    if (filtros.rodovia || (filtros.uf && filtros.uf !== r.uf)) aplicar({ uf: "", rodovia: "" }, false);
    return controle?.marcarCidade(`${r.nome} (${r.uf})`, r.ponto);
  }
  if (r.tipo === "trecho") {
    // Se o filtro atual esconde o que a pessoa buscou, o filtro sai.
    const p = trechos.find((f) => f.properties.id === r.ids[0])!.properties;
    if (!passaSemCategoria(p, filtros) || !filtros.categorias.has(p.categoria)) aplicar(semFiltros(), false);
    escolher(p);
    return controle?.enquadrar(r.ids, painel.cobre());
  }
  const novo = r.tipo === "estado" ? { uf: r.uf } : { [r.tipo]: r.nome };
  aplicar({ ...semFiltros(), ...novo }, true);
}

let pedidoCidades: Promise<void> | undefined;
function prepararCidades() {
  pedidoCidades ??= carregarCidades().then(
    (c) => {
      cidades = indiceCidades(c);
      caixa.refazer();
    },
    () => (pedidoCidades = undefined), // sem cidades a busca segue; tenta de novo no próximo foco
  );
}

function escolher(p: Trecho | null, ponto?: [number, number]) {
  if (!p) return painel.fecharFicha();
  controle?.destacar(p.id);
  painel.mostrar("ficha");
  const g = trechos.find((f) => f.properties.id === p.id)!.geometry;
  const linha = g.type === "LineString" ? g.coordinates : g.coordinates[0]!;
  mostrarFicha(el("v-ficha"), p, {
    enquadrar: () => controle?.enquadrar([p.id], painel.cobre()),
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
    const [dados, fundo, modulo] = await Promise.all([carregarTrechos(), buscarFundo(), import("./mapa/mapa.ts")]);
    trechos = dados.features;
    const propriedades = trechos.map((f) => f.properties);
    indice = criarIndice(propriedades);
    campos ??= montarFiltros(el("filtros"), opcoes(propriedades), (f) => aplicar(f, true));
    aplicar({}, false);
    caixa.refazer();
    try {
      controle = await modulo.criarMapa({ alvo: el("mapa"), trechos: dados, fundo, aoEscolher: escolher, dica });
    } catch (e) {
      console.error(e);
      return erro("Este navegador não conseguiu desenhar o mapa. Tente atualizar o navegador ou abrir em outro.");
    }
    // Quem já filtrou enquanto o mapa carregava não perde a escolha.
    if (filtrando(filtros)) aplicar({}, emUso(filtros) > 0);
    aviso.hidden = true;
  } catch (e) {
    console.error(e);
    erro("Não foi possível carregar as rodovias. Confira sua conexão.", iniciar);
  }
}

void iniciar();
