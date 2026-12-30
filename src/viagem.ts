import "@fontsource-variable/overpass/wght.css";
import "./estilo.css";
import { buscar, type Cidade, indiceCidades, normalizar } from "./dados/busca.ts";
import { carregarCidades, carregarTrechos } from "./dados/carregar.ts";
import { categoria, CATEGORIAS } from "./dados/categorias.ts";
import { km, numero, textoPrazo } from "./dados/formato.ts";
import { encaixar, lerMalha, type Malha, rota } from "./dados/malha.ts";
import type { Categoria } from "./dados/tipos.ts";
import { dividir, etapas, type Grade, kmDaViagem, montarGrade, type Pedaco, porcentagem } from "./dados/viagem.ts";
import { amostra } from "./interface/amostra.ts";
import { el, esc } from "./interface/html.ts";

/** Acima disto a página avisa que falta o caminho da cidade até a rodovia. */
const LONGE_KM = 8;
const campos = [el<HTMLInputElement>("de"), el<HTMLInputElement>("para")] as const;
const estado = el("estado");
const nome = (c: Cidade) => `${c.nome} (${c.uf})`;

let cidades: Cidade[] = [];
let indice: ReturnType<typeof indiceCidades> = [];

function achar(texto: string): Cidade | undefined {
  const t = normalizar(texto);
  const exata = cidades.find((c) => normalizar(nome(c)) === t);
  if (exata || !t) return exata;
  const r = buscar(texto, indice)[0];
  return r?.tipo === "cidade" ? cidades.find((c) => c.nome === r.nome && c.uf === r.uf) : undefined;
}
for (const c of campos)
  c.addEventListener("input", () => {
    el(`cidades-${c.id}`).innerHTML = buscar(c.value, indice)
      .map((r) => (r.tipo === "cidade" ? `<option value="${esc(`${r.nome} (${r.uf})`)}"></option>` : "")).join("");
  });

async function malha(): Promise<Malha> {
  const r = await fetch("./dados/malha.bin");
  if (!r.ok) throw new Error(`malha.bin respondeu ${r.status}`);
  return lerMalha(await r.arrayBuffer());
}
let pedido: Promise<[Malha, Grade]> | undefined;
/** Baixado uma vez, no primeiro cálculo. */
const preparar = () =>
  (pedido ??= Promise.all([malha(), carregarTrechos().then((t) => montarGrade(t.features))]).catch((e) => {
    pedido = undefined;
    throw e;
  }));

let mapaDaRota: Promise<(p: Pedaco[]) => void> | undefined;
let vez = 0;

async function calcular(focar: boolean) {
  const minha = ++vez;
  const [de, para] = campos.map((c) => achar(c.value));
  el("resposta").hidden = true;
  if (!de || !para) {
    const falta = campos[de ? 1 : 0];
    estado.textContent = `Não encontrei a cidade “${falta.value}”. Escolha uma da lista.`;
    return falta.focus();
  }
  campos[0].value = nome(de);
  campos[1].value = nome(para);
  if (de === para) return void (estado.textContent = "Escolha duas cidades diferentes.");
  estado.textContent = "Calculando o caminho…";
  try {
    const [m, grade] = await preparar();
    if (minha !== vez) return;
    const a = encaixar(m, [de.lon, de.lat]), b = encaixar(m, [para.lon, para.lat]);
    const r = rota(m, a, b);
    history.replaceState(null, "", `?${new URLSearchParams({ de: nome(de), para: nome(para) })}`);
    if (!r) return void (estado.textContent = "Não há ligação por terra entre as duas nas rodovias que o site conhece. Pode depender de balsa.");
    const longe = [[de, a.distancia], [para, b.distancia]] as const;
    estado.textContent = longe.filter(([, d]) => d > LONGE_KM)
      .map(([c, d]) => `${nome(c)} fica a cerca de ${km(d)} da rodovia principal mais próxima, em linha reta. Esse pedaço não entra na conta.`).join(" ");
    mostrar(de, para, dividir(r, grade), focar);
  } catch (e) {
    console.error(e);
    if (minha === vez) estado.textContent = "Não foi possível calcular. Confira sua conexão e tente de novo.";
  }
}

