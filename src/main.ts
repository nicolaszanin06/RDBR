import "@fontsource-variable/overpass/wght.css";
import "./estilo.css";
import { buscar, criarIndice, indiceCidades, type Resultado } from "./dados/busca.ts";
import { carregarCidades, carregarDispositivos, carregarTrechos, linkAtual } from "./dados/carregar.ts";
import { categoria } from "./dados/categorias.ts";
import { type Dispositivo, ehDispositivo, iniciosDeConcessao, prazoDoDispositivo } from "./dados/dispositivos.ts";
import { emUso, type Filtros, filtrando, kmNoFiltro, opcoes, passa, passaSemCategoria, SEM_ADMINISTRACAO, semFiltros, totais } from "./dados/filtros.ts";
import { km, numero } from "./dados/formato.ts";
import type { Trecho, Trechos } from "./dados/tipos.ts";
import { montarBusca } from "./interface/busca.ts";
import { mostrarDispositivo } from "./interface/dispositivo.ts";
import { mostrarFicha } from "./interface/ficha.ts";
import { montarFiltros } from "./interface/filtros.ts";
import { celular, el, esc } from "./interface/html.ts";
import { montarLegenda } from "./interface/legenda.ts";
import { montarLista } from "./interface/lista.ts";
import { montarPainel } from "./interface/painel.ts";
import { buscarFundo } from "./mapa/fundo.ts";
import { meio } from "./mapa/geometria.ts";
import type { criarMapa, Posicao } from "./mapa/mapa.ts";
import { escreverUrl, lerUrl } from "./url.ts";

let controle: Awaited<ReturnType<typeof criarMapa>> | undefined;
let trechos: Trechos["features"] = [];
let inicios = new Map<string, string>();
let zoomDispositivos = 0;
let indice: ReturnType<typeof criarIndice> | undefined;
let cidades: ReturnType<typeof indiceCidades> = [];
let campos: ReturnType<typeof montarFiltros> | undefined;

/** Tudo o que está na tela e no endereço. */
let { filtros, trecho: aberto, mapa: posicao, dispositivos: comDispositivos } = lerUrl(location.search);

/** Dentro de outro site, pelo código da página incorporar.html. */
const incorporado = new URLSearchParams(location.search).has("incorporar");
if (incorporado) {
  document.documentElement.classList.add("incorporado");
  // Os links da ficha abrem em outra aba, e não dentro do quadro.
  document.head.append(Object.assign(document.createElement("base"), { target: "_blank" }));
  const abrir = el<HTMLAnchorElement>("abrir-site");
  abrir.hidden = false;
  for (const e of ["pointerdown", "focus"]) abrir.addEventListener(e, () => (abrir.href = endereco()));
}

const estado = (mapa: Posicao | null) => escreverUrl({ filtros, trecho: aberto, mapa, dispositivos: comDispositivos });
const endereco = () => location.pathname + estado(posicao);
/** No quadro de outro site o endereço fica como veio, para não mexer no histórico da página. */
const trocarEndereco = () => incorporado || history.replaceState(null, "", endereco());

/** Filtros e fichas criam um passo no histórico; mover o mapa só atualiza o passo atual. */
let semMapa = estado(null);
let agrupando = false;
function gravar() {
  if (agrupando) return;
  const novo = estado(null);
  if (novo === semMapa || incorporado) return trocarEndereco();
  semMapa = novo;
  history.pushState(null, "", endereco());
}
/** Uma ação da pessoa vira no máximo um passo no histórico, mesmo que mude várias coisas. */
function passo(acao: () => void) {
  agrupando = true;
  try {
    acao();
  } finally {
    agrupando = false;
  }
  gravar();
}
let espera: ReturnType<typeof setTimeout> | undefined;
function gravarPosicao(p: Posicao) {
  posicao = p;
  clearTimeout(espera);
  espera = setTimeout(trocarEndereco, 250);
}

const painel = montarPainel((focoVoltou) => {
  aberto = null;
  controle?.destacar(null);
  if (!focoVoltou) controle?.mapa.getCanvas().focus({ preventScroll: true });
  gravar();
});

const legenda = montarLegenda((c) => {
  const categorias = new Set(filtros.categorias);
  if (!categorias.delete(c)) categorias.add(c);
  aplicar({ categorias }, false);
  gravar();
}, () => {
  comDispositivos = !comDispositivos;
  void atualizarDispositivos(true);
  gravar();
});
legenda.dispositivos(comDispositivos);

