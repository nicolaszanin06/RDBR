import { categoria } from "../dados/categorias.ts";
import { numero, textoPrazo } from "../dados/formato.ts";
import { ordenar } from "../dados/lista.ts";
import type { Trecho } from "../dados/tipos.ts";
import { amostra } from "./amostra.ts";
import { el, esc } from "./html.ts";

const PASSO = 40;

function item(p: Trecho): string {
  const prazo = p.prazo_tipo ? textoPrazo(p) : null;
  const detalhes = [p.administracao, Object.keys(p.ufs).join(", ")].filter(Boolean).join(" · ");
  return `<li><button type="button" data-id="${esc(p.id)}">
    ${amostra(categoria(p.categoria))}
    <span><b>${esc(p.titulo)}</b> <span class="suave">${esc(detalhes)}</span>
      <span class="suave linha">${categoria(p.categoria).nome}${prazo ? `, prazo ${esc(prazo.valor)}` : ""}</span></span>
    <span class="km">${numero(p.km, 1)} km</span></button></li>`;
}

/** Os mesmos trechos do mapa, em botões: serve para quem usa teclado ou leitor de tela. */
export function montarLista(aoEscolher: (id: string) => void) {
  const raiz = el("lista");
  const mais = el<HTMLButtonElement>("lista-mais");
  let trechos: Trecho[] = [];
  let mostrados = 0;

  function acrescentar() {
    raiz.insertAdjacentHTML("beforeend", trechos.slice(mostrados, mostrados + PASSO).map(item).join(""));
    mostrados = Math.min(trechos.length, mostrados + PASSO);
    const faltam = trechos.length - mostrados;
    mais.hidden = faltam === 0;
    mais.textContent = `Mostrar mais ${numero(Math.min(PASSO, faltam))} de ${numero(faltam)}`;
  }
  mais.addEventListener("click", () => {
    const primeiro = mostrados;
    acrescentar();
    raiz.children[primeiro]?.querySelector("button")?.focus();
  });
  raiz.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLElement>("button[data-id]");
    if (b) aoEscolher(b.dataset.id!);
  });

  return {
    tamanho: () => trechos.length,
    atualizar(novos: Trecho[]) {
      trechos = ordenar(novos);
      mostrados = 0;
      raiz.innerHTML = "";
      acrescentar();
      el("lista-vazia").hidden = trechos.length > 0;
    },
  };
}
