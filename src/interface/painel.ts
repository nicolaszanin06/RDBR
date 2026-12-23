import { celular, el } from "./html.ts";

export type Vista = "filtros" | "legenda" | "lista" | "ficha";

/**
 * O mesmo painel fica fixo à esquerda no computador e sobe de baixo no celular,
 * onde pode estar fechado, até a metade ou expandido.
 */
export function montarPainel(aoSairDaFicha: (focoVoltou: boolean) => void) {
  const painel = el("painel");
  const conteudo = el("painel-conteudo");
  const altura = el<HTMLButtonElement>("painel-altura");
  let vista: Vista = "filtros";
  /** Botão da barra do celular que abriu o painel. */
  let origem: HTMLElement | null = null;
  /** Para onde a ficha volta quando foi aberta pela lista. */
  let volta: { vista: Vista; rolagem: number; foco: HTMLElement } | null = null;

  function expandir(sim: boolean) {
    painel.classList.toggle("expandido", sim);
    altura.setAttribute("aria-expanded", String(sim));
    altura.setAttribute("aria-label", sim ? "Reduzir painel" : "Expandir painel");
  }
  function trocar(v: Vista) {
    vista = v;
    painel.dataset.vista = v; // o CSS decide o que aparece em cada tamanho de tela
    painel.classList.add("aberto");
    conteudo.scrollTop = 0;
  }
  function mostrar(v: Vista) {
    volta = null;
    trocar(v);
    expandir(false);
  }
  /** Abre a ficha e lembra o item da lista para voltar a ele. */
  function mostrarFichaDaLista(foco: HTMLElement) {
    const rolagem = conteudo.scrollTop;
    const anterior = vista;
    mostrar("ficha");
    volta = { vista: anterior, rolagem, foco };
  }
  /** Botão "Voltar" da ficha: retorna à lista, se veio dela. */
  function voltar(): void {
    if (vista !== "ficha" || !volta) return fechar();
    const { vista: v, rolagem, foco } = volta;
    volta = null;
    trocar(v);
    conteudo.scrollTop = rolagem;
    if (foco.isConnected) foco.focus({ preventScroll: true });
    aoSairDaFicha(true);
  }
  function fechar(): void {
    if (vista === "ficha" && volta && !celular.matches) return voltar();
    const eraFicha = vista === "ficha";
    const focoDentro = painel.contains(document.activeElement);
    mostrar("filtros");
    painel.classList.remove("aberto");
    if (eraFicha) aoSairDaFicha(!focoDentro);
    else if (celular.matches && focoDentro) origem?.focus();
  }

  altura.addEventListener("click", () => expandir(!painel.classList.contains("expandido")));
  el("painel-fechar").addEventListener("click", fechar);
  for (const v of ["filtros", "legenda", "lista"] as const)
    el(`abrir-${v}`).addEventListener("click", () => {
      origem = el(`abrir-${v}`);
      mostrar(v);
      el("painel-fechar").focus({ preventScroll: true });
    });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (vista === "ficha") voltar();
    else if (celular.matches && painel.classList.contains("aberto")) fechar();
  });

  // Arrastar a alça: para cima expande, para baixo reduz e depois fecha.
  let inicio: number | null = null;
  altura.parentElement!.addEventListener("pointerdown", (e) => (inicio = e.clientY));
  addEventListener("pointercancel", () => (inicio = null));
  addEventListener("pointerup", (e) => {
    if (inicio === null) return;
    const d = e.clientY - inicio;
    inicio = null;
    if (!celular.matches || Math.abs(d) < 30) return;
    // O navegador ainda dispara um clique na alça depois do arrasto; ele não conta.
    addEventListener("click", (c) => c.stopPropagation(), { capture: true, once: true });
    setTimeout(() => dispatchEvent(new Event("click")), 0);
    if (d < 0) expandir(true);
    else if (painel.classList.contains("expandido")) expandir(false);
    else fechar();
  });

  return {
    mostrar,
    mostrarFichaDaLista,
    voltar,
    fechar,
    fecharFicha: () => vista === "ficha" && fechar(),
    veioDaLista: () => volta !== null,
    /** Quanto do mapa o painel cobre. Zero no computador. */
    cobre: () => (celular.matches && painel.classList.contains("aberto") ? painel.offsetHeight - el("barra").offsetHeight : 0),
  };
}