/** Mostra os dispositivos que passam nos filtros de lugar e de administração. */
async function atualizarDispositivos(avisar = false) {
  legenda.dispositivos(comDispositivos);
  if (!comDispositivos) return controle?.mostrarDispositivos(null);
  const todos = await carregarDispositivos();
  if (!comDispositivos || !controle) return;
  if (!todos) {
    comDispositivos = false;
    legenda.dispositivos(false);
    gravar();
    return recado("Não foi possível carregar os dispositivos. Confira sua conexão.");
  }
  const { uf, rodovia, administracao } = filtros;
  const lista = todos.filter((d) => (!uf || d.uf === uf) && (!rodovia || d.rodovia === rodovia) && (!administracao || d.administracao === administracao));
  controle.mostrarDispositivos(lista);
  if (!avisar) return;
  if (!lista.length) recado("Nenhum dispositivo com esses filtros.");
  else if (controle.mapa.getZoom() < zoomDispositivos) recado("Aproxime o mapa para ver os dispositivos.");
}

const lista = montarLista((id) => {
  painel.mostrarFichaDaLista(document.activeElement as HTMLElement);
  abrirFicha(acharTrecho(id)!);
  controle?.enquadrar([id], painel.cobre());
  gravar();
});

const caixa = montarBusca({
  buscar: (t) => (indice ? buscar(t, [...indice, ...cidades]) : null),
  aoFocar: prepararCidades,
  aoEscolher: (r) => passo(() => irPara(r)),
});

el("limpar").addEventListener("click", () => {
  aplicar(semFiltros(), false);
  controle?.voltarAoBrasil();
  gravar();
  focarFiltros();
});

const focarFiltros = () => el("filtros").querySelector("select")?.focus({ preventScroll: true });

/** No computador a lista só abre quando há filtro ou quando a pessoa pede; no celular ela tem o próprio painel. */
function abrirLista(sim: boolean) {
  el("v-lista").classList.toggle("fechada", !sim);
  el("ver-lista").setAttribute("aria-expanded", String(sim));
  el("ver-lista").textContent = sim ? "Fechar lista" : "Ver em lista";
}
el("ver-lista").addEventListener("click", () => abrirLista(el("v-lista").classList.contains("fechada")));

document.querySelector(".pular")!.addEventListener("click", (e) => {
  e.preventDefault();
  if (celular.matches) painel.mostrar("lista");
  else painel.fecharFicha();
  abrirLista(true);
  el("t-lista").focus();
});

// Voltar e avançar do navegador.
addEventListener("popstate", () => {
  clearTimeout(espera);
  const e = lerUrl(location.search);
  semMapa = escreverUrl({ ...e, mapa: null });
  passo(() => {
    painel.fecharFicha();
    posicao = e.mapa;
    comDispositivos = e.dispositivos;
    aplicar(validos(e.filtros), false);
    const p = e.trecho ? acharTrecho(e.trecho) : undefined;
    if (p) mostrarTrecho(p);
  });
  if (posicao) controle?.irPara(posicao);
  else controle?.voltarAoBrasil();
});

const acharTrecho = (id: string) => trechos.find((f) => f.properties.id === id)?.properties;

/** Tira do link o que não existe mais no mapa. */
function validos(f: Filtros): Filtros {
  const o = opcoes(trechos.map((t) => t.properties));
  return {
    ...f,
    rodovia: o.rodovias.includes(f.rodovia) ? f.rodovia : "",
    administracao: o.administracoes.includes(f.administracao) || f.administracao === SEM_ADMINISTRACAO ? f.administracao : "",
    // Um ano fora da lista vira o ano seguinte que existir.
    prazo: f.prazo.startsWith("ate-") ? `ate-${o.anos.find((a) => a >= f.prazo.slice(4)) ?? o.anos.at(-1)}` : f.prazo,
  };
}