function mostrar(de: Cidade, para: Cidade, pedacos: Pedaco[], focar: boolean) {
  const soma = kmDaViagem(pedacos), total = [...soma.values()].reduce((s, v) => s + v, 0);
  const ruas = pedacos.reduce((s, p) => s + (p.cidade ? p.km : 0), 0), dupla = soma.get("duplicada") ?? 0;
  const futuro = dupla + (soma.get("em_obras") ?? 0) + (soma.get("prevista") ?? 0);
  const raiz = el("resposta"), achar = <T extends HTMLElement>(s: string) => raiz.querySelector<T>(s)!;
  raiz.hidden = false;
  el("t-resposta").textContent = `De ${nome(de)} a ${nome(para)}`;
  const agora = porcentagem(dupla, total), depois = porcentagem(futuro, total);
  achar(".numero-viagem").innerHTML = `<strong>${agora}%</strong> do caminho é de pista dupla: ${km(dupla)} de ${km(total)}.${
    depois > agora ? ` Quando tudo o que está em obra ou previsto ficar pronto, serão ${depois}%.` : ""}${
    ruas >= 0.5 ? ` <span class="suave linha">Os ${km(ruas)} de ruas e avenidas que o mapa não desenha, como as do centro até a rodovia, não entram na conta.</span>` : ""}`;
  const partes = [...CATEGORIAS.map((c) => c.id), "" as const].filter((c) => (soma.get(c) ?? 0) >= 0.05);
  const nomeDe = (c: Categoria | "") => (c ? categoria(c).nome : "Fora do mapa");
  achar(".barra-ano").innerHTML = partes.map((c) => `<i class="${c || "fora"}" style="flex-grow:${soma.get(c)!.toFixed(1)}"></i>`).join("");
  achar(".categorias").innerHTML = partes.map((c) => `<li>${desenho(c)}<b>${nomeDe(c)}</b><span class="km">${km(soma.get(c)!)}</span></li>`).join("");
  el("etapas").innerHTML = etapas(pedacos).filter((e) => e.km >= 1).map(({ trecho: t, cidade, km: k }) => {
    const prazo = t && t.categoria !== "projetada" ? textoPrazo(t) : null;
    return `<li>${desenho(t?.categoria ?? "")}<div>${t ? `<a href="./?trecho=${esc(encodeURIComponent(t.id))}">${esc(t.titulo)}</a>` : cidade ? "Ruas e avenidas, fora da conta" : "Fora do mapa"}${
      t ? `<span class="suave linha">${nomeDe(t.categoria)}${prazo ? `, prazo ${esc(prazo.valor)}` : ""}</span>` : ""}</div><span class="km">${numero(k)} km</span></li>`;
  }).join("");
  if (focar) el("t-resposta").focus({ preventScroll: true });
  mapaDaRota ??= import("./mapa/rota.ts").then((m) => m.criarMapaDaRota(el("mapa-viagem")));
  mapaDaRota.then((desenhar) => desenhar(pedacos), (e) => {
    console.error(e);
    el("mapa-viagem").hidden = true; // sem mapa, os números e a lista continuam valendo
  });
}
const desenho = (c: Categoria | "") => (c ? amostra(categoria(c)) : '<svg class="amostra" width="36" height="12" viewBox="0 0 36 12" aria-hidden="true"><line x1="1" x2="35" y1="6" y2="6" stroke="#555d61" stroke-width="1.5"/></svg>');

el("viagem").addEventListener("submit", (e) => {
  e.preventDefault();
  void calcular(true);
});
el("inverter").addEventListener("click", () => {
  [campos[0].value, campos[1].value] = [campos[1].value, campos[0].value];
  if (campos.every((c) => c.value)) void calcular(false);
});
el("copiar").addEventListener("click", async (e) => {
  const b = e.currentTarget as HTMLButtonElement;
  try {
    await navigator.clipboard.writeText(location.href);
    b.textContent = "Link copiado";
    setTimeout(() => (b.textContent = "Copiar o link"), 3000);
  } catch {
    estado.textContent = `Copie o link: ${location.href}`;
  }
});

carregarCidades().then((c) => {
  cidades = c;
  indice = indiceCidades(c);
  const q = new URLSearchParams(location.search);
  campos[0].value ||= q.get("de") ?? "";
  campos[1].value ||= q.get("para") ?? "";
  if (q.get("de") && q.get("para")) void calcular(false);
}, () => (estado.textContent = "Não foi possível carregar as cidades. Recarregue a página."));