let filtrosAntes = 0;
/** Muda os filtros e atualiza mapa, legenda, lista e totais. */
function aplicar(mudanca: Partial<Filtros>, enquadrar: boolean) {
  filtros = { ...filtros, ...mudanca };
  const semCategoria = trechos.map((f) => f.properties).filter((p) => passaSemCategoria(p, filtros));
  const visiveis = semCategoria.filter((p) => filtros.categorias.has(p.categoria));
  const ids = visiveis.map((p) => p.id);

  campos?.atualizar(filtros);
  legenda.atualizar(filtros.categorias, totais(semCategoria, filtros));
  lista.atualizar(visiveis);
  const n = emUso(filtros);
  if (n !== filtrosAntes) abrirLista(n > 0);
  filtrosAntes = n;
  el("limpar").hidden = !filtrando(filtros);
  el("resultado").innerHTML = visiveis.length
    ? `<b>${numero(visiveis.length)}</b> ${visiveis.length === 1 ? "trecho" : "trechos"}, <b>${km(visiveis.reduce((s, p) => s + kmNoFiltro(p, filtros), 0))}</b>`
    : filtros.categorias.size
      ? "Nenhum trecho com esses filtros."
      : "Todas as categorias estão desligadas na legenda.";

  controle?.marcarCidade(null);
  controle?.filtrar(filtrando(filtros) ? ids : null);
  void atualizarDispositivos();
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
    const p = acharTrecho(r.ids[0]!)!;
    if (!passa(p, filtros)) aplicar(semFiltros(), false);
    mostrarTrecho(p);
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

/** Clique ou toque no mapa. */
function escolher(p: Trecho | Dispositivo | null, ponto: [number, number]) {
  if (!p) return painel.fecharFicha();
  if (ehDispositivo(p)) {
    painel.mostrar("ficha");
    aberto = null;
    controle?.destacar(null);
    mostrarDispositivo(el("v-ficha"), p, inicios.get(p.administracao), painel.voltar);
    controle?.revelar(ponto, painel.cobre());
    return gravar();
  }
  mostrarTrecho(p);
  controle?.revelar(ponto, painel.cobre());
  gravar();
}

function mostrarTrecho(p: Trecho) {
  painel.mostrar("ficha");
  abrirFicha(p);
}

function abrirFicha(p: Trecho) {
  aberto = p.id;
  controle?.destacar(p.id);
  mostrarFicha(el("v-ficha"), p, {
    enquadrar: () => controle?.enquadrar([p.id], painel.cobre()),
    voltar: painel.voltar,
    compartilhar: () => compartilhar(p),
    veioDaLista: painel.veioDaLista(),
    ponto: meio(trechos.find((f) => f.properties.id === p.id)!),
  });
}

async function compartilhar(p: Trecho): Promise<string> {
  // Só o trecho: os filtros de quem manda atrapalhariam quem recebe.
  const url = new URL(escreverUrl({ filtros: semFiltros(), trecho: p.id, mapa: null, dispositivos: false }), location.href).href;
  if (navigator.share && matchMedia("(pointer: coarse)").matches) {
    try {
      await navigator.share({ title: `${p.titulo}: ${categoria(p.categoria).nome}`, url });
      return "";
    } catch (e) {
      if ((e as Error).name === "AbortError") return ""; // a pessoa desistiu
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "Link copiado.";
  } catch {
    return `Copie o link: ${url}`;
  }
}

function recado(texto: string) {
  const r = el("recado");
  r.hidden = false;
  r.textContent = texto;
  setTimeout(() => (r.hidden = true), 8000);
}

function dica(p: Trecho | Dispositivo | null, x: number, y: number) {
  const d = el("dica");
  d.hidden = !p;
  if (!p) return;
  d.innerHTML = ehDispositivo(p) ? `<b>${esc(p.tipo)}</b><br>${esc(prazoDoDispositivo(p, inicios.get(p.administracao)))}` : `<b>${esc(p.titulo)}</b>${p.administracao ? ` · ${esc(p.administracao)}` : ""}<br>${categoria(p.categoria).nome}, ${numero(p.km, 1)} km`;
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
    inicios = iniciosDeConcessao(propriedades);
    zoomDispositivos = modulo.ZOOM_DISPOSITIVOS;
    campos ??= montarFiltros(el("filtros"), opcoes(propriedades), (f) => {
      aplicar(f, true);
      gravar();
    });
    aplicar(validos(filtros), false);
    let avisoDoLink = "";
    let pedido = aberto ? acharTrecho(aberto) : undefined;
    if (aberto && !pedido) pedido = acharTrecho((await linkAtual(aberto)) ?? "");
    if (pedido) mostrarTrecho(pedido);
    else if (aberto) {
      aberto = null;
      avisoDoLink = "O trecho deste link não está mais no mapa. Ele pode ter sido redesenhado; tente a busca.";
    }
    semMapa = estado(null);
    trocarEndereco();
    caixa.refazer();
    try {
      controle = await modulo.criarMapa({
        alvo: el("mapa"), trechos: dados, fundo, posicao, aoMover: gravarPosicao,
        aoEscolher: (p, ponto) => escolher(p, ponto), dica, incorporado,
      });
    } catch (e) {
      console.error(e);
      return erro("Este navegador não conseguiu desenhar o mapa. A lista de trechos continua funcionando.");
    }
    // Vale o que veio no link e o que a pessoa já escolheu enquanto o mapa carregava.
    const enquadrarFiltro = !posicao && !aberto && emUso(filtros) > 0;
    if (filtrando(filtros)) aplicar({}, enquadrarFiltro);
    if (aberto) {
      controle.destacar(aberto);
      if (!posicao) controle.enquadrar([aberto], painel.cobre());
    }
    void atualizarDispositivos();
    aviso.hidden = true;
    if (!avisoDoLink && !lista.tamanho()) avisoDoLink = "Nenhum trecho com os filtros deste link.";
    if (avisoDoLink) recado(avisoDoLink);
  } catch (e) {
    console.error(e);
    erro("Não foi possível carregar as rodovias. Confira sua conexão.", iniciar);
  }
}

void iniciar();
